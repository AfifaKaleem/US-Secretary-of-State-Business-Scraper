import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import Papa from "papaparse";

const OUTPUT_COLUMNS = [
  "Corporate Name",
  "Corporate Detail Link",
  "Input Document Number",
  "Input Status",
  "Entity Type",
  "Entity Name",
  "Document Number",
  "FEI/EIN Number",
  "Date Filed",
  "State",
  "Status",
  "Last Event",
  "Event Date Filed",
  "Event Effective Date",
  "Principal Address",
  "Principal Address Changed",
  "Mailing Address",
  "Mailing Address Changed",
  "Registered Agent Name",
  "Registered Agent Address",
  "Registered Agent Name Changed",
  "Officer/Director Detail",
  "Officers JSON",
  "Annual Reports",
  "Annual Reports JSON",
  "Document Images",
  "Document Images JSON",
  "Scraped At",
  "Scrape Status",
  "Error",
];

const BASE_URL = "https://search.sunbiz.org";

function getArgValue(flag, defaultValue) {
  const idx = process.argv.findIndex((arg) => arg === flag);
  if (idx === -1) return defaultValue;
  return process.argv[idx + 1] ?? defaultValue;
}

function parseBooleanArg(flag, defaultValue) {
  const value = getArgValue(flag, undefined);
  if (value === "true") return true;
  if (value === "false") return false;
  return defaultValue;
}

function escapeCsvValue(value) {
  const stringValue = value === null || value === undefined ? "" : String(value);
  return `"${stringValue.replace(/"/g, '""')}"`;
}

function readCsvRows(filePath) {
  const csvData = fs.readFileSync(filePath, "utf8");
  const parsed = Papa.parse(csvData, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors?.length) {
    const first = parsed.errors[0];
    throw new Error(`CSV parse failed near row ${first.row}: ${first.message}`);
  }

  return parsed.data || [];
}

function makeRowKey(row) {
  return String(row["Corporate Detail Link"] || "").trim() ||
    `${row["Corporate Name"] || ""}__${row["Document Number"] || row["Input Document Number"] || ""}`;
}

function readExistingRows(outPath) {
  const rowsByKey = new Map();
  if (!fs.existsSync(outPath)) return rowsByKey;

  for (const row of readCsvRows(outPath)) {
    for (const column of OUTPUT_COLUMNS) {
      if (!(column in row)) row[column] = "";
    }
    rowsByKey.set(makeRowKey(row), row);
  }

  return rowsByKey;
}

function writeRows(outPath, rows) {
  const lines = [
    OUTPUT_COLUMNS.join(","),
    ...rows.map((row) => OUTPUT_COLUMNS.map((column) => escapeCsvValue(row[column] ?? "")).join(",")),
  ];
  fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
}

