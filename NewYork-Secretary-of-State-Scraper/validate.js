/**
 * Validation & Testing Script
 * Run this before starting large-scale scraping
 * Tests all components and validates setup
 */

const path = require('path');
const fs = require('fs-extra');
const { chromium } = require('playwright');
const { loadCompanies } = require('./dataLoader');
const config = require('./config');

class Validator {
  constructor() {
    this.results = {
      passed: [],
      failed: [],
      warnings: []
    };
  }

  async test(name, fn) {
    try {
      console.log(`\n📋 Testing: ${name}...`);
      await fn();
      this.results.passed.push(name);
      console.log(`✅ PASSED: ${name}`);
      return true;
    } catch (error) {
      this.results.failed.push({ name, error: error.message });
      console.log(`❌ FAILED: ${name} - ${error.message}`);
      return false;
    }
  }

  warn(name, message) {
    this.results.warnings.push({ name, message });
    console.log(`⚠️  WARNING: ${name} - ${message}`);
  }

  async testDependencies() {
    await this.test('Playwright installed', async () => {
      if (!chromium) throw new Error('Playwright not found');
    });

    await this.test('csv-parser available', async () => {
      const csv = require('csv-parser');
      if (!csv) throw new Error('csv-parser not found');
    });
  }

  async testFileStructure() {
    await this.test('Config file exists', async () => {
      if (!fs.existsSync('./config.js')) throw new Error('config.js not found');
    });

    await this.test('Data loader exists', async () => {
      if (!fs.existsSync('./dataLoader.js')) throw new Error('dataLoader.js not found');
    });

    await this.test('Logger exists', async () => {
      if (!fs.existsSync('./logger.js')) throw new Error('logger.js not found');
    });

    await this.test('Scraper exists', async () => {
      if (!fs.existsSync('./scraper.js')) throw new Error('scraper.js not found');
    });
  }

  async testConfiguration() {
    await this.test('Config is valid object', async () => {
      const cfg = require('./config');
      if (typeof cfg !== 'object') throw new Error('Config is not an object');
    });

    await this.test('Target URL is set', async () => {
      if (!config.targetUrl) throw new Error('Target URL not configured');
      if (!config.targetUrl.startsWith('http')) throw new Error('Invalid URL format');
    });

    await this.test('Output directory is writable', async () => {
      try {
        await fs.ensureDir(config.outputDir);
        await fs.writeFile(path.join(config.outputDir, '.test'), 'test');
        await fs.remove(path.join(config.outputDir, '.test'));
      } catch (error) {
        throw new Error('Cannot write to output directory: ' + error.message);
      }
    });

    await this.test('Logs directory is writable', async () => {
      try {
        await fs.ensureDir(config.logsDir);
        await fs.writeFile(path.join(config.logsDir, '.test'), 'test');
        await fs.remove(path.join(config.logsDir, '.test'));
      } catch (error) {
        throw new Error('Cannot write to logs directory: ' + error.message);
      }
    });
  }

  async testDataFile() {
    await this.test('Company data file exists', async () => {
      if (!fs.existsSync(config.companiesFile)) {
        throw new Error(`File not found: ${config.companiesFile}`);
      }
    });

    await this.test('Company data file is readable', async () => {
      try {
        const stat = await fs.stat(config.companiesFile);
        if (stat.size === 0) throw new Error('File is empty');
      } catch (error) {
        throw new Error(`Cannot read file: ${error.message}`);
      }
    });

    await this.test('Can load companies from file', async () => {
      try {
        const companies = await loadCompanies(config.companiesFile);
        if (!Array.isArray(companies)) throw new Error('Companies not array');
        if (companies.length === 0) throw new Error('No companies loaded');
        console.log(`   └─ Loaded ${companies.length} companies`);
      } catch (error) {
        throw new Error(`Cannot load companies: ${error.message}`);
      }
    });
  }

  async testBrowser() {
    let browser;
    try {
      await this.test('Browser can launch', async () => {
        browser = await chromium.launch({ headless: true });
        if (!browser) throw new Error('Browser launch failed');
      });

      await this.test('Can create new page', async () => {
        if (!browser) throw new Error('Browser not initialized');
        const page = await browser.newPage();
        if (!page) throw new Error('Page creation failed');
        await page.close();
      });

      await this.test('Can set user agent', async () => {
        if (!browser) throw new Error('Browser not initialized');
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 test');
        await page.close();
      });

      await this.test('Can set viewport', async () => {
        if (!browser) throw new Error('Browser not initialized');
        const page = await browser.newPage();
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.close();
      });

    } finally {
      if (browser) await browser.close();
    }
  }

