import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import Papa from "papaparse";

import { BROWSER_OPTIONS, DEFAULT_TIMEOUT, SELECTORS, URLs } from "./config.js";
import { safeInnerText, safeInnerHTML, safeQuerySelectorAll, delay } from "./utils.js";

function getArgValue(flag, defaultValue) {
  const idx = process.argv.findIndex((a) => a === flag);
  if (idx === -1) return defaultValue;
  return process.argv[idx + 1] ?? defaultValue;
}

function parseHeadless() {
  // Per your request: headful by default.
  const argVal = getArgValue("--headless", undefined);
  if (argVal === "true") return true;
  if (argVal === "false") return false;

  const env = process.env.HEADLESS;
  if (env === "true") return true;
  if (env === "false") return false;

  return false;
}

function escapeCSV(value) {
  if (value === null || value === undefined) return '""';
  const stringValue = String(value);
  if (stringValue.includes('"') || stringValue.includes(",") || stringValue.includes("\n")) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return `"${stringValue}"`;
}

const OUTPUT_COLUMNS = [
  "Corporate Name",
  "Corporate Detail Link",
  "Document Number",
  "Status",
  "Corporate Type",
  "FEI/EIN Number",
  "Date Filed",
  "State",
  "Principal Address",
  "Mailing Address",
  "Registered Agent",
  "Officer/Director Detail",
  "Annual Reports",
  "Document Images",
];

function desiredHeaderLine() {
  return OUTPUT_COLUMNS.join(",");
}

function makeRowKey(row) {
  const link = (row["Corporate Detail Link"] || "").trim();
  if (link) return `link__${link}`;
  const doc = (row["Document Number"] || "").trim();
  const corp = (row["Corporate Name"] || "").trim();
  const status = (row["Status"] || "").trim();
  return `fallback__${corp}__${doc}__${status}`;
}

function readExistingRows(outPath) {
  const map = new Map();
  if (!fs.existsSync(outPath)) return map;

  const csvData = fs.readFileSync(outPath, "utf8");
  const parsed = Papa.parse(csvData, {
    header: true,
    skipEmptyLines: true,
  });

  for (const r of parsed.data || []) {
    const row = { ...r };
    // Normalize expected keys so later checks are consistent.
    for (const col of OUTPUT_COLUMNS) {
      if (!(col in row)) row[col] = "";
    }
    map.set(makeRowKey(row), row);
  }

  return map;
}

function writeAllRows(outPath, rowsMap) {
  // Deterministic-ish order to make diffs easier.
  const rows = Array.from(rowsMap.values()).sort((a, b) => {
    const ak = (a["Corporate Detail Link"] || a["Document Number"] || "").toString();
    const bk = (b["Corporate Detail Link"] || b["Document Number"] || "").toString();
    return ak.localeCompare(bk);
  });

  const header = desiredHeaderLine();
  const lines = [header];

  for (const row of rows) {
    const line = OUTPUT_COLUMNS.map((c) => escapeCSV(row[c] ?? "")).join(",");
    lines.push(line);
  }

  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
}

async function parseAnnualReports(detailPage) {
  // Prefer the table rows (even when there are no links).
  const trs = detailPage.locator(".detailSection:nth-of-type(7) table tbody tr");
  const count = await trs.count();
  if (count > 0) {
    const parts = [];
    for (let i = 0; i < count; i++) {
      const tr = trs.nth(i);
      const tds = tr.locator("td");
      const year = await tds.nth(0).innerText().catch(() => "");
      const date = await tds.nth(1).innerText().catch(() => "");
      const compact = `${year}:${date}`.trim();
      if (compact) parts.push(compact);
    }
    return parts.join("; ");
  }

  // Fallback to link hrefs if any.
  const hrefs = await safeQuerySelectorAll(detailPage, SELECTORS.annualReports);
  return hrefs.map((h) => `${URLs.baseUrl}${h}`).join("; ");
}

