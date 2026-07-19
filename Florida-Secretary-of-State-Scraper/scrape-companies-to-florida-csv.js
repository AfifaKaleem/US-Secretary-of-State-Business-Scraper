import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import Papa from "papaparse";

import {
  BROWSER_OPTIONS,
  DEFAULT_TIMEOUT,
  SELECTORS,
  URLs,
} from "./config.js";
import {
  safeInnerText,
  safeInnerHTML,
  safeQuerySelectorAll,
  delay,
} from "./utils.js";

function getArgValue(flag, defaultValue) {
  const idx = process.argv.findIndex((a) => a === flag);
  if (idx === -1) return defaultValue;
  return process.argv[idx + 1] ?? defaultValue;
}

function parseBoolArg(flag, defaultValue) {
  const val = getArgValue(flag, undefined);
  if (val === undefined) return defaultValue;
  return val === "true";
}

function parseHeadless() {
  // Default: headful (headless = false), per your request.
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
  if (
    stringValue.includes('"') ||
    stringValue.includes(",") ||
    stringValue.includes("\n")
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return `"${stringValue}"`;
}

function businessToCSVRow({ searchTerm, business }) {
  const annualReports = Array.isArray(business.annual_reports)
    ? business.annual_reports.join("; ")
    : "";
  const documentImages = Array.isArray(business.document_images)
    ? business.document_images.join("; ")
    : "";

  return [
    escapeCSV(searchTerm),
    escapeCSV(business.corporate_name),
    escapeCSV(business.document_number),
    escapeCSV(business.fein_number),
    escapeCSV(business.date_filed),
    escapeCSV(business.state),
    escapeCSV(business.status),
    escapeCSV(business.principal_address),
    escapeCSV(business.mailing_address),
    escapeCSV(business.registered_agent),
    escapeCSV(business.officer_director_detail),
    escapeCSV(annualReports),
    escapeCSV(documentImages),
  ].join(",");
}

async function* iterSearchTermsFromCompaniesCsv({
  inputPath,
  offset = 0,
  limit = Infinity,
  searchColumn = "Search Name",
}) {
  // PapaParse handles embedded commas/newlines inside quoted fields.
  const csvData = fs.readFileSync(inputPath, "utf8");
  const parsed = Papa.parse(csvData, {
    header: true,
    skipEmptyLines: true,
  });

  const rows = parsed.data || [];

  let termIndex = 0; // counts only non-empty terms
  let yielded = 0;

  for (const row of rows) {
    const raw =
      (row?.[searchColumn] ?? row?.["Company Name"] ?? "").toString();
    const term = raw.trim();
    if (!term) continue;

    if (termIndex < offset) {
      termIndex++;
      continue;
    }

    yield term.substring(0, 45); // input maxlength=45
    yielded++;
    termIndex++;

    if (yielded >= limit) break;
  }
}

async function scrapeDetailPage(detailPage) {
  const business = {};

  business.corporate_name = await safeInnerText(
    detailPage,
    SELECTORS.corporateName
  );
  business.document_number = await safeInnerText(
    detailPage,
    SELECTORS.documentId
  );
  business.fein_number = await safeInnerText(
    detailPage,
    SELECTORS.feiEinNumber
  );
  business.date_filed = await safeInnerText(detailPage, SELECTORS.fileDate);
  business.state = await safeInnerText(
    detailPage,
    SELECTORS.entityStateCountry
  );
  business.status = await safeInnerText(detailPage, SELECTORS.status);

  business.principal_address = await safeInnerHTML(
    detailPage,
    SELECTORS.principalAddress
  );
  business.mailing_address = await safeInnerHTML(
    detailPage,
    SELECTORS.mailingAddress
  );
  business.registered_agent = await safeInnerHTML(
    detailPage,
    SELECTORS.registeredAgent
  );
  business.officer_director_detail = await safeInnerHTML(
    detailPage,
    SELECTORS.officerDirectorDetail
  );

  const annualReportHrefs = await safeQuerySelectorAll(
    detailPage,
    SELECTORS.annualReports
  );
  business.annual_reports = annualReportHrefs.map(
    (href) => `${URLs.baseUrl}${href}`
  );

  const documentImageHrefs = await safeQuerySelectorAll(
    detailPage,
    SELECTORS.documentImages
  );
  business.document_images = documentImageHrefs.map(
    (href) => `${URLs.baseUrl}${href}`
  );

  return business;
}

async function waitForSearchInput(page, { timeout, attempts = 3 }) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForSelector(SELECTORS.searchInput, {
        timeout,
        state: "visible",
      });
      return;
    } catch (e) {
      const title = await page.title().catch(() => "");
      console.warn(
        `Search input not found (attempt ${attempt}/${attempts}). Title: ${title}`
      );
      if (attempt < attempts) {
        await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
      } else {
        throw e;
      }
    }
  }
}

async function ensureCSVHeader({ outPath }) {
  const header = [
    "Corporate Name",
    "Corporate Detail Link",
    "Document Number",
    "Status",
  ].join(",");

  if (!fs.existsSync(outPath)) {
    fs.writeFileSync(outPath, header + "\n", "utf8");
    return;
  }

  // Important: do NOT overwrite an existing florida.csv because a newer run
  // may already have detail fields and we don't want to erase them.
}

