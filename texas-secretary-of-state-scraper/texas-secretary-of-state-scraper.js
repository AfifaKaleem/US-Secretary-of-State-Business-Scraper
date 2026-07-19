const fs = require('node:fs');
const path = require('node:path');

const SEARCH_URL = 'https://comptroller.texas.gov/taxes/franchise/account-status/search';
const BASE_URL = 'https://comptroller.texas.gov';
const COMPANIES_CSV_PATH = path.resolve(__dirname, '../companies/companies_progress.csv');
const OUTPUT_CSV_PATH = path.resolve(__dirname, 'texas.csv');
const NAME_INPUT_SELECTOR = '#name';
const SUBMIT_BUTTON_SELECTOR = '#submitBtn';
const RESULT_TABLE_SELECTOR = '#resultTable';
const NEXT_BUTTON_SELECTOR = '#resultTable_next';

const RESULT_TIMEOUT_MS = Number(process.env.RESULT_TIMEOUT_MS || 45000);
const NAVIGATION_TIMEOUT_MS = Number(process.env.NAVIGATION_TIMEOUT_MS || 90000);
const DELAY_MS = Number(process.env.DELAY_MS || 1000);
const MAX_TABLE_PAGES = Number(process.env.MAX_TABLE_PAGES || 1000);
const HEADLESS = String(process.env.HEADLESS || 'false').toLowerCase() === 'true';

const OUTPUT_COLUMNS = [
  'Search Company',
  'Search Term',
  'Name',
  'Taxpayer Number',
  'Zip',
  'Detail URL',
  'Texas Taxpayer Number',
  'Mailing Address',
  'Right to Transact Business in Texas',
  'State of Formation',
  'SOS Registration Status',
  'Effective SOS Registration Date',
  'Texas SOS File Number',
  'Registered Agent Name',
  'Registered Office Street Address',
  'Public Information Report Year',
  'Public Information Report Title',
  'Public Information Report Name and Address'
];
const DETAIL_COLUMNS = OUTPUT_COLUMNS.slice(6);
const outputRowKeys = new Set();
const outputRowsByKey = new Map();
const outputRowOrder = [];

const OUTPUT_FIELD_ALIASES = {
  'Search Company': ['searchCompany', 'Search Company'],
  'Search Term': ['searchTerm', 'Search Term'],
  Name: ['name', 'Name'],
  'Taxpayer Number': ['taxpayerNumber', 'Taxpayer Number'],
  Zip: ['zip', 'Zip'],
  'Detail URL': ['detailUrl', 'Detail URL'],
  'Texas Taxpayer Number': ['texasTaxpayerNumber', 'Texas Taxpayer Number'],
  'Mailing Address': ['mailingAddress', 'Mailing Address'],
  'Right to Transact Business in Texas': ['rightToTransactBusinessInTexas', 'Right to Transact Business in Texas'],
  'State of Formation': ['stateOfFormation', 'State of Formation'],
  'SOS Registration Status': ['sosRegistrationStatus', 'SOS Registration Status'],
  'Effective SOS Registration Date': ['effectiveSosRegistrationDate', 'Effective SOS Registration Date'],
  'Texas SOS File Number': ['texasSosFileNumber', 'Texas SOS File Number'],
  'Registered Agent Name': ['registeredAgentName', 'Registered Agent Name'],
  'Registered Office Street Address': ['registeredOfficeStreetAddress', 'Registered Office Street Address'],
  'Public Information Report Year': ['publicInformationReportYear', 'Public Information Report Year'],
  'Public Information Report Title': ['publicInformationReportTitle', 'Public Information Report Title'],
  'Public Information Report Name and Address': [
    'publicInformationReportNameAndAddress',
    'Public Information Report Name and Address'
  ]
};

function csvEscape(value) {
  const text = (value ?? '').toString().replace(/\r?\n/g, ' ').trim();
  return `"${text.replace(/"/g, '""')}"`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  function finishField() {
    row.push(field);
    field = '';
  }

  function finishRow() {
    finishField();
    rows.push(row);
    row = [];
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      finishField();
    } else if (char === '\n') {
      finishRow();
    } else if (char === '\r') {
      if (text[i + 1] === '\n') continue;
      finishRow();
    } else {
      field += char;
    }
  }

  if (field.length || row.length) {
    finishRow();
  }

  return rows;
}

