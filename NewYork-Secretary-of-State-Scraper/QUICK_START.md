# Quick Start Guide - NY Secretary of State Scraper

## 1. Installation (5 minutes)

```bash
cd NewYork-Secretary-of-State-Scraper
npm install
```

## 2. Basic Usage

### Run with default settings
```bash
npm start
```

This will:
- Load companies from `../linkedin-company-automation/data/company.csv`
- Search each company on NY Secretary of State website
- Check all 4 entity types
- Save results to `output/results.json`

### View logs
```bash
cat logs/scraper-*.log
```

## 3. Common Tasks

### Search first 10 companies
```bash
node scraper.js --limit 10
```

### Search companies 50-100
```bash
node scraper.js --start 50 --limit 50
```

### Use a different company file
```bash
node scraper.js --file ../linkedin-company-automation/data/AngelList_Companies_Export_2.csv
```

### See browser during execution (dev mode)
```bash
npm run dev
```

## 4. Output Files

After running, check these files:

```
output/
├── results.json      ← Main results (all companies)
├── failed.json       ← Companies that failed
├── summary.json      ← Statistics and summary
└── screenshot-*.png  ← Debug screenshots
```

### Example results.json
```json
[
  {
    "companyName": "Google LLC",
    "timestamp": "2025-04-22T10:30:00.000Z",
    "hasResults": true,
    "resultCount": 1,
    "success": true
  }
]
```

## 5. Batch Processing (For Large Lists)

Process 500 companies in batches of 50:
```bash
node batch-processor.js --total 500 --batchSize 50
```

## 6. Troubleshooting

### Issue: "File not found"
**Solution**: Check the path to your CSV file in config.js

### Issue: "Checkbox not found"
**Solution**: Website HTML may have changed. Update selectors in config.js

### Issue: Browser closes unexpectedly
**Solution**: Increase timeout in config.js
```javascript
pageLoadTimeout: 60000  // 60 seconds
```

### Issue: Getting rate limited
**Solution**: Increase delay between requests
```javascript
delayBetweenRequests: 5000  // 5 seconds
```

## 7. Configuration Quick Reference

File: `config.js`

```javascript
// Change these for different behavior:
targetUrl: 'https://apps.dos.ny.gov/publicInquiry/',
companiesFile: './data/companies.csv',
delayBetweenRequests: 2000,          // Milliseconds between searches
headless: true,                       // false = see browser
```

## 8. Real-World Examples

### Example 1: Test with 5 companies
```bash
node scraper.js --limit 5
```
Good for testing if everything works.

### Example 2: Process company file in chunks
```bash
# Process first 100
node scraper.js --start 0 --limit 100

# Process next 100
node scraper.js --start 100 --limit 100

# Process next 100
node scraper.js --start 200 --limit 100
```

### Example 3: Use different data source
```bash
node scraper.js --file ../linkedin-company-automation/data/AngelList_Companies_Export_2.csv --limit 20
```

### Example 4: Debug specific company
```bash
npm run dev    # Opens visible browser
# Now run and watch in real-time
node scraper.js --limit 1
```

## 9. Understanding Results

### Success indicators:
- `"success": true`
- `"hasResults": true`
- `resultCount > 0`

### Result types:
- **Company found**: hasResults = true, resultCount > 0
- **No results**: noResults = true, resultCount = 0  
- **Search error**: success = false, error message in logs

## 10. Tips & Tricks

### Increase speed
```javascript
// In config.js - reduce delay if website allows
delayBetweenRequests: 1000  // 1 second (faster but riskier)
```

### Reduce network traffic
```javascript
// In config.js - shorter timeout
pageLoadTimeout: 15000  // 15 seconds
```

### Monitor progress
```bash
# In another terminal, watch the logs
tail -f logs/scraper-*.log
```

### Check results while running
```bash
# In another terminal
cat output/results.json | jq '.[] | .companyName' | head -20
```

## 11. File Structure

```
NewYork-Secretary-of-State-Scraper/
├── package.json           ← Dependencies
├── README.md              ← Full documentation
├── QUICK_START.md         ← This file
├── scraper.js             ← Main scraper
├── config.js              ← Settings
├── dataLoader.js          ← CSV reader
├── logger.js              ← Logging
├── batch-processor.js     ← Batch processing
└── output/                ← Results folder
    ├── results.json
    ├── failed.json
    └── summary.json
```

## 12. Next Steps

1. **Run first test**: `npm start --limit 5`
2. **Check results**: `cat output/results.json`
3. **Adjust config** if needed
4. **Run full scrape**: `npm start`
5. **Analyze results**: Check `output/summary.json`

## Quick Command Reference

| Command | Purpose |
|---------|---------|
| `npm start` | Run with defaults |
| `npm run dev` | Run with visible browser |
| `npm run debug` | Debug mode |
| `node scraper.js --limit 10` | First 10 companies |
| `node scraper.js --start 50 --limit 50` | Companies 50-100 |
| `node batch-processor.js --total 500 --batchSize 50` | Process in batches |

---

**Happy scraping!** 🚀
