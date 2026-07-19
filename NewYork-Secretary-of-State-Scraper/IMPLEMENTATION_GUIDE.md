# IMPLEMENTATION GUIDE - NY Secretary of State Scraper

## Architecture Overview

```
NewYork-Secretary-of-State-Scraper/
│
├── Core Modules
│   ├── scraper.js          → Main automation logic
│   ├── dataLoader.js       → CSV/JSON company data loading
│   ├── logger.js           → Logging system
│   └── config.js           → Configuration
│
├── Utilities
│   ├── batch-processor.js  → Process large datasets in batches
│   └── validate.js         → Pre-flight validation tests
│
├── Documentation
│   ├── README.md           → Full documentation
│   ├── QUICK_START.md      → Quick start guide
│   ├── IMPLEMENTATION_GUIDE.md → This file
│   └── config.advanced.js  → Advanced configuration reference
│
└── Runtime Directories
    ├── output/             → Results (JSON files, screenshots)
    ├── logs/               → Execution logs
    └── node_modules/       → Dependencies
```

## How It Works

### 1. Initialization Phase
```
npm install
    ↓
Load config.js
    ↓
Initialize Logger
    ↓
Launch Browser (Chromium)
```

### 2. Data Loading Phase
```
Load companies from CSV/JSON
    ↓
Remove duplicates
    ↓
Validate company names
    ↓
Ready for processing
```

### 3. Scraping Phase (Per Company)
```
Navigate to NY SOS website
    ↓
Fill Entity Name field
    ↓
Check 4 entity type checkboxes
    ↓
Click "Search the Database"
    ↓
Wait for results
    ↓
Capture results information
    ↓
Save result JSON
```

## Component Details

### scraper.js - Main Class

```javascript
class NYSecretaryOfStateScraper {
  async initialize()           // Launch browser
  async navigateToSearchPage() // Go to website
  async fillEntityName()       // Fill form field
  async checkAllEntityTypes()  // Check all 4 checkboxes
  async clickSearchButton()    // Submit search
  async captureResults()       // Save results
  async processCompany()       // Full workflow for one company
  async scrapeCompanies()      // Process multiple companies
  async saveResults()          // Write JSON files
  async close()                // Clean up
}
```

### dataLoader.js - Data Management

Handles loading companies from:
- CSV files (first column = company name)
- JSON files (array of strings or objects)
- Multiple sources with deduplication

Key functions:
```javascript
loadCompanies(filePath)                    // Load from CSV
loadCompaniesFromJSON(filePath)            // Load from JSON
loadCompaniesFromMultipleSources(paths)   // Load from multiple files
saveCompanies(companies, filePath)        // Save for reference
```

### config.js - Configuration

Controls all behavior:
- URLs and timeouts
- Browser settings
- File paths
- Delays and retries
- CSS selectors
- Logging levels

### logger.js - Logging System

Writes logs to:
- Console (real-time)
- Log file (timestamped)
- Format: `[timestamp] [LEVEL] message`

## Data Flow

### Input Data Format (CSV)
```csv
name,tagline,followers,industry
"Google LLC","Search Engine",1000000,"Technology"
"Apple Inc","Technology",500000,"Tech"
```

The scraper reads the **first column** regardless of header name.

### Output Data Format (results.json)
```json
[
  {
    "companyName": "Google LLC",
    "timestamp": "2025-04-22T10:30:00.000Z",
    "hasResults": true,
    "noResults": false,
    "resultCount": 5,
    "pageUrl": "https://apps.dos.ny.gov/publicInquiry/",
    "success": true
  }
]
```

### Selector Mapping

The scraper targets these elements:

| Field | HTML ID/Class | Type |
|-------|-------------|------|
| Entity Name | `[id="entityname"]` | Text Input |
| Corporation | `[id="Corporation"]` | Checkbox |
| LLC | `[id="LimitedLiabilityCompany"]` | Checkbox |
| LP | `[id="LimitedPartnership"]` | Checkbox |
| LLP | `[id="LimitedLiabilityPartnership"]` | Checkbox |
| Search | `button.btn.btn-primary` | Button |

## Execution Modes

### Mode 1: Single Company (Test)
```bash
node scraper.js --limit 1
```
Good for testing setup and debugging.

### Mode 2: Batch with Limit
```bash
node scraper.js --limit 100
```
Process first 100 companies.

### Mode 3: Offset and Limit
```bash
node scraper.js --start 100 --limit 100
```
Process companies 100-199.

### Mode 4: Batch Processing
```bash
node batch-processor.js --total 1000 --batchSize 100
```
Automatic batch management with delays between batches.

### Mode 5: Visual Debugging
```bash
npm run dev
```
Shows browser window during execution for debugging.

## Error Handling Strategy

### Level 1: Navigation Errors
- Retry with exponential backoff
- Logs page timeout issues
- Saved in `failed.json`

### Level 2: Form Errors
- Clear field and retry
- Check if selectors changed
- Log warnings