function loadCompanies() {
  if (!fs.existsSync(COMPANIES_CSV_PATH)) {
    throw new Error(`Company CSV not found: ${COMPANIES_CSV_PATH}`);
  }

  const csvText = fs.readFileSync(COMPANIES_CSV_PATH, 'utf8');
  const rows = parseCsv(csvText).filter((row) => row.some((value) => value.trim()));

  if (rows.length < 2) {
    throw new Error(`No company rows found in ${COMPANIES_CSV_PATH}`);
  }

  const headers = rows[0].map((header) => header.replace(/^\uFEFF/, '').trim());
  const preferredColumns = ['Company Name', 'Search Name', 'company', 'company_name', 'name', 'Company'];
  const preferredIndexes = preferredColumns
    .map((column) => headers.findIndex((header) => header.toLowerCase() === column.toLowerCase()))
    .filter((index) => index >= 0);

  const names = [];
  for (const row of rows.slice(1)) {
    let companyName = '';

    for (const index of preferredIndexes) {
      if (row[index]?.trim()) {
        companyName = row[index].trim();
        break;
      }
    }

    if (!companyName) {
      companyName = row.find((value) => value?.trim())?.trim() || '';
    }

    if (companyName) {
      names.push(companyName);
    }
  }

  return [...new Set(names)];
}

function normalizeSearchTerm(companyName) {
  const compactName = companyName.replace(/\s+/g, ' ').trim();
  return compactName.slice(0, 50).trim();
}

function readCsvObjects(filePath) {
  const rows = parseCsv(fs.readFileSync(filePath, 'utf8'))
    .filter((row) => row.some((value) => String(value || '').trim()));
  if (rows.length < 1) return { headers: [], objects: [] };

  const headers = rows[0].map((header) => header.replace(/^\uFEFF/, '').trim());
  const objects = rows.slice(1).map((row) => {
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = row[index] || '';
    });
    return obj;
  });

  return { headers, objects };
}

function getOutputValue(row, column) {
  const aliases = OUTPUT_FIELD_ALIASES[column] || [column];
  for (const alias of aliases) {
    if (row[alias] !== undefined && row[alias] !== null) {
      return row[alias];
    }
  }

  return '';
}

function formatOutputCsvRows(rows) {
  const lines = [
    OUTPUT_COLUMNS.join(','),
    ...rows.map((row) => OUTPUT_COLUMNS.map((column) => csvEscape(getOutputValue(row, column))).join(','))
  ];

  return `${lines.join('\n')}\n`;
}

