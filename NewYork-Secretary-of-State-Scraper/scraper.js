const { chromium } = require('playwright');
const fs = require('fs-extra');
const path = require('path');
const readline = require('readline');
const Logger = require('./logger');
const { loadCompanies } = require('./dataLoader');
const config = require('./config');

const logger = new Logger();

class NYSecretaryOfStateScraper {
  constructor() {
    this.browser = null;
    this.context = null;
    this.page = null;
    this.results = [];
    this.failedCompanies = [];
    this.csvStream = null;
    this.csvHeaders = [
      'Search Term',
      'Name',
      'DOS ID #',
      'Assumed Name ID #',
      'Status',
      'Entity Type',
      'Date of First Filing',
      'County'
    ];
    this.csvPath = path.join(config.outputDir, 'newyork.csv');
    this.scrapedCompaniesPath = path.join(config.outputDir, 'scraped_companies.txt');
    this.scrapedCompanies = new Set();
    this.csvHeaderWritten = false;
  }

  async initialize() {
    logger.info('Initializing browser...');
    this.browser = await chromium.launch({
      headless: config.headless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
        '--no-sandbox'
      ]
    });

    // Playwright sets user agent/viewport at the *context* level (Puppeteer has page.setUserAgent).
    this.context = await this.browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });

    this.page = await this.context.newPage();
  }

  async initializeCsvWriter() {
    await fs.ensureDir(config.outputDir);

    // Append so runs can resume.
    const existed = await fs.pathExists(this.csvPath);
    const size = existed ? (await fs.stat(this.csvPath)).size : 0;
    this.csvHeaderWritten = size > 0;

    this.csvStream = fs.createWriteStream(this.csvPath, { flags: 'a' });
    await new Promise((resolve, reject) => {
      this.csvStream.once('open', resolve);
      this.csvStream.once('error', reject);
    });

    if (!this.csvHeaderWritten) {
      const headerLine = this.csvHeaders.map(h => this.escapeCsvField(h)).join(',') + '\n';
      await new Promise((resolve, reject) => {
        this.csvStream.write(headerLine, (err) => (err ? reject(err) : resolve()));
      });
      this.csvHeaderWritten = true;
    }
  }

  async loadScrapedCompanies() {
    this.scrapedCompanies = new Set();

    // Primary source of truth: whatever is already in newyork.csv
    await this.loadScrapedCompaniesFromCsv();

    // Back-compat: also load any legacy tracker file (union).
    const exists = await fs.pathExists(this.scrapedCompaniesPath);
    if (!exists) return;
    const raw = await fs.readFile(this.scrapedCompaniesPath, 'utf8');
    raw
      .split(/\r?\n/g)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(name => this.scrapedCompanies.add(name));
  }

  async loadScrapedCompaniesFromCsv() {
    const exists = await fs.pathExists(this.csvPath);
    if (!exists) return;

    const stat = await fs.stat(this.csvPath);
    if (!stat.isFile() || stat.size === 0) return;

    const input = fs.createReadStream(this.csvPath, { encoding: 'utf8' });
    const rl = readline.createInterface({ input, crlfDelay: Infinity });

    let headers = null;
    let searchTermIdx = -1;

    for await (const line of rl) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Header line
      if (!headers) {
        headers = this.parseCsvLine(trimmed);
        searchTermIdx = headers.findIndex(h => h === 'Search Term');
        // If CSV doesn't have Search Term, we can't reliably skip by company input.
        if (searchTermIdx === -1) {
          rl.close();
          return;
        }
        continue;
      }

      const cols = this.parseCsvLine(trimmed);
      const term = (cols[searchTermIdx] || '').trim();
      if (term) this.scrapedCompanies.add(term);
    }
  }

  parseCsvLine(line) {
    // Minimal CSV parser that handles quoted fields with commas and doubled quotes.
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          const next = line[i + 1];
          if (next === '"') {
            cur += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') {
          out.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
    }
    out.push(cur);
    return out;
  }

  async markCompanyScraped(companyName) {
    if (!companyName) return;
    if (this.scrapedCompanies.has(companyName)) return;
    this.scrapedCompanies.add(companyName);
    await fs.appendFile(this.scrapedCompaniesPath, `${companyName}\n`, 'utf8');
  }

  async appendRowsToCsv(rows) {
    if (!rows || rows.length === 0) return;
    if (!this.csvStream) throw new Error('CSV writer not initialized');

    for (const row of rows) {
      const values = this.csvHeaders.map(header => {
        const value = row?.[header] ?? '';
        return this.escapeCsvField(String(value));
      });
      const line = values.join(',') + '\n';
      await new Promise((resolve, reject) => {
        this.csvStream.write(line, (err) => (err ? reject(err) : resolve()));
      });
    }
  }

  async navigateToSearchPage() {
    logger.info('Navigating to NY Secretary of State website...');
    try {
      await this.page.goto(config.targetUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      });
      
      // Wait for the search form to load
      await this.page.waitForSelector('[id="entityname"]', { timeout: 60000, state: 'attached' });
      
      // Wait for the page to be fully interactive
      await this.page.waitForLoadState('networkidle', { timeout: 60000 });
      await this.page.waitForTimeout(2000); // Give the page extra time to fully render
      
      logger.info('Search page loaded completely and is ready for interaction');
      return true;
    } catch (error) {
      logger.error('Failed to navigate to page: ' + error.message);
      return false;
    }
  }

  async fillEntityName(companyName) {
    try {
      const inputSelector = '[id="entityname"]';
      
      // Click on the input field to focus it
      await this.page.click(inputSelector);
      await this.page.waitForTimeout(500);
      
      // Clear any existing value
      await this.page.evaluate(() => {
        document.getElementById('entityname').value = '';
      });
      
      // Fill the entity name field
      await this.page.fill(inputSelector, companyName);
      
      // Wait for input to stabilize
      await this.page.waitForTimeout(1000);
      
      logger.info(`Filled entity name: ${companyName}`);
      return true;
    } catch (error) {
      logger.error(`Failed to fill entity name for ${companyName}: ${error.message}`);
      return false;
    }
  }

  async checkAllEntityTypes() {
    try {
      const entityTypes = [
        'Corporation',
        'LimitedLiabilityCompany',
        'LimitedPartnership',
        'LimitedLiabilityPartnership'
      ];

      for (const entityType of entityTypes) {
        const checkbox = await this.page.$(`input[id="${entityType}"]`);
        
        if (checkbox) {
          const isChecked = await this.page.evaluate(
            (id) => document.getElementById(id).checked,
            entityType
          );
          
          if (!isChecked) {
            await checkbox.click();
            logger.info(`Checked: ${entityType}`);
            await this.page.waitForTimeout(300);
          }
        } else {
          logger.warn(`Checkbox not found for: ${entityType}`);
        }
      }
      
      return true;
    } catch (error) {
      logger.error('Failed to check entity types: ' + error.message);
      return false;
    }
  }

  async clickSearchButton() {
    try {
      logger.info('Clicking Search the Database button...');
      
      // Find and click the search button
      const searchButton = await this.page.$('button[type="button"].btn.btn-primary');
      
      if (!searchButton) {
        logger.error('Search button not found');
        return false;
      }
      
      await searchButton.click();
      
      // Wait for results page to load completely
      await this.page.waitForLoadState('networkidle');
      await this.page.waitForTimeout(2000); // Give page extra time to render
      logger.info('Search button clicked and results page loaded');
      
      return true;
    } catch (error) {
      logger.error('Failed to click search button: ' + error.message);
      return false;
    }
  }

  async canGoToNextPage() {
    const nextBtn = await this.page.$('button[aria-label="Next page"]');
    if (!nextBtn) return false;
    return await this.page.evaluate((el) => {
      const disabledAttr = el.getAttribute('disabled');
      const ariaDisabled = el.getAttribute('aria-disabled');
      const cls = (el.getAttribute('class') || '');
      if (disabledAttr !== null) return false;
      if (ariaDisabled === 'true') return false;
      if (cls.includes('v-btn--disabled')) return false;
      return true;
    }, nextBtn);
  }

  async clickNextPage() {
    const nextBtn = await this.page.$('button[aria-label="Next page"]');
    if (!nextBtn) return false;
    await nextBtn.click();
    // Results table updates asynchronously; give it time.
    await this.page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
    await this.page.waitForTimeout(1200);
    return true;
  }

  async extractTableData(companyName) {
    try {
      logger.info('Extracting table data from results page...');
      
      // Extract table data
      const tableData = await this.page.evaluate(() => {
        const rows = document.querySelectorAll('table tbody tr');
        const data = [];
        
        rows.forEach(row => {
          const cells = row.querySelectorAll('td');
          if (cells.length >= 7) {
            data.push({
              Name: cells[0]?.textContent?.trim() || '',
              'DOS ID #': cells[1]?.textContent?.trim() || '',
              'Assumed Name ID #': cells[2]?.textContent?.trim() || '',
              Status: cells[3]?.textContent?.trim() || '',
              'Entity Type': cells[4]?.textContent?.trim() || '',
              'Date of First Filing': cells[5]?.textContent?.trim() || '',
              County: cells[6]?.textContent?.trim() || ''
            });
          }
        });
        
        return data;
      });
      
      if (tableData.length > 0) {
        logger.info(`Extracted ${tableData.length} records from table`);
        const rowsForCsv = tableData.map(r => ({ 'Search Term': companyName, ...r }));
        await this.appendRowsToCsv(rowsForCsv);
        
        const result = {
          companyName,
          timestamp: new Date().toISOString(),
          hasResults: true,
          resultCount: tableData.length,
          pageUrl: this.page.url(),
          success: true,
          tableData: tableData
        };
        
        this.results.push(result);
        return tableData;
      } else {
        logger.warn(`No table data found for ${companyName}`);
        
        const result = {
          companyName,
          timestamp: new Date().toISOString(),
          hasResults: false,
          resultCount: 0,
          pageUrl: this.page.url(),
          success: true,
          tableData: []
        };
        
        this.results.push(result);
        return [];
      }
    } catch (error) {
      logger.error(`Failed to extract table data for ${companyName}: ${error.message}`);
      return [];
    }
  }

  async captureResults(companyName) {
    try {
      // Wait a bit for results to appear
      await this.page.waitForTimeout(1000);

      // Ensure results table is present before pagination scraping
      await this.page.waitForSelector('table tbody tr', { timeout: 60000, state: 'attached' });

      // Scrape current + subsequent pages via "Next page" button
      let pageIndex = 1;

      while (true) {
        logger.info(`Scraping results page ${pageIndex}...`);
        await this.extractTableData(companyName);

        const canNext = await this.canGoToNextPage();
        if (!canNext) break;

        logger.info('Going to next results page...');
        await this.clickNextPage();
        pageIndex += 1;
      }

      return true;
    } catch (error) {
      logger.error(`Failed to capture results for ${companyName}: ${error.message}`);
      return false;
    }
  }

  async processCompany(companyName, delay = 1000) {
    logger.info(`\n--- Processing: ${companyName} ---`);
    
    try {
      if (this.scrapedCompanies.has(companyName)) {
        logger.info(`Skipping already-scraped company: ${companyName}`);
        return true;
      }

      // Navigate back to search page
      const navigated = await this.navigateToSearchPage();
      if (!navigated) {
        this.failedCompanies.push({ companyName, reason: 'Failed to navigate' });
        return false;
      }
      
      // Fill entity name
      const filled = await this.fillEntityName(companyName);
      if (!filled) {
        this.failedCompanies.push({ companyName, reason: 'Failed to fill entity name' });
        return false;
      }
      
      await this.page.waitForTimeout(500);
      
      // Check all entity types
      const checked = await this.checkAllEntityTypes();
      if (!checked) {
        logger.warn(`Warning: Could not check all entity types for ${companyName}`);
      }
      
      await this.page.waitForTimeout(500);
      
      // Click search button
      const clicked = await this.clickSearchButton();
      if (!clicked) {
        this.failedCompanies.push({ companyName, reason: 'Failed to click search button' });
        return false;
      }
      
      // Capture results
      const captured = await this.captureResults(companyName);
      if (captured) {
        await this.markCompanyScraped(companyName);
      }
      
      // Wait before next request
      await this.page.waitForTimeout(delay);
      
      return true;
    } catch (error) {
      logger.error(`Error processing ${companyName}: ${error.message}`);
      this.failedCompanies.push({ companyName, reason: error.message });
      return false;
    }
  }

  async scrapeCompanies(companies, startIndex = 0, limit = null) {
    const companiesToProcess = limit 
      ? companies.slice(startIndex, startIndex + limit)
      : companies.slice(startIndex);
    
    logger.info(`Starting to scrape ${companiesToProcess.length} companies...`);
    
    for (let i = 0; i < companiesToProcess.length; i++) {
      const company = companiesToProcess[i];
      
      logger.info(`[${i + 1}/${companiesToProcess.length}] Processing: ${company}`);
      
      await this.processCompany(company, config.delayBetweenRequests);
    }
  }

  async saveResults() {
    try {
      await fs.ensureDir(config.outputDir);
      
      // Save results JSON
      const resultsPath = path.join(config.outputDir, 'results.json');
      await fs.writeJSON(resultsPath, this.results, { spaces: 2 });
      logger.info(`Results saved to ${resultsPath}`);
      const totalRecordsScraped = this.results.reduce((acc, r) => {
        if (r.tableData && r.tableData.length > 0) return acc + r.tableData.length;
        return acc;
      }, 0);
      
      // Save failed companies
      if (this.failedCompanies.length > 0) {
        const failedPath = path.join(config.outputDir, 'failed.json');
        await fs.writeJSON(failedPath, this.failedCompanies, { spaces: 2 });
        logger.info(`Failed companies saved to ${failedPath}`);
      }
      
      // Save summary
      const totalAttempts = this.results.length + this.failedCompanies.length;
      const successRate = totalAttempts === 0
        ? '0.00%'
        : `${((this.results.length / totalAttempts) * 100).toFixed(2)}%`;

      const summary = {
        totalProcessed: this.results.length,
        totalFailed: this.failedCompanies.length,
        totalRecordsScraped,
        successRate,
        timestamp: new Date().toISOString(),
        results: this.results,
        failed: this.failedCompanies
      };
      
      const summaryPath = path.join(config.outputDir, 'summary.json');
      await fs.writeJSON(summaryPath, summary, { spaces: 2 });
      logger.info(`Summary saved to ${summaryPath}`);
      
      return true;
    } catch (error) {
      logger.error('Failed to save results: ' + error.message);
      return false;
    }
  }

  async saveAsCSV(filePath, data) {
    try {
      if (!data || data.length === 0) {
        logger.warn('No data to save as CSV');
        return false;
      }

      // Get column headers from first data object
      const headers = Object.keys(data[0]);
      
      // Create CSV content
      let csvContent = headers.map(header => this.escapeCsvField(header)).join(',') + '\n';
      
      data.forEach(row => {
        const values = headers.map(header => {
          const value = row[header] || '';
          return this.escapeCsvField(value.toString());
        });
        csvContent += values.join(',') + '\n';
      });
      
      // Write to file
      await fs.writeFile(filePath, csvContent, 'utf8');
      logger.info(`CSV file saved: ${filePath} (${data.length} records)`);
      
      return true;
    } catch (error) {
      logger.error(`Failed to save CSV: ${error.message}`);
      return false;
    }
  }

  escapeCsvField(field) {
    // Escape double quotes by doubling them
    if (field.includes(',') || field.includes('"') || field.includes('\n')) {
      return `"${field.replace(/"/g, '""')}"`;
    }
    return field;
  }

  async close() {
    try {
      if (this.csvStream) {
        await new Promise((resolve) => this.csvStream.end(resolve));
        this.csvStream = null;
        this.csvHeaders = null;
      }
      if (this.context) {
        await this.context.close();
        this.context = null;
      }
    } finally {
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
        logger.info('Browser closed');
      }
    }
  }

  printSummary() {
    // Calculate total records scraped
    let totalRecords = 0;
    this.results.forEach(result => {
      if (result.tableData && result.tableData.length > 0) {
        totalRecords += result.tableData.length;
      }
    });

    console.log('\n');
    console.log('='.repeat(60));
    console.log('SCRAPING SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Companies Processed: ${this.results.length}`);
    console.log(`Total Companies Failed: ${this.failedCompanies.length}`);
    console.log(`Total Records Scraped: ${totalRecords}`);
    const totalAttempts = this.results.length + this.failedCompanies.length;
    const successRate = totalAttempts === 0 ? '0.00%' : `${((this.results.length / totalAttempts) * 100).toFixed(2)}%`;
    console.log(`Success Rate: ${successRate}`);
    console.log('='.repeat(60));
    
    if (this.failedCompanies.length > 0) {
      console.log('\nFailed Companies:');
      this.failedCompanies.forEach(f => {
        console.log(`  - ${f.companyName}: ${f.reason}`);
      });
    }
    console.log('\n');
  }
}