async function parseDocumentImages(detailPage) {
  // The table is composed of <a> elements; keep both label and href when possible.
  const anchors = detailPage.locator(".detailSection:nth-of-type(8) table a");
  const count = await anchors.count();
  if (count === 0) {
    const hrefs = await safeQuerySelectorAll(detailPage, SELECTORS.documentImages);
    return hrefs.map((h) => `${URLs.baseUrl}${h}`).join("; ");
  }

  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = anchors.nth(i);
    const text = await a.innerText().catch(() => "");
    const href = await a.getAttribute("href").catch(() => "");
    if (text && href) parts.push(`${text} -> ${URLs.baseUrl}${href}`);
    else if (href) parts.push(`${URLs.baseUrl}${href}`);
    else if (text) parts.push(text);
  }
  return parts.join("; ");
}

async function scrapeDetailFields(detailPage) {
  const corporateTypeSelector = ".detailSection.corporationName p:nth-child(1)";

  const corporateType = await safeInnerText(detailPage, corporateTypeSelector);

  const corporate_name = await safeInnerText(detailPage, SELECTORS.corporateName);
  const document_number = await safeInnerText(detailPage, SELECTORS.documentId);
  const fein_number = await safeInnerText(detailPage, SELECTORS.feiEinNumber);
  const date_filed = await safeInnerText(detailPage, SELECTORS.fileDate);
  const state = await safeInnerText(detailPage, SELECTORS.entityStateCountry);
  const status = await safeInnerText(detailPage, SELECTORS.status);

  // Address blocks often contain <br>, so use innerText to keep readable formatting.
  const principal_address = await safeInnerText(detailPage, SELECTORS.principalAddress);
  const mailing_address = await safeInnerText(detailPage, SELECTORS.mailingAddress);
  const registered_agent = await safeInnerText(detailPage, SELECTORS.registeredAgent);
  const officer_director_detail = await safeInnerText(detailPage, SELECTORS.officerDirectorDetail);

  const annual_reports = await parseAnnualReports(detailPage);
  const document_images = await parseDocumentImages(detailPage);

  return {
    "Corporate Type": corporateType || "",
    "Corporate Name": corporate_name || "",
    "Document Number": document_number || "",
    "FEI/EIN Number": fein_number || "",
    "Date Filed": date_filed || "",
    "State": state || "",
    "Status": status || "",
    "Principal Address": principal_address || "",
    "Mailing Address": mailing_address || "",
    "Registered Agent": registered_agent || "",
    "Officer/Director Detail": officer_director_detail || "",
    "Annual Reports": annual_reports || "",
    "Document Images": document_images || "",
  };
}

