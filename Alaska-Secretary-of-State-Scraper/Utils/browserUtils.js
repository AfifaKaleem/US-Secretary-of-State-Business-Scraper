import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
import { existsSync } from 'node:fs';
import { logger } from './logger.js';

/**
 * Base Browser class for web automation
 */
class Browser {
  constructor() {
    this.driver = null;
  }

  /**
   * Get page source from URL
   * @param {string} url - URL to fetch
   * @returns {Promise<string>} Page source HTML
   */
  async getSource(url) {
    try {
      if (!this.driver) {
        throw new Error('Browser driver is not initialized');
      }
      logger.info(`Sending request to (${url})`);
      await this.getUrl(url);
      
      // Random delay between 15-35 seconds
      const delay = Math.random() * (35000 - 15000) + 15000;
      await new Promise(resolve => setTimeout(resolve, delay));
      
      const pageSource = await this.driver.content();
      if (!pageSource) {
        throw new Error('Failed to get page content');
      }
      return pageSource;
    } catch (error) {
      logger.error(`Request Failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get cheerio parsed soup from URL
   * @param {string} url - URL to fetch
   * @returns {Promise<cheerio.CheerioAPI|null>} Cheerio instance or null
   */
  async getSoup(url) {
    try {
      const responseText = await this.getSource(url);
      if (responseText) {
        const $ = cheerio.load(responseText);
        return $;
      }
      throw new Error('Unable to fetch page source');
    } catch (error) {
      logger.error(`Failed to parse soup from ${url}: ${error.message}`);
      return null;
    }
  }

  /**
   * Get cheerio parsed soup from current page
   * @returns {Promise<cheerio.CheerioAPI>} Cheerio instance
   */
  async getCurrentSoup() {
    if (!this.driver) {
      throw new Error('Browser driver is not initialized');
    }
    try {
      const pageSource = await this.driver.content();
      if (!pageSource) {
        throw new Error('Failed to get current page content');
      }
      const $ = cheerio.load(pageSource);
      return $;
    } catch (error) {
      logger.error(`Failed to get current soup: ${error.message}`);
      throw error;
    }
  }

  /**
   * Navigate to URL
   * @param {string} url - URL to navigate to
   */
  async getUrl(url) {
    if (!this.driver) {
      throw new Error('Browser driver is not initialized');
    }
    try {
      await this.driver.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (error) {
      throw new Error(`Failed to navigate to ${url}: ${error.message}`);
    }
  }

  /**
   * Close browser driver
   */
  async closeDriver() {
    if (this.driver) {
      try {
        await this.driver.close();
      } catch (e) {}
    }
    if (this.browserInstance) {
      try {
        await this.browserInstance.close();
      } catch (e) {}
    }
  }
}

/**
 * Chrome Browser implementation
 */
class ChromeBrowser extends Browser {
  constructor() {
    super();
    this.browserInstance = null;
  }

  getExecutableCandidates() {
    const candidates = [
      process.env.PUPPETEER_EXECUTABLE_PATH,
      // Windows paths
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      // macOS paths
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      // Linux paths
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium'
    ].filter(Boolean);

    return candidates.filter((path) => existsSync(path));
  }

  async initialize(retries = 3) {
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const executableCandidates = this.getExecutableCandidates();
    const launchTargets = [
      ...executableCandidates.map((executablePath) => ({ executablePath, source: 'local chrome binary' })),
      { source: 'bundled puppeteer chrome' }
    ];
    
    for (let attempt = 1; attempt <= retries; attempt++) {
      for (const target of launchTargets) {
        try {
          logger.info(`Chrome launch attempt ${attempt}/${retries} using ${target.source}`);

          const launchOptions = {
            headless: false,
            args: [
              '--no-sandbox',
              '--disable-setuid-sandbox',
              '--disable-dev-shm-usage',
              '--disable-gpu',
              '--disable-blink-features=AutomationControlled',
              '--disable-features=site-per-process',
              '--remote-debugging-port=0',
              '--start-maximized'
            ],
            timeout: 60000,
            pipe: true
          };

          if (target.executablePath) {
            launchOptions.executablePath = target.executablePath;
          }

          const browser = await puppeteer.launch(launchOptions);
          this.browserInstance = browser;
          this.driver = await browser.newPage();
          
          if (!this.driver) {
            throw new Error('Failed to create page: newPage() returned null');
          }
          
          // Set realistic user agent
          await this.driver.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
          
          // Set page timeout to 60 seconds
          this.driver.setDefaultNavigationTimeout(60000);
          this.driver.setDefaultTimeout(60000);
          
          logger.info('Chrome browser initialized successfully');
          return this;
        } catch (error) {
          logger.warn(`Chrome launch attempt ${attempt} with ${target.source} failed: ${error.message}`);
          logger.warn(error.stack || 'No stack trace available');
          
          // Kill any lingering Chrome processes
          if (this.browserInstance) {
            try {
              await this.browserInstance.close();
            } catch (e) {}
            this.browserInstance = null;
            this.driver = null;
          }
        }
      }

      if (attempt < retries) {
        const waitTime = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s
        logger.info(`Retrying in ${waitTime}ms...`);
        await delay(waitTime);
      } else {
        throw new Error('All Chrome launch strategies failed after retries');
      }
    }
  }

  async closeDriver() {
    if (this.driver) {
      try {
        await this.driver.close();
      } catch (e) {}
    }
    if (this.browserInstance) {
      try {
        await this.browserInstance.close();
      } catch (e) {}
    }
  }
}

export { Browser, ChromeBrowser };
