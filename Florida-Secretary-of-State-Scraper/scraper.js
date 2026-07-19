/**
 * Florida Secretary of State Scraper Module
 * Can be imported and used in other projects
 */

import { chromium } from "playwright";
import {
  safeInnerText,
  safeInnerHTML,
  safeQuerySelectorAll,
} from "./utils.js";
import { SELECTORS, BROWSER_OPTIONS } from "./config.js";

/**
 * Main scraper class for Florida SunBiz
 */
export class FloridaSunBizScraper {
  constructor(options = {}) {
    this.browserOptions = { ...BROWSER_OPTIONS, ...options.browserOptions };
    this.baseUrl = "https://search.sunbiz.org";
    this.searchPageUrl =
      "https://search.sunbiz.org/Inquiry/CorporationSearch/ByName/";
    this.verbose = options.verbose || false;
  }

  log(message) {
    if (this.verbose) {
      console.log(`[SunBiz Scraper] ${message}`);
    }
  }

  warn(message) {
    console.warn(`[SunBiz Scraper] ${message}`);
  }

  /**
   * Scrape business details for a single business name
   * @param {string} businessName - Name of the business to search
   * @returns {Promise<Array>} - Array of business objects
   */
  async scrapeBusinesses(businessName) {
    const browser = await chromium.launch(this.browserOptions);

    try {
      const page = await browser.newPage();
      this.log(`Navigating to ${this.searchPageUrl}`);
      await page.goto(this.searchPageUrl);

      // Perform search
      this.log(`Searching for: ${businessName}`);
      await page.fill(SELECTORS.searchInput, businessName);
      await page.click(SELECTORS.searchButton);
      await page.waitForLoadState("networkidle");

      // Extract results
      const results = [];
      const rows = await page.locator(SELECTORS.searchResultsTable).all();
      this.log(`Found ${rows.length} search results`);

      for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
        const row = rows[rowIndex];
        const columns = await row.locator(SELECTORS.resultTableCell).all();

        if (columns.length >= 3) {
          try {
            const detailLink = await columns[0]
              .locator(SELECTORS.resultDetailLink)
              .first();
            const detailUrl = await detailLink.getAttribute("href");

            if (!detailUrl) {
              this.warn(`No detail URL found for row ${rowIndex}`);
              continue;
            }

            const detailPage = await browser.newPage();

            try {
              this.log(`Fetching details from row ${rowIndex + 1}/${rows.length}`);
              await detailPage.goto(
                `${this.baseUrl}${detailUrl}`
              );

              const businessInfo = await this.extractBusinessDetails(detailPage);
              results.push(businessInfo);
            } finally {
              await detailPage.close();
            }
          } catch (error) {
            this.warn(
              `Error processing row ${rowIndex}: ${error.message}`
            );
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
   * Extract detailed information from a business detail page
   * @param {Page} page - Playwright page instance
   * @returns {Promise<Object>} - Business information object
   */
  async extractBusinessDetails(page) {
    const businessInfo = {};

    businessInfo.corporate_name = await safeInnerText(
      page,
      SELECTORS.corporateName
    );

    businessInfo.document_number = await safeInnerText(
      page,
      SELECTORS.documentId
    );

    businessInfo.fein_number = await safeInnerText(
      page,
      SELECTORS.feiEinNumber
    );

    businessInfo.date_filed = await safeInnerText(
      page,
      SELECTORS.fileDate
    );

    businessInfo.state = await safeInnerText(
      page,
      SELECTORS.entityStateCountry
    );

    businessInfo.status = await safeInnerText(
      page,
      SELECTORS.status
    );

    businessInfo.principal_address = await safeInnerHTML(
      page,
      SELECTORS.principalAddress
    );

    businessInfo.mailing_address = await safeInnerHTML(
      page,
      SELECTORS.mailingAddress
    );

    businessInfo.registered_agent = await safeInnerHTML(
      page,
      SELECTORS.registeredAgent
    );

    businessInfo.officer_director_detail = await safeInnerHTML(
      page,
      SELECTORS.officerDirectorDetail
    );

    const annualReportHrefs = await safeQuerySelectorAll(
      page,
      SELECTORS.annualReports
    );
    businessInfo.annual_reports = annualReportHrefs.map(
      (href) => `${this.baseUrl}${href}`
    );

    const documentImageHrefs = await safeQuerySelectorAll(
      page,
      SELECTORS.documentImages
    );
    businessInfo.document_images = documentImageHrefs.map(
      (href) => `${this.baseUrl}${href}`
    );

    return businessInfo;
  }

  /**
   * Scrape multiple businesses
   * @param {Array<string>} businessNames - Array of business names
   * @returns {Promise<Object>} - Results object with success/failure counts
   */
  async scrapeMultiple(businessNames) {
    const results = {
      total: businessNames.length,
      successful: 0,
      failed: 0,
      businessesFound: 0,
      data: [],
      errors: [],
    };

    for (const businessName of businessNames) {
      try {
        this.log(`Processing: ${businessName}`);
        const businesses = await this.scrapeBusinesses(businessName);
        results.businessesFound += businesses.length;
        results.data.push({
          searchTerm: businessName,
          count: businesses.length,
          results: businesses,
        });
        results.successful++;
      } catch (error) {
        this.warn(`Failed to scrape ${businessName}: ${error.message}`);
        results.failed++;
        results.errors.push({
          businessName,
          error: error.message,
        });
      }
    }

    return results;
  }
}

// Export for use in other modules
export default FloridaSunBizScraper;
