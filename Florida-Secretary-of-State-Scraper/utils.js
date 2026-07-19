/**
 * Utility functions for the Florida Secretary of State Scraper
 */

/**
 * Extract text content safely from a page element
 * @param {Page} page - Playwright page instance
 * @param {string} selector - CSS selector
 * @returns {Promise<string|null>} - Text content or null if not found
 */
export async function safeInnerText(page, selector) {
  try {
    return await page.innerText(selector);
  } catch (error) {
    console.warn(`Failed to extract text from selector: ${selector}`);
    return null;
  }
}

/**
 * Extract HTML content safely from a page element
 * @param {Page} page - Playwright page instance
 * @param {string} selector - CSS selector
 * @returns {Promise<string|null>} - HTML content or null if not found
 */
export async function safeInnerHTML(page, selector) {
  try {
    return await page.innerHTML(selector);
  } catch (error) {
    console.warn(`Failed to extract HTML from selector: ${selector}`);
    return null;
  }
}

/**
 * Extract list of hrefs safely from page elements
 * @param {Page} page - Playwright page instance
 * @param {string} selector - CSS selector
 * @returns {Promise<Array<string>>} - Array of href values or empty array if not found
 */
export async function safeQuerySelectorAll(page, selector) {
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
 * Format business data for Supabase insertion
 * @param {Object} business - Raw business info from scraper
 * @returns {Object} - Formatted business data
 */
export function formatBusinessData(business) {
  return {
    corporate_name: business.corporate_name || null,
    document_number: business.document_number || null,
    fein_number: business.fein_number || null,
    date_filed: business.date_filed || null,
    state: business.state || null,
    status: business.status || null,
    principal_address: business.principal_address || null,
    mailing_address: business.mailing_address || null,
    registered_agent: business.registered_agent || null,
    officer_director_detail: business.officer_director_detail || null,
    document_images: Array.isArray(business.document_images)
      ? business.document_images
      : [],
    annual_reports: Array.isArray(business.annual_reports)
      ? business.annual_reports
      : [],
  };
}

/**
 * Validate request body for crawl endpoint
 * @param {Object} body - Request body
 * @returns {Object} - Validation result { valid: boolean, error?: string }
 */
export function validateCrawlRequest(body) {
  if (!body) {
    return { valid: false, error: "Request body is required" };
  }

  if (!body.business_name) {
    return { valid: false, error: "Missing required field: business_name" };
  }

  if (typeof body.business_name !== "string") {
    return {
      valid: false,
      error: "business_name must be a string",
    };
  }

  if (body.business_name.trim().length === 0) {
    return {
      valid: false,
      error: "business_name cannot be empty",
    };
  }

  return { valid: true };
}

/**
 * Delay execution for a given number of milliseconds
 * @param {number} ms - Milliseconds to delay
 * @returns {Promise<void>}
 */
export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sanitize business name for URL parameter
 * @param {string} name - Business name
 * @returns {string} - Sanitized name
 */
export function sanitizeBusinessName(name) {
  return name.trim().slice(0, 255); // Limit to 255 characters
}

/**
 * Parse HTML address content (simple version)
 * @param {string} html - HTML content
 * @returns {Object} - Parsed address
 */
export function parseAddressHTML(html) {
  if (!html) return null;

  try {
    // Simple extraction - in production, use a proper HTML parser
    const lines = html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line);

    return {
      raw: html,
      lines: lines,
      fullText: lines.join(", "),
    };
  } catch (error) {
    console.warn("Failed to parse address HTML", error);
    return {
      raw: html,
      lines: [],
      fullText: "",
    };
  }
}
