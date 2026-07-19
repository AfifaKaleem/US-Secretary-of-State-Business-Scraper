const fs = require('node:fs');
const path = require('node:path');

const SEARCH_URL = 'https://comptroller.texas.gov/taxes/franchise/account-status/search';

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
  'Public Information Report Name and Address',
];

const DETAIL_COLUMNS = OUTPUT_COLUMNS.slice(6);
const RESULT_TIMEOUT_MS = Number(process.env.RESULT_TIMEOUT_MS || 45000);
const NAVIGATION_TIMEOUT_MS = Number(process.env.NAVIGATION_TIMEOUT_MS || 90000);
const HEADLESS = String(process.env.HEADLESS || 'false').toLowerCase() === 'true';

function getArgValue(flag, defaultValue) {
  const idx = process.argv.findIndex((arg) => arg === flag);
  if (idx === -1) return defaultValue;
  return process.argv[idx + 1] ?? defaultValue;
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
      if (text[i + 1] !== '\n') finishRow();
    } else {
      field += char;
    }
  }

  if (field.length || row.length) finishRow();
  return rows.filter((csvRow) => csvRow.some((value) => String(value || '').trim()));
}

function readCsvObjects(filePath) {
  const rows = parseCsv(fs.readFileSync(filePath, 'utf8'));
  if (rows.length < 1) return [];

  const headers = rows[0].map((header) => header.replace(/^\uFEFF/, '').trim());
  return rows.slice(1).map((row) => {
    const obj = {};
    headers.forEach((header, index) => {
      obj[header] = row[index] || '';
    });
    return obj;
  });
}

function inlineValue(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n|\r|\n/g, ' | ')
    .replace(/\s+/g, ' ')
    .replace(/\s*\|\s*/g, ' | ')
    .replace(/^\|\s*/, '')
    .replace(/\s*\|$/, '')
    .trim();
}

function csvEscape(value) {
  return `"${inlineValue(value).replace(/"/g, '""')}"`;
}