async function fetchDetailHtml(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function scrapeDetailPage(parsePage, html) {
  await parsePage.setContent(html, { waitUntil: "domcontentloaded" });

  return await parsePage.evaluate((baseUrl) => {
    const clean = (value) => String(value || "")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const text = (node) => clean(node?.innerText || node?.textContent || "");
    const oneLine = (node) => clean(node?.textContent || "").replace(/\s+/g, " ");
    const absoluteUrl = (href) => {
      try {
        return new URL(href, baseUrl).href;
      } catch {
        return href || "";
      }
    };

    const detailRoot = document.querySelector(".searchResultDetail") || document;
    const entityParagraphs = Array.from(detailRoot.querySelectorAll(".detailSection.corporationName p"));
    const result = {
      entityType: text(entityParagraphs[0]),
      entityName: text(entityParagraphs[1]),
      filing: {},
      principalAddress: "",
      principalAddressChanged: "",
      mailingAddress: "",
      mailingAddressChanged: "",
      registeredAgentName: "",
      registeredAgentAddress: "",
      registeredAgentNameChanged: "",
      officerDirectorDetail: "",
      officers: [],
      annualReports: [],
      documentImages: [],
    };

    const filingSection = detailRoot.querySelector(".detailSection.filingInformation");
    for (const label of Array.from(filingSection?.querySelectorAll("label") || [])) {
      const key = oneLine(label).replace(/:$/, "");
      const value = oneLine(label.nextElementSibling);
      if (key) result.filing[key] = value;
    }

    const findSection = (heading) => {
      const normalizedHeading = heading.toLowerCase();
      return Array.from(detailRoot.querySelectorAll(".detailSection")).find((section) => {
        const firstSpan = section.querySelector(":scope > span");
        return oneLine(firstSpan).toLowerCase() === normalizedHeading;
      });
    };

    const extractChanged = (section, label) => {
      const spans = Array.from(section?.querySelectorAll(":scope > span") || []);
      const found = spans.map(oneLine).find((value) => value.toLowerCase().startsWith(label.toLowerCase()));
      return found ? found.replace(new RegExp(`^${label}\\s*:?\\s*`, "i"), "").trim() : "";
    };

    const principalSection = findSection("Principal Address");
    result.principalAddress = text(principalSection?.querySelector(":scope > span:nth-of-type(2) div"));
    result.principalAddressChanged = extractChanged(principalSection, "Changed");

    const mailingSection = findSection("Mailing Address");
    result.mailingAddress = text(mailingSection?.querySelector(":scope > span:nth-of-type(2) div"));
    result.mailingAddressChanged = extractChanged(mailingSection, "Changed");

    const registeredAgentSection = findSection("Registered Agent Name & Address");
    const registeredAgentSpans = Array.from(registeredAgentSection?.querySelectorAll(":scope > span") || []);
    result.registeredAgentName = text(registeredAgentSpans[1]);
    result.registeredAgentAddress = text(registeredAgentSpans[2]?.querySelector("div") || registeredAgentSpans[2]);
    result.registeredAgentNameChanged = extractChanged(registeredAgentSection, "Name Changed");

    const officerSection = findSection("Officer/Director Detail");
    result.officerDirectorDetail = text(officerSection);
    if (officerSection) {
      const officerHtml = officerSection.innerHTML
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(div|span|p)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&");

      const lines = officerHtml.split(/\n+/).map(clean).filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        if (!/^Title\b/i.test(lines[i])) continue;
        const title = lines[i].replace(/^Title\s*/i, "").trim();
        const name = lines[i + 1] || "";
        const addressParts = [];
        for (let j = i + 2; j < lines.length && !/^Title\b/i.test(lines[j]); j++) {
          addressParts.push(lines[j]);
        }
        result.officers.push({
          title,
          name,
          address: addressParts.join("\n"),
        });
      }
    }

    const annualReportsSection = findSection("Annual Reports");
    for (const row of Array.from(annualReportsSection?.querySelectorAll("table tr") || [])) {
      const cells = Array.from(row.querySelectorAll("td")).map(oneLine).filter(Boolean);
      if (cells.length >= 2 && !/report year/i.test(cells[0])) {
        result.annualReports.push({ year: cells[0], filedDate: cells[1] });
      }
    }

    const documentImagesSection = findSection("Document Images");
    const documentRows = Array.from(documentImagesSection?.querySelectorAll("table tr") || []);
    for (const row of documentRows) {
      const firstLink = row.querySelector("td:first-child a");
      if (!firstLink) continue;
      const viewLink = row.querySelector("a.ButtonLink") || firstLink;
      result.documentImages.push({
        label: oneLine(firstLink),
        url: absoluteUrl(firstLink.getAttribute("href") || ""),
        viewUrl: absoluteUrl(viewLink.getAttribute("href") || ""),
      });
    }

    return result;
  }, BASE_URL);
}

