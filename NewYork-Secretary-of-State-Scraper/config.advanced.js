/**
 * Advanced Configuration File
 * Copy this file and customize for specific use cases
 * 
 * Usage:
 * Update config.js with values from this file
 * Or create a separate config-advanced.js and reference it
 */

module.exports = {
  // ============ TARGET CONFIGURATION ============
  
  // Main URL to scrape
  targetUrl: 'https://apps.dos.ny.gov/publicInquiry/',
  
  // Alternative timeout if main site is slow
  pageLoadTimeout: 300000,      // 30 seconds
  searchTimeout: 1500000,         // 15 seconds for search results
  
  // ============ BROWSER CONFIGURATION ============
  
  headless: process.argv.includes('--dev') ? false : true,
  
  // Browser launch options for more control
  browserOptions: {
    headless: true,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions'
    ],
    slowMo: 100  // Slow down browser actions (ms) - helps with timing issues
  },
  
  // User agent for browser
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  
  // Viewport size
  viewport: {
    width: 1920,
    height: 1080
  },
  
  // ============ DATA CONFIGURATION ============
  
  // Input file with company names
  companiesFile: '../linkedin-company-automation/data/company.csv',
  
  // Alternative data sources
  alternativeDataSources: [
    '../linkedin-company-automation/data/AngelList_Companies_Export_2.csv',
    '../linkedin-company-automation/data/company.json',
    '../linkedin-company-automation/data/Glassdoor_Companies_Export_1.csv'
  ],
  
  // Output directory
  outputDir: './output',
  logsDir: './logs',
  
  // ============ SCRAPING BEHAVIOR ============
  
  // Delay between requests (in milliseconds)
  delayBetweenRequests: 200000,
  
  // Random delay variation (if set, adds random delay between 0 and this value)
  randomDelayMax: 100000,
  
  // Maximum retries for failed companies
  maxRetries: 3,
  retryDelay: 5000,
  
  // Entity types to check
  entityTypes: [
    'Corporation',
    'LimitedLiabilityCompany',
    'LimitedPartnership',
    'LimitedLiabilityPartnership'
  ],
  
  // ============ SELECTORS (CSS/XPath) ============
  
  selectors: {
    // Form fields
    entityNameInput: '[id="entityname"]',
    
    // Checkboxes for entity types
    corporationCheckbox: '[id="Corporation"]',
    llcCheckbox: '[id="LimitedLiabilityCompany"]',
    lpCheckbox: '[id="LimitedPartnership"]',
    llpCheckbox: '[id="LimitedLiabilityPartnership"]',
    
    // Action buttons
    searchButton: 'button[type="button"].btn.btn-primary',
    clearButton: 'button[type="reset"]',
    
    // Result indicators
    resultTable: 'table',
    resultList: 'ul.list-group',
    noResultsMessage: '.alert-info'
  },
  
  // ============ ERROR HANDLING ============
  
  // Retry strategy
  retryStrategy: {
    enabled: true,
    maxAttempts: 3,
    backoffMultiplier: 2,    // Exponential backoff
    initialDelay: 1000
  },
  
  // Network errors to catch
  networkErrors: [
    'ECONNREFUSED',
    'ENOTFOUND',
    'ERR_FAILED',
    'ERR_ABORTED',
    'ERR_CONNECTION_TIMED_OUT'
  ],
  
  // ============ LOGGING ============
  
  logLevel: 'info',  // 'debug', 'info', 'warn', 'error'
  
  // What to log
  logging: {
    logPageNavigations: true,
    logFormFilling: true,
    logButtonClicks: true,
    logResults: true,
    captureScreenshots: true,
    screenshotInterval: 5  // Every N companies
  },
  
  // ============ PERFORMANCE ============
  
  // Parallel processing (experimental)
  maxConcurrentBrowsers: 1,  // Keep at 1 for stable results
  
  // Memory management
  cacheCompanies: true,
  maxCacheSize: 10000,
  
  // ============ PROXY CONFIGURATION ============
  
  // If behind corporate proxy or needing anonymity
  proxy: {
    enabled: false,
    url: 'http://proxy.example.com:8080',
    username: '',
    password: ''
  },
  
  // VPN alternatives
  vpnEnabled: false,
  vpnProvider: 'nord',  // 'nord', 'expressvpn', 'surfshark'
  
  // ============ RATE LIMITING ============
  
  rateLimit: {
    enabled: true,
    requestsPerMinute: 30,
    requestsPerHour: 1000
  },
  
  // ============ DATA VALIDATION ============
  
  // Validate companies before processing
  validation: {
    skipEmptyNames: true,
    skipDuplicates: true,
    minNameLength: 2,
    maxNameLength: 255
  },
  
  // ============ ADVANCED OPTIONS ============
  
  // Save partial results periodically
  saveInterval: 25,  // Save every N companies
  
  // Clean up old output files
  cleanupOldResults: true,
  keepResultsDays: 30,
  
  // Custom headers to send
  customHeaders: {
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate'
  },
  
  // ============ MONITORING & ALERTS ============
  
  monitoring: {
    enabled: true,
    alertOnErrors: false,
    slackWebhook: '',  // For Slack notifications
    emailOnCompletion: false,
    emailAddress: ''
  },
  
  // ============ DATABASE OPTIONS ============
  
  // Store results in database instead of JSON
  database: {
    enabled: false,
    type: 'mongodb',  // 'mongodb', 'postgresql', 'sqlite'
    connectionString: 'mongodb://localhost:27017/ny_secretary_scraper'
  }
};

/*
  EXAMPLE USAGE IN DIFFERENT SCENARIOS:
  
  1. FAST SCRAPING (speed priority)
     - Set delayBetweenRequests to 1000
     - Set pageLoadTimeout to 15000
     - Set headless to true
     - Reduce randomDelayMax
  
  2. SAFE SCRAPING (avoid blocking)
     - Set delayBetweenRequests to 5000
     - Add randomDelayMax of 2000
     - Enable proxy or VPN
     - Reduce requestsPerMinute
  
  3. LARGE SCALE (thousands of companies)
     - Use batch-processor.js
     - Set saveInterval to 50
     - Enable database storage
     - Set maxRetries to 2
  
  4. BEHIND CORPORATE FIREWALL
     - Enable proxy settings
     - Add corporate headers
     - May need VPN if proxy fails
  
  5. PRODUCTION DEPLOYMENT
     - Set headless to true
     - Enable monitoring
     - Enable database storage
     - Set up Slack/email alerts
     - Enable saveInterval
     - Keep detailed logs
*/
