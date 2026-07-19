import express from "express";
import cors from "cors";
import { chromium } from "playwright";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());

// Get the current directory for CSV file path
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CSV_FILE = path.join(__dirname, "businesses_data.csv");

/**
 * Extract text content safely from a page element
 */
async function safeInnerText(page, selector) {
  try {
    return await page.innerText(selector);
  } catch (error) {
    console.warn(`Failed to extract text from selector: ${selector}`);
    return null;
  }
}

/**
 * Extract HTML content safely from a page element
 */
async function safeInnerHTML(page, selector) {
  try {
    return await page.innerHTML(selector);
  } catch (error) {
    console.warn(`Failed to extract HTML from selector: ${selector}`);
    return null;
  }
}

/**
 * Extract list of links safely from a page element
 */
async function safeQuerySelectorAll(page, selector) {
  try {
    const elements = await page.locator(selector).all();
    const hrefs = [];
    for (const element of elements) {
      const href = await element.getAttribute("href");
      if (href) {
        hrefs.push(href);
      }
    }
    return hrefs;
  } catch (error) {
    console.warn(`Failed to extract elements from selector: ${selector}`);
    return [];
  }
}

/**
 * Main scraping function
 */
async function crawlBusinessDetails(businessName) {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
  });

  try {
    const page = await browser.newPage();

    // Navigate to the search page
    console.log("Navigating to Florida SunBiz search page...");
    await page.goto(
      "https://search.sunbiz.org/Inquiry/CorporationSearch/ByName/"
    );

    // Search for business
    console.log(`Searching for business: ${businessName}`);
    await page.fill("input[name='SearchTerm']", businessName);
    await page.click("input[type='submit'][value='Search Now']");
    await page.waitForLoadState("networkidle");

    // Extract search results
    const results = [];
    const rows = await page.locator("#search-results tbody tr").all();

    console.log(`Found ${rows.length} search results`);

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const row = rows[rowIndex];
      const columns = await row.locator("td").all();

      if (columns.length >= 3) {
        try {
          const detailLink = await columns[0].locator("a").first();
          const detailUrl = await detailLink.getAttribute("href");

          if (!detailUrl) {
            console.warn(`No detail URL found for row ${rowIndex}`);
            continue;
          }

          // Open detail page in a new context to avoid blocking
          const detailPage = await browser.newPage();

          try {
            console.log(`Fetching details from row ${rowIndex + 1}...`);
            await detailPage.goto(
              `https://search.sunbiz.org${detailUrl}`
            );

            // Extract detailed information
            const businessInfo = {};

            businessInfo.corporate_name = await safeInnerText(
              detailPage,
              ".corporationName p:nth-child(2)"
            );

            businessInfo.document_number = await safeInnerText(
              detailPage,
              "label[for='Detail_DocumentId'] + span"
            );

            businessInfo.fein_number = await safeInnerText(
              detailPage,
              "label[for='Detail_FeiEinNumber'] + span"
            );

            businessInfo.date_filed = await safeInnerText(
              detailPage,
              "label[for='Detail_FileDate'] + span"
            );

            businessInfo.state = await safeInnerText(
              detailPage,
              "label[for='Detail_EntityStateCountry'] + span"
            );

            businessInfo.status = await safeInnerText(
              detailPage,
              "label[for='Detail_Status'] + span"
            );

            businessInfo.principal_address = await safeInnerHTML(
              detailPage,
              ".detailSection:nth-of-type(3) div"
            );

            businessInfo.mailing_address = await safeInnerHTML(
              detailPage,
              ".detailSection:nth-of-type(4) div"
            );

            businessInfo.registered_agent = await safeInnerHTML(
              detailPage,
              ".detailSection:nth-of-type(5) div"
            );

            businessInfo.officer_director_detail = await safeInnerHTML(
              detailPage,
              ".detailSection:nth-of-type(6) div"
            );

            // Extract annual reports
            const annualReportHrefs = await safeQuerySelectorAll(
              detailPage,
              ".detailSection:nth-of-type(7) table a"
            );
            businessInfo.annual_reports = annualReportHrefs.map(
              (href) => `https://search.sunbiz.org${href}`
            );

            // Extract document images
            const documentImageHrefs = await safeQuerySelectorAll(
              detailPage,
              ".detailSection:nth-of-type(8) table a"
            );
            businessInfo.document_images = documentImageHrefs.map(
              (href) => `https://search.sunbiz.org${href}`
            );

            results.push(businessInfo);
          } finally {
            await detailPage.close();
          }
        } catch (error) {
          console.error(`Error processing row ${rowIndex}:`, error.message);
          continue;
        }
      }
    }

    await page.close();
    return results;
  } finally {
    await browser.close();
  }
}