function buildOutputRow(inputRow, details, status, error = "") {
  const annualReportsText = (details?.annualReports || [])
    .map((report) => `${report.year}: ${report.filedDate}`)
    .join("; ");
  const documentImagesText = (details?.documentImages || [])
    .map((documentImage) => `${documentImage.label} -> ${documentImage.url}`)
    .join("; ");

  return {
    "Corporate Name": inputRow["Corporate Name"] || "",
    "Corporate Detail Link": inputRow["Corporate Detail Link"] || "",
    "Input Document Number": inputRow["Document Number"] || inputRow["Input Document Number"] || "",
    "Input Status": inputRow["Status"] || inputRow["Input Status"] || "",
    "Entity Type": details?.entityType || "",
    "Entity Name": details?.entityName || "",
    "Document Number": details?.filing?.["Document Number"] || "",
    "FEI/EIN Number": details?.filing?.["FEI/EIN Number"] || "",
    "Date Filed": details?.filing?.["Date Filed"] || "",
    "State": details?.filing?.State || "",
    "Status": details?.filing?.Status || "",
    "Last Event": details?.filing?.["Last Event"] || "",
    "Event Date Filed": details?.filing?.["Event Date Filed"] || "",
    "Event Effective Date": details?.filing?.["Event Effective Date"] || "",
    "Principal Address": details?.principalAddress || "",
    "Principal Address Changed": details?.principalAddressChanged || "",
    "Mailing Address": details?.mailingAddress || "",
    "Mailing Address Changed": details?.mailingAddressChanged || "",
    "Registered Agent Name": details?.registeredAgentName || "",
    "Registered Agent Address": details?.registeredAgentAddress || "",
    "Registered Agent Name Changed": details?.registeredAgentNameChanged || "",
    "Officer/Director Detail": details?.officerDirectorDetail || "",
    "Officers JSON": JSON.stringify(details?.officers || []),
    "Annual Reports": annualReportsText,
    "Annual Reports JSON": JSON.stringify(details?.annualReports || []),
    "Document Images": documentImagesText,
    "Document Images JSON": JSON.stringify(details?.documentImages || []),
    "Scraped At": new Date().toISOString(),
    "Scrape Status": status,
    "Error": error,
  };
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  const inputPath = path.resolve(getArgValue("--input", path.join(__dirname, "florida.csv")));
  const outPath = path.resolve(getArgValue("--out", path.join(__dirname, "florida1.csv")));
  const offset = Number(getArgValue("--offset", 0));
  const limitArg = getArgValue("--limit", undefined);
  const limit = limitArg === undefined ? Infinity : Number(limitArg);
  const timeout = Number(getArgValue("--timeout", 30000));
  const flushEvery = Number(getArgValue("--flushEvery", 10));
  const delayMs = Number(getArgValue("--delayMs", 250));
  const concurrency = Math.max(1, Number(getArgValue("--concurrency", 4)));
  const headless = parseBooleanArg("--headless", true);
  const force = process.argv.includes("--force");

  const inputRows = readCsvRows(inputPath)
    .map((row, index) => ({ row, sourceIndex: index + 1 }))
    .slice(offset, Number.isFinite(limit) ? offset + limit : undefined);
  const existingRows = readExistingRows(outPath);
  const outputRowsByKey = new Map(existingRows);

  console.log("=== Florida detail-link scrape ===");
  console.log(`Input: ${inputPath}`);
  console.log(`Output: ${outPath}`);
  console.log(`Rows selected: ${inputRows.length} | Offset: ${offset} | Limit: ${limit}`);
  console.log(`Headless: ${headless} | Timeout(ms): ${timeout} | DelayMs: ${delayMs} | Concurrency: ${concurrency}`);
  console.log(`Existing output rows: ${existingRows.size}`);

  const browser = await chromium.launch({ headless, args: ["--no-sandbox"] });

  let processed = 0;
  let skipped = 0;
  let ok = 0;
  let failed = 0;
  let nextTaskIndex = 0;
  const tasks = [];

  for (const { row: inputRow } of inputRows) {
    const link = String(inputRow["Corporate Detail Link"] || "").trim();
    const key = makeRowKey(inputRow);
    const existing = outputRowsByKey.get(key);

    if (!link) {
      const row = buildOutputRow(inputRow, null, "missing-link", "Missing Corporate Detail Link");
      outputRowsByKey.set(key, row);
      failed++;
      continue;
    }

    if (!force && existing?.["Scrape Status"] === "ok") {
      skipped++;
      continue;
    }

    tasks.push({ inputRow, link, key });
  }

  console.log(`Pending links this run: ${tasks.length} | Already ok: ${skipped}`);

  const flushProgress = () => {
    writeRows(outPath, Array.from(outputRowsByKey.values()));
    console.log(`  flushed ${outputRowsByKey.size} rows`);
  };

  try {
    const workers = Array.from({ length: Math.min(concurrency, tasks.length || 1) }, async (_, workerIndex) => {
      const parsePage = await browser.newPage();
      try {
        while (nextTaskIndex < tasks.length) {
          const taskIndex = nextTaskIndex++;
          const { inputRow, link, key } = tasks[taskIndex];
          const displayName = inputRow["Corporate Name"] || link;
          console.log(`[${taskIndex + 1}/${tasks.length}] worker ${workerIndex + 1}: ${displayName}`);

          try {
            const html = await fetchDetailHtml(link, timeout);
            if (!html.includes("searchResultDetail")) {
              throw new Error("Detail page marker not found");
            }

            const details = await scrapeDetailPage(parsePage, html);
            const row = buildOutputRow(inputRow, details, "ok");
            outputRowsByKey.set(key, row);
            ok++;
          } catch (error) {
            const message = error?.name === "AbortError" ? `Timed out after ${timeout}ms` : error?.message || String(error);
            console.warn(`  failed: ${displayName}: ${message}`);
            const row = buildOutputRow(inputRow, null, "error", message);
            outputRowsByKey.set(key, row);
            failed++;
          }

          processed++;
          if (flushEvery > 0 && processed % flushEvery === 0) {
            flushProgress();
          }

          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      } finally {
        await parsePage.close().catch(() => {});
      }
    });

    await Promise.all(workers);
  } finally {
    writeRows(outPath, Array.from(outputRowsByKey.values()));
    await browser.close().catch(() => {});
  }

  console.log("\n=== Done ===");
  console.log(`OK: ${ok} | Failed: ${failed} | Skipped: ${skipped} | Touched this run: ${processed}`);
  console.log(`Rows in output: ${outputRowsByKey.size}`);
}

main().catch((error) => {
  console.error("Scrape failed:", error);
  process.exitCode = 1;
});