function normalizeKeyValue(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function makeOutputRowKey(row) {
  const detailUrl = normalizeKeyValue(row.detailUrl ?? row['Detail URL']);
  if (detailUrl) return `detail:${detailUrl}`;

  const taxpayerNumber = normalizeKeyValue(
    row.taxpayerNumber
    ?? row['Taxpayer Number']
    ?? row.texasTaxpayerNumber
    ?? row['Texas Taxpayer Number']
  );
  if (taxpayerNumber) return `taxpayer:${taxpayerNumber}`;

  return [
    'fallback',
    normalizeKeyValue(row.name ?? row.Name),
    normalizeKeyValue(row.zip ?? row.Zip)
  ].join(':');
}

function getDetailUrl(row) {
  return String(getOutputValue(row, 'Detail URL') || '').trim();
}

function hasDetailData(row) {
  return DETAIL_COLUMNS.some((column) => String(getOutputValue(row, column) || '').trim());
}

function buildOutputRow(row) {
  const outputRow = {};
  for (const column of OUTPUT_COLUMNS) {
    outputRow[column] = getOutputValue(row, column);
  }

  return outputRow;
}

function initializeOutputCsv() {
  const header = `${OUTPUT_COLUMNS.join(',')}\n`;

  if (!fs.existsSync(OUTPUT_CSV_PATH) || fs.statSync(OUTPUT_CSV_PATH).size === 0) {
    fs.writeFileSync(OUTPUT_CSV_PATH, header, 'utf8');
    return 'created';
  }

  const { headers, objects } = readCsvObjects(OUTPUT_CSV_PATH);
  const headerMatches = headers.length === OUTPUT_COLUMNS.length
    && OUTPUT_COLUMNS.every((column, index) => headers[index] === column);

  if (!headerMatches) {
    fs.writeFileSync(OUTPUT_CSV_PATH, formatOutputCsvRows(objects), 'utf8');
    return 'updated-header';
  }

  const stats = fs.statSync(OUTPUT_CSV_PATH);
  const fd = fs.openSync(OUTPUT_CSV_PATH, 'r');
  const lastByte = Buffer.alloc(1);

  try {
    fs.readSync(fd, lastByte, 0, 1, stats.size - 1);
  } finally {
    fs.closeSync(fd);
  }

  if (lastByte[0] !== 10 && lastByte[0] !== 13) {
    fs.appendFileSync(OUTPUT_CSV_PATH, '\n', 'utf8');
  }

  return 'appending';
}

function loadExistingOutputKeys() {
  if (!fs.existsSync(OUTPUT_CSV_PATH) || fs.statSync(OUTPUT_CSV_PATH).size === 0) {
    return 0;
  }

  const { objects } = readCsvObjects(OUTPUT_CSV_PATH);
  let loaded = 0;

  for (const row of objects) {
    const outputRow = buildOutputRow(row);
    const key = makeOutputRowKey(outputRow);
    if (!outputRowKeys.has(key)) {
      outputRowKeys.add(key);
      outputRowOrder.push(key);
      loaded += 1;
    }
    outputRowsByKey.set(key, outputRow);
  }

  return loaded;
}

function splitRowsForOutput(rows) {
  const newRows = [];
  const existingRowsNeedingDetails = [];
  let duplicateRows = 0;

  for (const row of rows) {
    const key = makeOutputRowKey(row);
    const existingRow = outputRowsByKey.get(key);

    if (existingRow) {
      duplicateRows += 1;
      if (!hasDetailData(existingRow)) {
        existingRowsNeedingDetails.push({ key, row: { ...existingRow, ...row } });
      }
      continue;
    }

    outputRowKeys.add(key);
    outputRowOrder.push(key);
    newRows.push({ key, row });
  }

  return { newRows, existingRowsNeedingDetails, duplicateRows };
}

function appendRows(rows) {
  if (!rows.length) return 0;

  const csvRows = rows
    .map((row) => OUTPUT_COLUMNS.map((column) => csvEscape(getOutputValue(row, column))).join(','))
    .join('\n') + '\n';

  fs.appendFileSync(OUTPUT_CSV_PATH, csvRows, 'utf8');
  return rows.length;
}

function writeOutputRows() {
  const rows = outputRowOrder
    .map((key) => outputRowsByKey.get(key))
    .filter(Boolean);
  fs.writeFileSync(OUTPUT_CSV_PATH, formatOutputCsvRows(rows), 'utf8');
  return rows.length;
}

function getChromeExecutablePath() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function loadChromium() {
  try {
    return require('playwright-core').chromium;
  } catch (coreError) {
    try {
      return require('playwright').chromium;
    } catch {
      throw new Error(
        'Playwright is not installed. Run `npm install` inside secretary-licensing-details/texas-secretary-of-state-scraper.'
      );
    }
  }
}

async function waitForSearchPage(page) {
  await page.goto(SEARCH_URL, {
    waitUntil: 'domcontentloaded',
    timeout: NAVIGATION_TIMEOUT_MS
  });
  await page.waitForSelector(NAME_INPUT_SELECTOR, { state: 'visible', timeout: RESULT_TIMEOUT_MS });
}

async function submitCompanySearch(page, searchTerm) {
  await page.fill(NAME_INPUT_SELECTOR, '');
  await page.fill(NAME_INPUT_SELECTOR, searchTerm);
  await page.dispatchEvent(NAME_INPUT_SELECTOR, 'input');

  await page.evaluate((submitSelector) => {
    const button = document.querySelector(submitSelector);
    const form = button?.closest('form');
    if (form) {
      form.addEventListener('submit', (event) => event.preventDefault(), { once: true });
    }
  }, SUBMIT_BUTTON_SELECTOR);

  const apiResponsePromise = page.waitForResponse((response) => {
    return response.url().includes('/data-search/franchise-tax')
      && response.request().method() === 'GET';
  }, { timeout: RESULT_TIMEOUT_MS }).catch(() => null);

  await page.click(SUBMIT_BUTTON_SELECTOR);
  const apiResponse = await apiResponsePromise;
  let apiRows = null;
  let apiError = '';

  if (apiResponse) {
    const payload = await apiResponse.json().catch(() => null);
    if (payload?.error) {
      apiError = payload.error;
    }
    if (Array.isArray(payload?.data)) {
      apiRows = payload.data;
    }
  }

  await Promise.race([
    page.waitForFunction((tableSelector) => {
      return !!window.jQuery
        && !!window.jQuery.fn?.DataTable
        && window.jQuery.fn.DataTable.isDataTable(tableSelector);
    }, RESULT_TABLE_SELECTOR, { timeout: RESULT_TIMEOUT_MS }),
    page.waitForSelector(`${RESULT_TABLE_SELECTOR} tbody tr`, { timeout: RESULT_TIMEOUT_MS }),
    page.waitForFunction(() => {
      const alert = document.querySelector('.alert-message');
      return alert && alert.textContent.trim().length > 0;
    }, { timeout: RESULT_TIMEOUT_MS })
  ]).catch(() => null);

  return { apiRows, apiError };
}

async function scrapeVisibleRows(page, searchCompany, searchTerm) {
  return page.$$eval(`${RESULT_TABLE_SELECTOR} tbody tr`, (rowElements, context) => {
    return rowElements
      .map((row) => {
        const cells = Array.from(row.querySelectorAll('td'));
        if (cells.length < 3 || row.classList.contains('dataTables_empty')) {
          return null;
        }

        const link = cells[0].querySelector('a');
        const href = link?.getAttribute('href') || '';
        const detailUrl = href
          ? new URL(href, context.baseUrl).href
          : '';

        return {
          searchCompany: context.searchCompany,
          searchTerm: context.searchTerm,
          name: (link?.textContent || cells[0].textContent || '').trim(),
          taxpayerNumber: (cells[1].textContent || '').trim(),
          zip: (cells[2].textContent || '').trim(),
          detailUrl
        };
      })
      .filter(Boolean);
  }, { searchCompany, searchTerm, baseUrl: BASE_URL });
}

async function clickNextResultsPage(page) {
  const clickResult = await page.evaluate((nextSelector) => {
    const nextButton = document.querySelector(nextSelector);
    if (!nextButton) {
      return { clicked: false, previousInfo: '' };
    }

    const disabled = nextButton.classList.contains('disabled')
      || nextButton.getAttribute('aria-disabled') === 'true';

    if (disabled) {
      return { clicked: false, previousInfo: '' };
    }

    const previousInfo = document.querySelector('#resultTable_info')?.textContent?.trim() || '';
    nextButton.click();
    return { clicked: true, previousInfo };
  }, NEXT_BUTTON_SELECTOR);

  if (!clickResult.clicked) {
    return false;
  }

  await page.waitForFunction((previousInfo) => {
    const currentInfo = document.querySelector('#resultTable_info')?.textContent?.trim() || '';
    return currentInfo && currentInfo !== previousInfo;
  }, clickResult.previousInfo, { timeout: 10000 }).catch(() => null);

  return true;
}

async function scrapePaginatedTable(page, searchCompany, searchTerm) {
  const allRows = [];
  const seenRows = new Set();

  for (let pageNumber = 1; pageNumber <= MAX_TABLE_PAGES; pageNumber += 1) {
    const rows = await scrapeVisibleRows(page, searchCompany, searchTerm).catch(() => []);

    for (const row of rows) {
      const rowKey = [row.name, row.taxpayerNumber, row.zip, row.detailUrl].join('|');
      if (!seenRows.has(rowKey)) {
        seenRows.add(rowKey);
        allRows.push(row);
      }
    }

    const movedNext = await clickNextResultsPage(page);
    if (!movedNext) break;
  }

  return allRows;
}

function rowsFromApi(apiRows, searchCompany, searchTerm) {
  if (!Array.isArray(apiRows)) return [];

  return apiRows.map((row) => {
    const taxpayerNumber = row.taxpayerId ? String(row.taxpayerId).trim() : '';

    return {
      searchCompany,
      searchTerm,
      name: row.name || '',
      taxpayerNumber,
      zip: row.mailingAddressZip || '',
      detailUrl: taxpayerNumber
        ? `${SEARCH_URL}/${encodeURIComponent(taxpayerNumber)}`
        : ''
    };
  });
}

async function scrapeDetailPage(page, detailUrl) {
  if (!detailUrl) return {};

  await page.goto(detailUrl, {
    waitUntil: 'domcontentloaded',
    timeout: NAVIGATION_TIMEOUT_MS
  });

  await Promise.race([
    page.waitForSelector('#content .results-blocks', { timeout: RESULT_TIMEOUT_MS }),
    page.waitForSelector('#table table tbody tr', { timeout: RESULT_TIMEOUT_MS }),
    page.waitForFunction(() => {
      const content = document.querySelector('#content');
      return content && content.textContent.trim().length > 0;
    }, { timeout: RESULT_TIMEOUT_MS })
  ]).catch(() => null);

  return page.evaluate(() => {
    function cleanInlineText(value) {
      return String(value || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\r\n|\r|\n/g, ' | ')
        .replace(/\s+/g, ' ')
        .replace(/\s*\|\s*/g, ' | ')
        .replace(/^\|\s*/, '')
        .replace(/\s*\|$/, '')
        .trim();
    }

    function cleanLabelText(value) {
      return String(value || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\(SOS status updated each business day\)/gi, '')
        .replace(/\r\n|\r|\n/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\s*:\s*$/, '')
        .trim();
    }

    const detailsByLabel = {};
    document.querySelectorAll('#content .row').forEach((row) => {
      const labelElement = row.querySelector('.grey-blocks');
      const valueElement = row.querySelector('.results-blocks');
      if (!labelElement || !valueElement) return;

      const label = cleanLabelText(
        labelElement.querySelector('strong')?.innerText
        || labelElement.innerText
        || labelElement.textContent
      );
      if (!label) return;

      detailsByLabel[label] = cleanInlineText(valueElement.innerText || valueElement.textContent);
    });

    const pirHeading = Array.from(document.querySelectorAll('#table h4'))
      .find((heading) => /Public Information Report for Year/i.test(heading.textContent || ''));
    const publicInformationReportYear = (pirHeading?.textContent || '').match(/Year\s+(\d{4})/i)?.[1] || '';
    const pirRows = [];
    const seenPirRows = new Set();
    Array.from(document.querySelectorAll('#table table tbody tr')).forEach((row) => {
      const title = cleanInlineText(row.querySelector('th')?.innerText || row.querySelector('th')?.textContent);
      const nameAndAddress = cleanInlineText(row.querySelector('td')?.innerText || row.querySelector('td')?.textContent);
      const key = `${title}|${nameAndAddress}`;

      if ((title || nameAndAddress) && !seenPirRows.has(key)) {
        seenPirRows.add(key);
        pirRows.push({ title, nameAndAddress });
      }
    });

    return {
      texasTaxpayerNumber: detailsByLabel['Texas Taxpayer Number'] || '',
      mailingAddress: detailsByLabel['Mailing Address'] || '',
      rightToTransactBusinessInTexas: detailsByLabel['Right to Transact Business in Texas'] || '',
      stateOfFormation: detailsByLabel['State of Formation'] || '',
      sosRegistrationStatus: detailsByLabel['SOS Registration Status'] || '',
      effectiveSosRegistrationDate: detailsByLabel['Effective SOS Registration Date'] || '',
      texasSosFileNumber: detailsByLabel['Texas SOS File Number'] || '',
      registeredAgentName: detailsByLabel['Registered Agent Name'] || '',
      registeredOfficeStreetAddress: detailsByLabel['Registered Office Street Address'] || '',
      publicInformationReportYear,
      publicInformationReportTitle: pirRows.map((row) => row.title).filter(Boolean).join('; '),
      publicInformationReportNameAndAddress: pirRows.map((row) => row.nameAndAddress).filter(Boolean).join('; ')
    };
  });
}

async function addDetailDataToRows(page, rows) {
  const detailedRows = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const detailUrl = getDetailUrl(row);
    const displayName = getOutputValue(row, 'Name') || getOutputValue(row, 'Taxpayer Number') || detailUrl;

    if (!detailUrl) {
      detailedRows.push(row);
      continue;
    }

    try {
      console.log(`  -> scraping detail page ${i + 1}/${rows.length}: ${displayName}`);
      const detailData = await scrapeDetailPage(page, detailUrl);
      detailedRows.push({ ...row, ...detailData });
    } catch (error) {
      console.warn(`  -> detail page failed for ${displayName}: ${error.message}`);
      detailedRows.push(row);
    }
  }

  return detailedRows;
}

