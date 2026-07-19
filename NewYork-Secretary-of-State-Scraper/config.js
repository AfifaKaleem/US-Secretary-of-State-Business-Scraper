const path = require('path');

module.exports = {
  // Target URL
  targetUrl: 'https://apps.dos.ny.gov/publicInquiry/',
  
  // Browser settings
  headless: false, // Always use visible mode for better interaction
  
  // Input/Output
  // Preferred input source: shared companies folder (txt/csv/json).
  // Current folder contains `companies_progress.csv`.
  companiesDir: path.join(__dirname, '../companies'),
  // Optional: file input (txt/csv/json). If you want to use this instead, set `companiesDir: null`.
  companiesFile: null,
  outputDir: path.join(__dirname, './output'),
  logsDir: path.join(__dirname, './logs'),
  
  // Timing
  delayBetweenRequests: 2000, // 2 seconds between searches
  pageLoadTimeout: 3000000,
  searchTimeout: 1500000,
  
  // Entity Types to check
  entityTypes: [
    'Corporation',
    'LimitedLiabilityCompany',
    'LimitedPartnership',
    'LimitedLiabilityPartnership'
  ],
  
  // Selectors
  selectors: {
    entityNameInput: '[id="entityname"]',
    corporationCheckbox: '[id="Corporation"]',
    llcCheckbox: '[id="LimitedLiabilityCompany"]',
    lpCheckbox: '[id="LimitedPartnership"]',
    llpCheckbox: '[id="LimitedLiabilityPartnership"]',
    searchButton: 'button[type="button"].btn.btn-primary'
  },
  
  // Retry settings
  maxRetries: 3,
  retryDelay: 5000,
  
  // Logging
  logLevel: 'info' // debug, info, warn, error
};
