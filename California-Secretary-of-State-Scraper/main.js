import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import puppeteer from 'puppeteer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SEARCH_URL = 'https://bizfileonline.sos.ca.gov/search/business';
const COMPANIES_DIR_PATH = path.resolve(__dirname, '../companies');
const OUTPUT_CSV_PATH = path.resolve(__dirname, 'california.csv');
const LOGIN_WAIT_MS = Number(process.env.LOGIN_WAIT_MS || 120000);
const NAVIGATION_TIMEOUT_MS = Number(process.env.NAVIGATION_TIMEOUT_MS || 120000);
const SEARCH_INPUT_SELECTOR = 'input.search-input[placeholder="Search by name or file number"]';
const SEARCH_INPUT_SELECTORS = [
  SEARCH_INPUT_SELECTOR,
  'input.search-input',
  'input[placeholder*="Search by name"]',
  'input[type="search"]',
  'input[aria-label*="Search"]'
];

function getChromeExecutablePath() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

function csvEscape(value) {
  const text = (value ?? '').toString().replace(/\r?\n/g, ' ').trim();
  return `"${text.replace(/"/g, '""')}"`;
}

function appendRows(rows) {
  if (!fs.existsSync(OUTPUT_CSV_PATH)) {
    const header = [
      'Search Company',
      'Entity Information',
      'Initial Filing Date',
      'Status',
      'Entity Type',
      'Formed In',
      'Agent'
    ].join(',') + '\n';
    fs.writeFileSync(OUTPUT_CSV_PATH, header, 'utf8');
  }

  if (!rows.length) return;

  const content = rows.map((row) => {
    return [
      csvEscape(row.searchCompany),
      csvEscape(row.entityInformation),
      csvEscape(row.initialFilingDate),
      csvEscape(row.status),
      csvEscape(row.entityType),
      csvEscape(row.formedIn),
      csvEscape(row.agent)
    ].join(',');
  }).join('\n') + '\n';

  fs.appendFileSync(OUTPUT_CSV_PATH, content, 'utf8');
}

function initializeOutputCsv() {
  const header = [
    'Search Company',
    'Entity Information',
    'Initial Filing Date',
    'Status',
    'Entity Type',
    'Formed In',
    'Agent'
  ].join(',') + '\n';
  fs.writeFileSync(OUTPUT_CSV_PATH, header, 'utf8');
}

function loadCompaniesFromCsv(filePath) {
  const fileContent = fs.readFileSync(filePath, 'utf8');
  const records = parse(fileContent, { columns: true, skip_empty_lines: true });

  const keysToTry = ['Company Name', 'company', 'company_name', 'name', 'Company'];
  return records
    .map((item) => {
      for (const key of keysToTry) {
        if (item[key]?.trim()) return item[key].trim();
      }
      const firstValue = Object.values(item)[0];
      return (typeof firstValue === 'string' ? firstValue.trim() : '');
    })
    .filter(Boolean);
}

function loadCompaniesFromTxt(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function loadCompanies() {
  const entries = fs.existsSync(COMPANIES_DIR_PATH) ? fs.readdirSync(COMPANIES_DIR_PATH) : [];
  const files = entries
    .map((name) => path.resolve(COMPANIES_DIR_PATH, name))
    .filter((filePath) => fs.statSync(filePath).isFile());

  const preferredFiles = files.filter((filePath) => {
    const base = path.basename(filePath).toLowerCase();
    return base.includes('companies');
  });
  const orderedFiles = [...preferredFiles, ...files.filter((p) => !preferredFiles.includes(p))];

  const names = [];
  for (const filePath of orderedFiles) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.csv') {
      names.push(...loadCompaniesFromCsv(filePath));
      continue;
    }
    if (ext === '.txt') {
      names.push(...loadCompaniesFromTxt(filePath));
    }
  }

  if (!names.length) {
    throw new Error(`No companies found in ${COMPANIES_DIR_PATH}. Add a .csv or .txt file with company names.`);
  }

  return [...new Set(names)];
}

async function scrapeCurrentTable(page, searchCompany) {
  await page.waitForSelector('table.div-table.center-container tbody.div-table-body tr.div-table-row', { timeout: 45000 });

  const rows = await page.$$eval('table.div-table.center-container tbody.div-table-body tr.div-table-row', (trElements, company) => {
    return trElements.map((tr) => {
      const cells = Array.from(tr.querySelectorAll('td'));
      return {
        searchCompany: company,
        entityInformation: cells[0]?.innerText?.trim() || '',
        initialFilingDate: cells[1]?.innerText?.trim() || '',
        status: cells[2]?.innerText?.trim() || '',
        entityType: cells[3]?.innerText?.trim() || '',
        formedIn: cells[4]?.innerText?.trim() || '',
        agent: cells[5]?.innerText?.trim() || ''
      };
    });
  }, searchCompany);

  return rows;
}