async function scrapeCompany(page, companyName) {
  const searchTerm = normalizeSearchTerm(companyName);

  if (searchTerm.length < 2) {
    console.log(`  -> skipped, search term is shorter than 2 characters`);
    return [];
  }

  if (searchTerm !== companyName.trim()) {
    console.log(`  -> using first 50 characters allowed by the Texas form: "${searchTerm}"`);
  }

  await waitForSearchPage(page);
  const { apiRows, apiError } = await submitCompanySearch(page, searchTerm);

  if (apiError) {
    console.log(`  -> site returned: ${apiError}`);
    return [];
  }

  const tableRows = await scrapePaginatedTable(page, companyName, searchTerm);
  if (tableRows.length || !apiRows) {
    return tableRows;
  }

  return rowsFromApi(apiRows, companyName, searchTerm);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const singleCompany = process.env.COMPANY_NAME?.trim();
  const companies = singleCompany ? [singleCompany] : loadCompanies();
  const limit = Number(process.env.LIMIT_COMPANIES || 0);
  const selectedCompanies = Number.isFinite(limit) && limit > 0
    ? companies.slice(0, limit)
    : companies;

  const outputMode = initializeOutputCsv();
  const existingOutputRows = loadExistingOutputKeys();

  if (singleCompany) {
    console.log(`Loaded one company from COMPANY_NAME`);
  } else {
    console.log(`Loaded ${companies.length} companies from ${COMPANIES_CSV_PATH}`);
  }
  if (outputMode === 'created') {
    console.log(`Created output CSV: ${OUTPUT_CSV_PATH}`);
  } else if (outputMode === 'updated-header') {
    console.log(`Updated output CSV columns and preserved existing rows: ${OUTPUT_CSV_PATH}`);
  } else {
    console.log(`Appending new rows to existing CSV: ${OUTPUT_CSV_PATH}`);
  }
  if (existingOutputRows > 0) {
    console.log(`Loaded ${existingOutputRows} existing rows for duplicate checks`);
  }
  if (selectedCompanies.length !== companies.length) {
    console.log(`Limited run: ${selectedCompanies.length} companies`);
  }

  const chromium = loadChromium();
  const executablePath = getChromeExecutablePath();

  if (!executablePath) {
    throw new Error('Chrome or Edge executable not found. Set CHROME_PATH to a Chromium-based browser executable.');
  }

  console.log(`Using browser: ${executablePath}`);

  const browser = await chromium.launch({
    headless: HEADLESS,
    executablePath,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  const page = await browser.newPage();
  page.setDefaultTimeout(RESULT_TIMEOUT_MS);
  await page.setViewportSize({ width: 1400, height: 900 });

  try {
    for (let i = 0; i < selectedCompanies.length; i += 1) {
      const companyName = selectedCompanies[i];
      console.log(`[${i + 1}/${selectedCompanies.length}] Searching: ${companyName}`);

      try {
        const rows = await scrapeCompany(page, companyName);
        const { newRows, existingRowsNeedingDetails, duplicateRows } = splitRowsForOutput(rows);
        const detailedNewRows = await addDetailDataToRows(page, newRows.map((item) => item.row));
        const detailedExistingRows = await addDetailDataToRows(
          page,
          existingRowsNeedingDetails.map((item) => item.row)
        );

        detailedNewRows.forEach((row, index) => {
          outputRowsByKey.set(newRows[index].key, buildOutputRow(row));
        });
        detailedExistingRows.forEach((row, index) => {
          outputRowsByKey.set(existingRowsNeedingDetails[index].key, buildOutputRow(row));
        });

        const savedRows = appendRows(detailedNewRows);
        if (detailedExistingRows.length) {
          writeOutputRows();
        }

        const refreshedRows = detailedExistingRows.length;
        const skippedRows = duplicateRows - refreshedRows;
        console.log(
          `  -> saved ${savedRows} rows`
          + (refreshedRows ? `, updated ${refreshedRows} existing rows with details` : '')
          + (skippedRows ? `, skipped ${skippedRows} duplicate rows` : '')
        );
      } catch (error) {
        console.error(`  -> failed: ${error.message}`);
      }

      if (DELAY_MS > 0 && i < selectedCompanies.length - 1) {
        await sleep(DELAY_MS);
      }
    }
  } finally {
    await page.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  console.log(`Done. Results saved to ${OUTPUT_CSV_PATH}`);
}

main().catch((error) => {
  console.error(`Fatal error: ${error.message}`);
  process.exit(1);
});