function makeRowKey({ corporateName, documentNumber, status }) {
  return `${(corporateName || "").trim()}__${(documentNumber || "").trim()}__${(
    status || ""
  ).trim()}`;
}

function loadExistingRowKeys({ outPath }) {
  const seen = new Set();
  if (!fs.existsSync(outPath)) return seen;

  const csvData = fs.readFileSync(outPath, "utf8");
  const parsed = Papa.parse(csvData, {
    header: true,
    skipEmptyLines: true,
  });

  for (const row of parsed.data || []) {
    const corporateName = row?.["Corporate Name"];
    const documentNumber = row?.["Document Number"];
    const status = row?.["Status"];
    const key = makeRowKey({ corporateName, documentNumber, status });
    if (key && key !== "__") seen.add(key);
  }

  return seen;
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
  const maxResultsPerSearchArg = getArgValue("--maxResults", undefined);
  const maxResultsPerSearch =
    maxResultsPerSearchArg === undefined
      ? Infinity
      : Number(maxResultsPerSearchArg);
  const maxTotalDetailPagesArg = getArgValue("--maxDetailPages", undefined);
  const maxTotalDetailPages =
    maxTotalDetailPagesArg === undefined
      ? Infinity
      : Number(maxTotalDetailPagesArg);

  console.log("=== Florida SunBiz scrape ===");
  console.log(`Input: ${inputPath}`);
  console.log(`Output: ${outPath}`);
  console.log(`Offset: ${offset} | Limit: ${limit} | DelayMs: ${delayMs}`);

  await ensureCSVHeader({ outPath });

  const resetOut = process.argv.includes("--reset-out");
  if (resetOut) {
    const header = [
      "Corporate Name",
      "Corporate Detail Link",
      "Document Number",
      "Status",
    ].join(",");
    fs.writeFileSync(outPath, header + "\n", "utf8");
  }

  const browser = await chromium.launch({
    ...BROWSER_OPTIONS,
    headless: parseHeadless(),
    args: [...(BROWSER_OPTIONS.args || [])],
  });
  const context = await browser.newContext();

  const dedupeAcrossRuns = !process.argv.includes("--no-dedupe");
  const seenRowKeys = dedupeAcrossRuns
    ? loadExistingRowKeys({ outPath })
    : new Set();
  let totalRowsScraped = 0;
  try {
    let idx = 0;
    for await (const searchTerm of iterSearchTermsFromCompaniesCsv({
      inputPath,
      offset,
      limit,
    })) {
      idx++;
      console.log(`\n[${idx}/${limit}] Searching: ${searchTerm}`);

      const searchPage = await context.newPage();
      try {
        await searchPage.goto(URLs.searchPage, {
          waitUntil: "domcontentloaded",
          timeout,
        });

        await waitForSearchInput(searchPage, { timeout, attempts: 3 });

        await searchPage.fill(SELECTORS.searchInput, searchTerm);
        await Promise.all([
          searchPage.waitForLoadState("networkidle").catch(() => {}),
          searchPage.click(SELECTORS.searchButton),
        ]);

        // Wait for results table rows
        await searchPage.waitForSelector("#search-results tbody tr", {
          timeout,
        });

        const rows = await searchPage.locator("#search-results tbody tr");
        const rowCount = await rows.count();
        console.log(`Found ${rowCount} results for: ${searchTerm}`);

        const toProcess =
          maxResultsPerSearch === Infinity
            ? rowCount
            : Math.min(rowCount, maxResultsPerSearch);
        for (let r = 0; r < toProcess; r++) {
          const row = rows.nth(r);
          const cells = row.locator("td");
          const corporateAnchor = cells.nth(0).locator("a").first();
          const corporateName = await corporateAnchor
            .innerText()
            .catch(() => "");
          const corporateHref = await corporateAnchor
            .getAttribute("href")
            .catch(() => "");
          const corporateDetailLink = corporateHref
            ? `${URLs.baseUrl}${corporateHref}`
            : "";
          const documentNumber = await cells.nth(1)
            .innerText()
            .catch(() => "");
          const status = await cells.nth(2).innerText().catch(() => "");

          const rowKey = makeRowKey({
            corporateName,
            documentNumber,
            status,
          });
          if (!rowKey || seenRowKeys.has(rowKey)) continue;
          seenRowKeys.add(rowKey);

          const rowCsv = [
            escapeCSV(corporateName),
            escapeCSV(corporateDetailLink),
            escapeCSV(documentNumber),
            escapeCSV(status),
          ].join(",");

          fs.appendFileSync(outPath, rowCsv + "\n", "utf8");
          totalRowsScraped++;

          if (delayMs > 0) await delay(delayMs);
          if (
            maxTotalDetailPages !== Infinity &&
            totalRowsScraped >= maxTotalDetailPages
          )
            break;
        }
      } finally {
        await searchPage.close().catch(() => {});
      }
    }
  } finally {
    await context.close().catch(() => {});
    await browser?.close().catch(() => {});
  }

  console.log("\n=== Done ===");
}

main().catch((err) => {
  console.error("Scrape failed:", err);
  process.exitCode = 1;
});