async function gotoSearchPage(page) {
  // This site often keeps long-running network connections; avoid strict networkidle waits.
  await page.goto(SEARCH_URL, { waitUntil: 'domcontentloaded', timeout: NAVIGATION_TIMEOUT_MS });
}

async function getVisibleSearchInput(page) {
  for (const selector of SEARCH_INPUT_SELECTORS) {
    const inputs = await page.$$(selector);
    for (const input of inputs) {
      const box = await input.boundingBox();
      if (box && box.width > 0 && box.height > 0) {
        return input;
      }
      await input.dispose();
    }
  }

  throw new Error('Visible search input not found');
}

async function clickSearch(page, companyName) {
  const buttonSelector = 'button.search-button[aria-label="Execute search"]';
  const typingDelayMs = Number(process.env.SEARCH_TYPE_DELAY_MS || 80);

  // The page re-renders often; retry detached-node failures a few times.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const searchInput = await getVisibleSearchInput(page);
      await searchInput.click();
      await searchInput.type(companyName, { delay: typingDelayMs });
      await searchInput.dispose();

      await page.waitForSelector(buttonSelector, { visible: true, timeout: 30000 });
      await page.waitForFunction((selector) => {
        const button = document.querySelector(selector);
        if (!button) return false;
        const ariaDisabled = button.getAttribute('aria-disabled');
        return ariaDisabled !== 'true' && !button.disabled;
      }, { timeout: 30000 }, buttonSelector);

      await page.evaluate((selector) => {
        const button = document.querySelector(selector);
        if (!button) throw new Error('Search button not found');
        button.click();
      }, buttonSelector);

      return;
    } catch (error) {
      const message = error?.message || '';
      const isDetachedNode =
        message.includes('Node is detached from document')
        || message.includes('Cannot find context with specified id')
        || message.includes('Execution context was destroyed');

      if (!isDetachedNode || attempt === 3) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
}

async function waitForSearchResults(page) {
  await Promise.race([
    page.waitForSelector('table.div-table.center-container tbody.div-table-body tr.div-table-row', { timeout: 45000 }),
    page.waitForSelector('table.div-table.center-container', { timeout: 45000 }),
    page.waitForSelector('.no-results, .empty-state', { timeout: 45000 })
  ]).catch(() => null);
}

async function clickNextResultsPage(page) {
  const nextSelector = 'button[aria-label*="Next"], button[title*="Next"]';
  const hasNext = await page.evaluate((selector) => {
    const nextButton = document.querySelector(selector);
    if (!nextButton) return false;
    return !nextButton.disabled && nextButton.getAttribute('aria-disabled') !== 'true';
  }, nextSelector);

  if (!hasNext) return false;

  const firstRowBefore = await page.$eval(
    'table.div-table.center-container tbody.div-table-body tr.div-table-row td:first-child .cell, table.div-table.center-container tbody.div-table-body tr.div-table-row td:first-child',
    (el) => (el.textContent || '').trim()
  ).catch(() => '');

  await page.evaluate((selector) => {
    const nextButton = document.querySelector(selector);
    if (!nextButton) throw new Error('Next button not found');
    nextButton.click();
  }, nextSelector);

  await page.waitForFunction((previousValue) => {
    const cell = document.querySelector('table.div-table.center-container tbody.div-table-body tr.div-table-row td:first-child .cell, table.div-table.center-container tbody.div-table-body tr.div-table-row td:first-child');
    const currentValue = (cell?.textContent || '').trim();
    return currentValue && currentValue !== previousValue;
  }, { timeout: 30000 }, firstRowBefore).catch(() => null);

  return true;
}