function normalizeKeyValue(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function makeRowKey(row) {
  const detailUrl = normalizeKeyValue(row['Detail URL']);
  if (detailUrl) return `detail:${detailUrl}`;

  const taxpayerNumber = normalizeKeyValue(row['Texas Taxpayer Number'] || row['Taxpayer Number']);
  if (taxpayerNumber) return `taxpayer:${taxpayerNumber}`;

  return [
    'fallback',
    normalizeKeyValue(row.Name),
    normalizeKeyValue(row.Zip),
  ].join(':');
}

function extractTaxpayerNumber(row) {
  const detailUrl = String(row['Detail URL'] || '').trim();
  const match = detailUrl.match(/\/search\/([^/?#]+)/i);
  return decodeURIComponent(match?.[1] || row['Taxpayer Number'] || row['Texas Taxpayer Number'] || '').trim();
}

function readExistingRows(outPath) {
  const rowsByKey = new Map();
  const order = [];
  if (!fs.existsSync(outPath)) return { rowsByKey, order };

  readCsvObjects(outPath).forEach((row, index) => {
    for (const column of OUTPUT_COLUMNS) {
      if (!(column in row)) row[column] = '';
    }

    const key = makeRowKey(row) || `__existing_row_${index + 1}`;
    if (!rowsByKey.has(key)) order.push(key);
    rowsByKey.set(key, row);
  });

  return { rowsByKey, order };
}

function writeRows(outPath, rows) {
  const lines = [
    OUTPUT_COLUMNS.join(','),
    ...rows.map((row) => OUTPUT_COLUMNS.map((column) => csvEscape(row[column])).join(',')),
  ];
  fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
}

function hasDetailData(row) {
  return DETAIL_COLUMNS.some((column) => String(row[column] || '').trim());
}

function detailUrlForRow(row) {
  const detailUrl = String(row['Detail URL'] || '').trim();
  if (detailUrl) return detailUrl;

  const taxpayerNumber = extractTaxpayerNumber(row);
  return taxpayerNumber ? `${SEARCH_URL}/${encodeURIComponent(taxpayerNumber)}` : '';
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
    '/usr/bin/chromium-browser',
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

async function scrapeDetailPage(page, detailUrl) {
  await page.goto(detailUrl, {
    waitUntil: 'domcontentloaded',
    timeout: NAVIGATION_TIMEOUT_MS,
  });

  await Promise.race([
    page.waitForSelector('#content .results-blocks', { timeout: RESULT_TIMEOUT_MS }),
    page.waitForSelector('#table table tbody tr', { timeout: RESULT_TIMEOUT_MS }),
    page.waitForFunction(() => {
      const content = document.querySelector('#content');
      return content && content.textContent.trim().length > 0;
    }, { timeout: RESULT_TIMEOUT_MS }),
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
      'Texas Taxpayer Number': detailsByLabel['Texas Taxpayer Number'] || '',
      'Mailing Address': detailsByLabel['Mailing Address'] || '',
      'Right to Transact Business in Texas': detailsByLabel['Right to Transact Business in Texas'] || '',
      'State of Formation': detailsByLabel['State of Formation'] || '',
      'SOS Registration Status': detailsByLabel['SOS Registration Status'] || '',
      'Effective SOS Registration Date': detailsByLabel['Effective SOS Registration Date'] || '',
      'Texas SOS File Number': detailsByLabel['Texas SOS File Number'] || '',
      'Registered Agent Name': detailsByLabel['Registered Agent Name'] || '',
      'Registered Office Street Address': detailsByLabel['Registered Office Street Address'] || '',
      'Public Information Report Year': publicInformationReportYear,
      'Public Information Report Title': pirRows.map((row) => row.title).filter(Boolean).join('; '),
      'Public Information Report Name and Address': pirRows.map((row) => row.nameAndAddress).filter(Boolean).join('; '),
    };
  });
}

function buildOutputRow(inputRow, detailData = {}) {
  const row = {};
  for (const column of OUTPUT_COLUMNS) {
    row[column] = detailData[column] ?? inputRow[column] ?? '';
  }

  return row;
}

async function main() {
  const inputPath = path.resolve(getArgValue('--input', path.join(__dirname, 'texas.csv')));
  const outPath = path.resolve(getArgValue('--out', inputPath));
  const offset = Number(getArgValue('--offset', 0));
  const limitArg = getArgValue('--limit', undefined);
  const limit = limitArg === undefined ? Infinity : Number(limitArg);
  const delayMs = Number(getArgValue('--delayMs', 100));
  const flushEvery = Number(getArgValue('--flushEvery', 25));
  const concurrency = Math.max(1, Number(getArgValue('--concurrency', 2)));
  const force = process.argv.includes('--force');

  const inputRows = readCsvObjects(inputPath)
    .slice(offset, Number.isFinite(limit) ? offset + limit : undefined);
  const existingOutput = readExistingRows(outPath);
  const outputRowsByKey = existingOutput.rowsByKey;
  const outputOrder = [...existingOutput.order];
  const outputOrderSeen = new Set(outputOrder);
  const tasks = [];

  let skipped = 0;
  for (const inputRow of inputRows) {
    const key = makeRowKey(inputRow);
    if (!outputOrderSeen.has(key)) {
      outputOrder.push(key);
      outputOrderSeen.add(key);
    }

    const existing = outputRowsByKey.get(key);
    const rowForTask = { ...existing, ...inputRow };
    if (!force && existing && hasDetailData(existing)) {
      skipped += 1;
      continue;
    }

    tasks.push({ inputRow: rowForTask, key });
  }

  console.log('=== Texas detail-page scrape ===');
  console.log(`Input: ${inputPath}`);
  console.log(`Output: ${outPath}`);
  console.log(`Rows selected: ${inputRows.length}`);
  console.log(`Pending detail pages this run: ${tasks.length} | Already detailed: ${skipped}`);
  console.log(`Concurrency: ${concurrency} | DelayMs: ${delayMs}`);

  const chromium = loadChromium();
  const executablePath = getChromeExecutablePath();
  if (!executablePath) {
    throw new Error('Chrome or Edge executable not found. Set CHROME_PATH to a Chromium-based browser executable.');
  }

  console.log(`Using browser: ${executablePath}`);

  const browser = await chromium.launch({
    headless: HEADLESS,
    executablePath,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  let nextTaskIndex = 0;
  let processed = 0;
  let ok = 0;
  let failed = 0;

  const flush = () => {
    const orderedRows = outputOrder
      .map((key) => outputRowsByKey.get(key))
      .filter(Boolean);
    writeRows(outPath, orderedRows);
    console.log(`  flushed ${orderedRows.length} rows`);
  };

  try {
    const workers = Array.from({ length: Math.min(concurrency, tasks.length || 1) }, async (_, workerIndex) => {
      const page = await browser.newPage();
      page.setDefaultTimeout(RESULT_TIMEOUT_MS);
      await page.setViewportSize({ width: 1400, height: 900 });

      try {
        while (nextTaskIndex < tasks.length) {
          const taskIndex = nextTaskIndex;
          nextTaskIndex += 1;

          const { inputRow, key } = tasks[taskIndex];
          const detailUrl = detailUrlForRow(inputRow);
          const displayName = inputRow.Name || inputRow['Taxpayer Number'] || detailUrl;
          console.log(`[${taskIndex + 1}/${tasks.length}] worker ${workerIndex + 1}: ${displayName}`);

          try {
            if (!detailUrl) {
              throw new Error('Missing Detail URL or taxpayer number');
            }

            const detailData = await scrapeDetailPage(page, detailUrl);
            outputRowsByKey.set(key, buildOutputRow(inputRow, detailData));
            ok += 1;
          } catch (error) {
            console.warn(`  detail error: ${displayName}: ${error.message}`);
            outputRowsByKey.set(key, buildOutputRow(inputRow));
            failed += 1;
          }

          processed += 1;
          if (flushEvery > 0 && processed % flushEvery === 0) flush();

          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      } finally {
        await page.close().catch(() => {});
      }
    });

    await Promise.all(workers);
    flush();
  } finally {
    await browser.close().catch(() => {});
  }

  console.log('\n=== Done ===');
  console.log(`OK: ${ok} | Failed: ${failed} | Skipped: ${skipped} | Touched this run: ${processed}`);
  console.log(`Rows in output: ${outputRowsByKey.size}`);
}

main().catch((error) => {
  console.error('Scrape failed:', error);
  process.exitCode = 1;
});