async function* iterCompanySearchTerms(inputPath, { limit = Infinity, offset = 0 }) {
  const csvData = fs.readFileSync(inputPath, "utf8");
  const parsed = Papa.parse(csvData, { header: true, skipEmptyLines: true });
  const rows = parsed.data || [];

  let termIndex = 0;
  let yielded = 0;

  for (const r of rows) {
    const raw =
      (r?.["Search Name"] ?? r?.["Company Name"] ?? "").toString().trim();
    if (!raw) continue;

    if (termIndex < offset) {
      termIndex++;
      continue;
    }

    const term = raw.substring(0, 45);
    yield term;
    yielded++;
    termIndex++;

    if (yielded >= limit) break;
  }
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  const inputPath = path.resolve(
    getArgValue(
      "--input",
      path.join(__dirname, "..", "companies", "companies_progress.csv")
    )
  );
  const outPath = path.resolve(getArgValue("--out", path.join(__dirname, "florida.csv")));

  const offset = Number(getArgValue("--offset", 0));
  const limitArg = getArgValue("--limit", undefined);
  const limit = limitArg === undefined ? Infinity : Number(limitArg);
  const delayMs = Number(getArgValue("--delayMs", 0));
  const timeout = Number(getArgValue("--timeout", DEFAULT_TIMEOUT));

  const flushEveryCompanies = Number(getArgValue("--flushEveryCompanies", 5));
  const headless = parseHeadless();

  console.log("=== Florida SunBiz full scrape (results + details) ===");
  console.log(`Input: ${inputPath}`);
  console.log(`Output: ${outPath}`);
  console.log(`Offset: ${offset} | Limit: ${limit}`);
  console.log(`Headless: ${headless} | Timeout(ms): ${timeout} | DelayMs: ${delayMs}`);

  // Load existing rows so we don't erase details on re-runs.
  const rowsMap = readExistingRows(outPath);

  // Upgrade header by writing once if file doesn't exist.
  if (!fs.existsSync(outPath)) {
    writeAllRows(outPath, rowsMap);
  } else {
    // Ensure new columns exist by rewriting with upgraded header.
    writeAllRows(outPath, rowsMap);
  }

  const browser = await chromium.launch({
    ...BROWSER_OPTIONS,
    headless,
    args: [...(BROWSER_OPTIONS.args || [])],
  });
  const context = await browser.newContext();

  let companyIdx = 0;
  try {
    for await (const searchTerm of iterCompanySearchTerms(inputPath, { offset, limit })) {
      companyIdx++;
      console.log(`\n[Company ${companyIdx}] Searching: ${searchTerm}`);

      const searchPage = await context.newPage();
      try {
        await searchPage.goto(URLs.searchPage, { waitUntil: "domcontentloaded", timeout });

        // Wait for SearchTerm input in a couple attempts (Cloudflare can be transient).
        await searchPage.waitForSelector(SELECTORS.searchInput, { timeout, state: "visible" });

        await searchPage.fill(SELECTORS.searchInput, searchTerm);
        await Promise.all([
          searchPage.waitForLoadState("networkidle").catch(() => {}),
          searchPage.click(SELECTORS.searchButton),
        ]);

        await searchPage.waitForSelector("#search-results tbody tr", { timeout });

        const rows = searchPage.locator("#search-results tbody tr");
        const rowCount = await rows.count();
        console.log(`Found ${rowCount} results for: ${searchTerm}`);

        for (let r = 0; r < rowCount; r++) {
          const row = rows.nth(r);
          const cells = row.locator("td");

          const corporateAnchor = cells.nth(0).locator("a").first();
          const corporateName = await corporateAnchor.innerText().catch(() => "");
          const corporateHref = await corporateAnchor.getAttribute("href").catch(() => "");
          const corporateDetailLink = corporateHref ? `${URLs.baseUrl}${corporateHref}` : "";

          const documentNumber = await cells.nth(1).innerText().catch(() => "");
          const status = await cells.nth(2).innerText().catch(() => "");

          const keyRow = {
            "Corporate Name": corporateName || "",
            "Corporate Detail Link": corporateDetailLink || "",
            "Document Number": documentNumber || "",
            "Status": status || "",
          };
          const rowKey = makeRowKey(keyRow);

          let rowObj = rowsMap.get(rowKey);
          if (!rowObj) {
            rowObj = { ...keyRow };
            // Pre-fill missing columns.
            for (const col of OUTPUT_COLUMNS) {
              if (!(col in rowObj)) rowObj[col] = "";
            }
            rowsMap.set(rowKey, rowObj);
          }

          // If details are already present, skip scraping the detail page.
          const detailAlreadyPresent = (rowObj["FEI/EIN Number"] || "").trim().length > 0;
          if (!detailAlreadyPresent && corporateDetailLink) {
            const detailPage = await context.newPage();
            try {
              await detailPage.goto(corporateDetailLink, { waitUntil: "domcontentloaded", timeout });
              const details = await scrapeDetailFields(detailPage);
              rowObj = { ...rowObj, ...details };
              rowsMap.set(rowKey, rowObj);
            } catch (e) {
              console.warn(`Detail scrape failed for ${corporateDetailLink}:`, e?.message || String(e));
            } finally {
              await detailPage.close().catch(() => {});
            }
          }

          if (delayMs > 0) await delay(delayMs);
        }
      } finally {
        await searchPage.close().catch(() => {});
      }

      if (flushEveryCompanies > 0 && companyIdx % flushEveryCompanies === 0) {
        console.log(`Flushing ${rowsMap.size} rows to CSV...`);
        writeAllRows(outPath, rowsMap);
      }
    }
  } finally {
    // Final flush
    console.log(`Final flush: ${rowsMap.size} rows to CSV...`);
    writeAllRows(outPath, rowsMap);
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  console.log("\n=== Done ===");
}

main().catch((err) => {
  console.error("Scrape failed:", err);
  process.exitCode = 1;
});