  async testNetwork() {
    let browser, page;
    try {
      await this.test('Can navigate to target website', async () => {
        browser = await chromium.launch({ headless: true });
        page = await browser.newPage();
        
        const response = await page.goto(config.targetUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 30000
        });
        
        if (!response) throw new Error('Navigation timeout');
        if (response.status() >= 400) throw new Error(`HTTP ${response.status()}`);
      });

      await this.test('Can find entity name input', async () => {
        if (!page) throw new Error('Page not loaded');
        const element = await page.$('[id="entityname"]');
        if (!element) throw new Error('Input field not found');
      });

      await this.test('Can find all checkboxes', async () => {
        if (!page) throw new Error('Page not loaded');
        
        const checkboxes = [
          'Corporation',
          'LimitedLiabilityCompany',
          'LimitedPartnership',
          'LimitedLiabilityPartnership'
        ];
        
        for (const checkbox of checkboxes) {
          const element = await page.$(`input[id="${checkbox}"]`);
          if (!element) throw new Error(`Checkbox not found: ${checkbox}`);
        }
      });

      await this.test('Can find search button', async () => {
        if (!page) throw new Error('Page not loaded');
        const button = await page.$('button[type="button"].btn.btn-primary');
        if (!button) throw new Error('Search button not found');
      });

    } catch (error) {
      this.warn('Network test', error.message);
    } finally {
      if (page) await page.close();
      if (browser) await browser.close();
    }
  }

  async testSelectors() {
    let browser, page;
    try {
      browser = await chromium.launch({ headless: true });
      page = await browser.newPage();
      
      await page.goto(config.targetUrl, { waitUntil: 'domcontentloaded' });

      const selectorsToTest = [
        { name: 'Entity Name Input', selector: '[id="entityname"]' },
        { name: 'Corporation Checkbox', selector: '[id="Corporation"]' },
        { name: 'LLC Checkbox', selector: '[id="LimitedLiabilityCompany"]' },
        { name: 'LP Checkbox', selector: '[id="LimitedPartnership"]' },
        { name: 'LLP Checkbox', selector: '[id="LimitedLiabilityPartnership"]' },
        { name: 'Search Button', selector: 'button.btn.btn-primary' }
      ];

      for (const { name, selector } of selectorsToTest) {
        await this.test(`Selector exists: ${name}`, async () => {
          const element = await page.$(selector);
          if (!element) throw new Error(`Not found: ${selector}`);
        });
      }

    } catch (error) {
      this.warn('Selector test', error.message);
    } finally {
      if (page) await page.close();
      if (browser) await browser.close();
    }
  }

  printResults() {
    console.log('\n\n');
    console.log('═'.repeat(60));
    console.log('VALIDATION RESULTS');
    console.log('═'.repeat(60));

    console.log(`\n✅ PASSED: ${this.results.passed.length}`);
    this.results.passed.forEach(test => {
      console.log(`   └─ ${test}`);
    });

    if (this.results.failed.length > 0) {
      console.log(`\n❌ FAILED: ${this.results.failed.length}`);
      this.results.failed.forEach(test => {
        console.log(`   └─ ${test.name}`);
        console.log(`      └─ Error: ${test.error}`);
      });
    }

    if (this.results.warnings.length > 0) {
      console.log(`\n⚠️  WARNINGS: ${this.results.warnings.length}`);
      this.results.warnings.forEach(warning => {
        console.log(`   └─ ${warning.name}`);
        console.log(`      └─ ${warning.message}`);
      });
    }

    console.log('\n' + '═'.repeat(60));
    
    const total = this.results.passed.length;
    const failed = this.results.failed.length;
    const percentage = total / (total + failed) * 100;
    
    console.log(`\nOverall: ${percentage.toFixed(2)}% passed`);
    console.log('═'.repeat(60) + '\n');

    return this.results.failed.length === 0;
  }

  async runAll() {
    console.log('═'.repeat(60));
    console.log('RUNNING VALIDATION TESTS');
    console.log('═'.repeat(60));

    console.log('\n--- Dependencies ---');
    await this.testDependencies();

    console.log('\n--- File Structure ---');
    await this.testFileStructure();

    console.log('\n--- Configuration ---');
    await this.testConfiguration();

    console.log('\n--- Data File ---');
    await this.testDataFile();

    console.log('\n--- Browser ---');
    await this.testBrowser();

    console.log('\n--- Network & Selectors ---');
    await this.testNetwork();
    await this.testSelectors();

    return this.printResults();
  }
}

async function main() {
  const validator = new Validator();
  const success = await validator.runAll();
  
  if (success) {
    console.log('\n🎉 All validations passed! Ready to scrape.\n');
    console.log('Next steps:');
    console.log('1. Review QUICK_START.md');
    console.log('2. Run: npm start --limit 5 (test with 5 companies)');
    console.log('3. Check output/results.json');
    console.log('4. Run full scrape: npm start\n');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some validations failed. Fix issues before scraping.\n');
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Validation error:', error);
  process.exit(1);
});

module.exports = Validator;