### Level 3: Search Errors
- Still capture results (even "no results")
- Treat as success
- Log for analysis

### Level 4: Critical Errors
- Browser crash
- File system errors
- Save current progress
- Exit gracefully

## Performance Optimization

### Reduce Execution Time
1. Decrease `delayBetweenRequests` to 1000ms (risky)
2. Set `headless: true` (already default)
3. Use smaller batches
4. Reduce `pageLoadTimeout`

### Reduce Resource Usage
1. Increase `delayBetweenRequests` to 5000ms
2. Process in smaller batches
3. Close browser between batches
4. Monitor memory usage

### Reduce Blocking Risk
1. Increase `delayBetweenRequests` to 5000ms
2. Add random delays
3. Use proxies (if supported)
4. Rotate user agents
5. Respect robots.txt

## Testing & Validation

### Pre-flight Validation
```bash
npm run validate
```

Tests:
- Dependencies installed
- Config valid
- Files exist and readable
- Output directories writable
- Browser can launch
- Network connectivity
- Website selectors correct

### Test Scraping
```bash
npm start --limit 5
```

Then check:
- `output/results.json` exists
- Results contain expected data
- Log file created

### Full Validation Checklist
- [ ] `npm install` completes
- [ ] `npm run validate` shows all ✅
- [ ] `npm start --limit 1` works
- [ ] `output/results.json` has data
- [ ] Logs are detailed and clear
- [ ] No browser errors in console

## Troubleshooting Guide

### Issue: "File not found: company.csv"
**Cause**: Wrong path in config.js
**Fix**: Update `companiesFile` to correct path
```javascript
companiesFile: '../linkedin-company-automation/data/company.csv'
```

### Issue: "Checkbox not found"
**Cause**: Website HTML structure changed
**Fix**: 
1. Run in dev mode: `npm run dev`
2. Check browser DevTools for new selectors
3. Update config.js

### Issue: "Search button not found"
**Cause**: Selector is wrong
**Fix**:
1. Inspect page: `npm run dev`
2. Find button element
3. Update selector in config.js

### Issue: Browser closes immediately
**Cause**: Timeout or crash
**Fix**:
1. Increase `pageLoadTimeout` in config
2. Check network/firewall
3. Check browser logs

### Issue: Rate limiting (too slow or blocked)
**Cause**: Too many requests too fast
**Fix**:
1. Increase `delayBetweenRequests`
2. Use smaller batches
3. Add randomization

### Issue: Memory leak after many searches
**Cause**: Browser not releasing memory
**Fix**:
1. Use batch processor
2. Reduce batch size
3. Restart browser between batches

## Advanced Customization

### Custom Result Parsing
Edit `captureResults()` in scraper.js:
```javascript
async captureResults(companyName) {
  // Custom logic to extract more data
  const customData = await this.page.evaluate(() => {
    // Your custom extraction code
  });
  // Store customData in result
}
```

### Custom Data Validation
Edit `dataLoader.js`:
```javascript
function validateCompanyName(name) {
  // Your validation logic
  return name.trim().length > 0;
}
```

### Multiple Company Sources
Edit `scraper.js` in main():
```javascript
const companies1 = await loadCompanies('file1.csv');
const companies2 = await loadCompanies('file2.csv');
const allCompanies = [...companies1, ...companies2];
```

## Production Deployment

### Step 1: Setup Environment
```bash
npm install
npm run validate
```

### Step 2: Configure for Production
Edit `config.js`:
```javascript
headless: true,
delayBetweenRequests: 3000,
maxRetries: 5,
logLevel: 'info'
```

### Step 3: Test with Sample
```bash
npm start --limit 100
# Check results
```

### Step 4: Deploy to Server
```bash
# Move files to server
# Install dependencies
npm install

# Run in background
nohup npm start > scraper.log 2>&1 &

# Or use PM2:
npm install -g pm2
pm2 start scraper.js --name "ny-sos-scraper"
pm2 logs ny-sos-scraper
```

### Step 5: Monitor
```bash
# Watch logs
tail -f logs/scraper-*.log

# Check results
jq '.[] | select(.success == false)' output/results.json
```

## FAQ

**Q: How fast can this scrape?**
A: 1 company per 2-5 seconds depending on delays and network.

**Q: Will I get blocked?**
A: Unlikely with default settings. Increase delays if concerned.

**Q: Can I use proxies?**
A: Edit config.js to add proxy support (feature not included).

**Q: What if results format changes?**
A: Modify `captureResults()` method in scraper.js.

**Q: Can I scrape other states?**
A: Yes, change `targetUrl` and selectors in config.js.

**Q: How do I handle authentication?**
A: Current implementation doesn't need auth. Add in `initialize()` if needed.

## Next Steps

1. Review QUICK_START.md
2. Run `npm install`
3. Run `npm run validate`
4. Run `npm start --limit 5`
5. Check `output/results.json`
6. Run full scrape: `npm start`

---

**Version**: 1.0.0
**Last Updated**: April 2025
**Maintainer**: Beladed Marketing Automation