async function ensureSearchPageReady(page) {
  const currentUrl = page.url();
  if (!currentUrl || currentUrl === 'about:blank') {
    await gotoSearchPage(page);
  }

  const hasSearchInput = await page.$(SEARCH_INPUT_SELECTOR);

  if (hasSearchInput) {
    await page.waitForSelector(SEARCH_INPUT_SELECTOR, { visible: true, timeout: 45000 });
    return;
  }

  if (!page.url().includes('/auth')) {
    await gotoSearchPage(page);
    if (await page.$(SEARCH_INPUT_SELECTOR)) {
      await page.waitForSelector(SEARCH_INPUT_SELECTOR, { visible: true, timeout: 45000 });
      return;
    }
  }

  if (!page.url().includes('/auth')) {
    throw new Error(`Search page did not load expected input. Current URL: ${page.url()}`);
  }

  console.log(`  -> login required; complete sign-in in opened browser (waiting up to ${Math.floor(LOGIN_WAIT_MS / 1000)}s)`);
  await page.waitForFunction((selector) => {
    return location.pathname.includes('/search/business')
      && !!document.querySelector(selector);
  }, { timeout: LOGIN_WAIT_MS }, SEARCH_INPUT_SELECTOR);
  await page.waitForSelector(SEARCH_INPUT_SELECTOR, { visible: true, timeout: 45000 });
}

async function scrapeCompany(page, companyName) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      // Open a fresh search page so the input starts empty; no clear/backspace required.
      await gotoSearchPage(page);
      await ensureSearchPageReady(page);
      await clickSearch(page, companyName);

      await waitForSearchResults(page);

      const hasTable = await page.$('table.div-table.center-container');
      if (!hasTable) {
        return [];
      }

      const allRows = [];
      let pageGuard = 0;

      while (pageGuard < 100) {
        pageGuard += 1;
        const rows = await scrapeCurrentTable(page, companyName);
        allRows.push(...rows);

        const movedNext = await clickNextResultsPage(page);
        if (!movedNext) break;
        await waitForSearchResults(page);
      }

      return allRows;
    } catch (error) {
      const message = (error?.message || '').toLowerCase();
      const shouldRetry = (
        message.includes('execution context was destroyed')
        || message.includes('navigation timeout')
        || message.includes('timeout')
      ) && attempt < 3;
      if (!shouldRetry) throw error;
      console.log(`  -> retrying "${companyName}" (attempt ${attempt + 1}/3)`);
      await gotoSearchPage(page).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    }
  }

  return [];
}

function isBrowserConnectionError(error) {
  const message = (error?.message || '').toLowerCase();
  return message.includes('target closed')
    || message.includes('connection closed')
    || message.includes('browser has disconnected')
    || message.includes('session closed');
}

async function launchBrowser(chromePath) {
  return puppeteer.launch({
    headless: false,
    executablePath: chromePath || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
}

async function main() {
  const companies = loadCompanies();
  const limit = Number(process.env.LIMIT_COMPANIES || 0);
  const selectedCompanies = Number.isFinite(limit) && limit > 0
    ? companies.slice(0, limit)
    : companies;
  initializeOutputCsv();
  console.log(`Loaded ${companies.length} companies from ${COMPANIES_DIR_PATH}`);
  if (selectedCompanies.length !== companies.length) {
    console.log(`Running in limited mode: ${selectedCompanies.length} companies`);
  }

  const chromePath = getChromeExecutablePath();
  if (chromePath) {
    console.log(`Using local Chrome: ${chromePath}`);
  } else {
    console.log('No local Chrome executable found, Puppeteer will use bundled browser.');
  }

  let browser = await launchBrowser(chromePath);
  let page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.setDefaultTimeout(60000);

  try {
    for (let i = 0; i < selectedCompanies.length; i += 1) {
      const companyName = selectedCompanies[i];
      console.log(`[${i + 1}/${selectedCompanies.length}] Searching: ${companyName}`);

      try {
        if (!browser || !browser.connected) {
          browser = await launchBrowser(chromePath);
          page = await browser.newPage();
          await page.setViewport({ width: 1400, height: 900 });
          page.setDefaultTimeout(60000);
          console.log('  -> browser relaunched after disconnect');
        }

        const rows = await scrapeCompany(page, companyName);
        appendRows(rows);
        console.log(`  -> saved ${rows.length} rows to ${OUTPUT_CSV_PATH}`);
      } catch (error) {
        console.error(`  -> failed for "${companyName}": ${error.message}`);
        if (isBrowserConnectionError(error)) {
          await page?.close().catch(() => {});
          page = null;
          await browser?.close().catch(() => {});
          browser = null;
        }
      }
    }
  } finally {
    await page?.close().catch(() => {});
    await browser?.close().catch(() => {});
    console.log('Browser closed');
  }
}

main().catch((error) => {
  console.error(`Fatal error: ${error.message}`);
  process.exit(1);
});