async function main() {
  const scraper = new NYSecretaryOfStateScraper();
  
  try {
    // Parse command line arguments
    const args = process.argv.slice(2);
    let startIndex = 0;
    let limit = null;
    let companiesSource = config.companiesDir || config.companiesFile;
    
    // Allow a simple positional `limit` as first arg, e.g. `node scraper.js 1`
    if (args.length > 0 && !args[0].startsWith('--')) {
      const maybeLimit = parseInt(args[0], 10);
      if (!Number.isNaN(maybeLimit)) limit = maybeLimit;
    }

    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--start') startIndex = parseInt(args[i + 1], 10);
      if (args[i] === '--limit') limit = parseInt(args[i + 1], 10);
      if (args[i] === '--file') companiesSource = args[i + 1];
    }
    
    // Initialize
    await scraper.initialize();
    await scraper.initializeCsvWriter();
    await scraper.loadScrapedCompanies();
    
    // Load companies
    logger.info(`Loading companies from ${companiesSource}...`);
    const companies = await loadCompanies(companiesSource);
    
    if (!companies || companies.length === 0) {
      logger.error('No companies loaded');
      await scraper.close();
      process.exit(1);
    }
    
    logger.info(`Loaded ${companies.length} companies`);
    
    // Filter to unique companies
    const uniqueCompanies = [...new Set(companies)];
    logger.info(`After deduplication: ${uniqueCompanies.length} unique companies`);
    
    // Scrape
    const companiesToScrape = uniqueCompanies.filter(c => !scraper.scrapedCompanies.has(c));
    logger.info(`After removing already-scraped: ${companiesToScrape.length} companies remaining`);
    await scraper.scrapeCompanies(companiesToScrape, startIndex, limit);
    
    // Save results
    await scraper.saveResults();
    
    // Print summary
    scraper.printSummary();
    
  } catch (error) {
    logger.error('Fatal error: ' + error.message);
    scraper.printSummary();
  } finally {
    await scraper.close();
  }
}

main().catch(console.error);

module.exports = NYSecretaryOfStateScraper;