/**
 * Convert business object to CSV row
 */
function businessToCSVRow(business) {
  const escapeCSV = (value) => {
    if (value === null || value === undefined) {
      return '""';
    }
    const stringValue = String(value);
    // Escape quotes and wrap in quotes if contains comma, quotes, or newlines
    if (stringValue.includes('"') || stringValue.includes(",") || stringValue.includes("\n")) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return `"${stringValue}"`;
  };

  const annualReports = Array.isArray(business.annual_reports)
    ? business.annual_reports.join("; ")
    : "";
  const documentImages = Array.isArray(business.document_images)
    ? business.document_images.join("; ")
    : "";

  return [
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

/**
 * Initialize CSV file with headers if it doesn't exist
 */
async function initializeCSVFile() {
  const headers =
    '"Corporate Name","Document Number","FEIN Number","Date Filed","State","Status","Principal Address","Mailing Address","Registered Agent","Officer/Director Detail","Annual Reports","Document Images"';

  if (!fs.existsSync(CSV_FILE)) {
    fs.writeFileSync(CSV_FILE, headers + "\n", "utf8");
    console.log(`CSV file created: ${CSV_FILE}`);
  }
}

/**
 * Store business data in CSV file
 */
async function storeBusinessDataInCSV(businesses) {
  const insertedCount = { success: 0, failed: 0 };

  await initializeCSVFile();

  for (const business of businesses) {
    try {
      const csvRow = businessToCSVRow(business);
      fs.appendFileSync(CSV_FILE, csvRow + "\n", "utf8");

      console.log(
        `Successfully saved: ${business.corporate_name || "Unknown"}`
      );
      insertedCount.success++;
    } catch (error) {
      console.error(
        `Error saving business ${business.corporate_name || "Unknown"}:`,
        error.message
      );
      insertedCount.failed++;
    }
  }

  return insertedCount;
}

/**
 * POST /crawl/
 * Request body: { business_name: string }
 */
app.post("/crawl/", async (req, res) => {
  try {
    const { business_name } = req.body;

    if (!business_name) {
      return res.status(400).json({
        error: "Missing required field: business_name",
      });
    }

    console.log(
      `\n=== Starting crawl for: ${business_name} ===`
    );

    // Scrape business details
    const results = await crawlBusinessDetails(business_name);

    if (results.length === 0) {
      return res.status(200).json({
        message: "No businesses found",
        results: [],
        inserted: { success: 0, failed: 0 },
      });
    }

    // Store in CSV file
    console.log(`\nSaving ${results.length} businesses to CSV...`);
    const insertedCount = await storeBusinessDataInCSV(results);

    console.log(`=== Crawl completed ===`);
    console.log(`CSV file location: ${CSV_FILE}\n`);

    res.json({
      message: `Successfully crawled and stored business data`,
      results_found: results.length,
      inserted: insertedCount,
      results: results,
    });
  } catch (error) {
    console.error("Error in /crawl/ endpoint:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

/**
 * Health check endpoint
 */
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Start the server
 */
const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Florida Secretary of State Scraper running on port ${PORT}`);
  console.log(`POST /crawl/ - Crawl business details`);
  console.log(`GET /health - Health check`);
});

export default app;
