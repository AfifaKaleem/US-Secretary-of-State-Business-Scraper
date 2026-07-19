# New York Secretary of State Scraper

An automated scraper for searching New York Secretary of State business entities. This tool navigates to the NY Secretary of State public inquiry website, searches for companies by name, and selects all entity types (Corporation, LLC, LP, LLP).

## Features

- ✅ Automated form filling and submission
- ✅ Searches for all entity types simultaneously
- ✅ Batch processing of multiple companies
- ✅ Error handling and retry logic
- ✅ Detailed logging and result tracking
- ✅ Screenshot capture for debugging
- ✅ JSON result export

## Installation

1. Navigate to the project directory:
```bash
cd NewYork-Secretary-of-State-Scraper
```

2. Install dependencies:
```bash
npm install
```

This will install:
- **Playwright** - Browser automation
- **csv-parser** - CSV file reading
- **fs-extra** - File system utilities
- **winston** - Logging

## Configuration

Edit `config.js` to customize:

```javascript
module.exports = {
  targetUrl: 'https://apps.dos.ny.gov/publicInquiry/',
  companiesFile: './data/companies.csv',  // Path to your company list
  outputDir: './output',                  // Where to save results
  delayBetweenRequests: 2000,            // Milliseconds between searches
  headless: true                          // Browser visibility
};
```

## Data Format

### Companies CSV
The scraper expects a CSV file with company names in the first column:

```csv
name,tagline,followers,industry
Company A,Description,100,Tech
Company B,Description,200,Finance
Company C,Description,300,Healthcare
```

The script will read the first column (company names) and ignore other columns.

### Company Data Sources

The script can read from any of these existing company files:
- `../linkedin-company-automation/data/company.csv`
- `../linkedin-company-automation/data/company.json`
- `../linkedin-company-automation/data/AngelList_Companies_Export_2.csv`
- Any custom CSV file with company names

## Usage

### Basic Usage

Run the scraper with default settings:
```bash
npm start
```

or 

```bash
node scraper.js
```

### Advanced Options

#### Process specific number of companies
```bash
node scraper.js --limit 10
```

#### Start from a specific index
```bash
node scraper.js --start 5 --limit 10
```

#### Use a different company file
```bash
node scraper.js --file ../linkedin-company-automation/data/AngelList_Companies_Export_2.csv
```

#### Run in non-headless mode (visible browser)
```bash
npm run dev
```

#### Run in debug mode
```bash
npm run debug
```

## How It Works

1. **Initialize Browser**: Launches Playwright chromium browser
2. **Navigate to Website**: Goes to https://apps.dos.ny.gov/publicInquiry/
3. **Load Companies**: Reads company names from CSV file
4. **For Each Company**:
   - Fill Entity Name field with company name
   - Check all 4 entity type checkboxes:
     - Corporation
     - Limited Liability Company (LLC)
     - Limited Partnership (LP)
     - Limited Liability Partnership (LLP)
   - Click "Search the Database" button
   - Wait for results
   - Capture result information
   - Clear form for next search

## Output Files

### `output/results.json`
Contains all processed companies and their search results:
```json
[
  {
    "companyName": "Company A",
    "timestamp": "2025-04-22T10:30:00.000Z",
    "hasResults": true,
    "noResults": false,
    "resultCount": 5,
    "pageUrl": "https://apps.dos.ny.gov/...",
    "success": true
  }
]
```

### `output/failed.json`
List of companies that failed to process:
```json
[
  {
    "companyName": "Company X",
    "reason": "Failed to navigate"
  }
]
```

### `output/summary.json`
Overall statistics:
```json
{
  "totalProcessed": 50,
  "totalFailed": 2,
  "successRate": "96.15%",
  "timestamp": "2025-04-22T10:35:00.000Z"
}
```

### `logs/scraper-YYYY-MM-DD.log`
Detailed execution logs

## Selectors Reference

The scraper targets these HTML elements:

| Element | Selector | Notes |
|---------|----------|-------|
| Entity Name Input | `[id="entityname"]` | Text input field |
| Corporation Checkbox | `[id="Corporation"]` | Type 1 |
| LLC Checkbox | `[id="LimitedLiabilityCompany"]` | Type 2 |
| LP Checkbox | `[id="LimitedPartnership"]` | Type 3 |
| LLP Checkbox | `[id="LimitedLiabilityPartnership"]` | Type 4 |
| Search Button | `button.btn.btn-primary` | Main search button |

## Error Handling

The scraper includes:
- **Retry Logic**: Failed companies can be retried
- **Timeout Handling**: Configurable timeouts for page loads
- **Error Logging**: All errors logged with timestamps
- **Failed Company Tracking**: Separate file for failed attempts
- **Screenshot Capture**: Every 5 companies for debugging

## Troubleshooting

### "Search page loaded successfully" but no results
- Check internet connection
- Verify CSS selectors haven't changed on the website
- Check logs in `logs/` directory

### "Checkbox not found"
- Website HTML structure may have changed
- Update selectors in `config.js`
- Check browser console in non-headless mode

### Rate limiting
- Increase `delayBetweenRequests` in `config.js`
- Add VPN or proxy if needed

### Memory issues with large datasets
- Use `--limit` option to process in batches
- Example: Process 100 companies at a time
```bash
node scraper.js --start 0 --limit 100
node scraper.js --start 100 --limit 100
node scraper.js --start 200 --limit 100
```

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| playwright | ^1.40.0 | Browser automation |
| csv-parser | ^3.0.0 | CSV parsing |
| fs-extra | ^11.2.0 | File operations |
| winston | ^3.11.0 | Logging |

## Performance Tips

1. **Increase Delay**: More delay = less likely to be blocked
2. **Use Proxies**: Configure if behind restrictive network
3. **Batch Processing**: Process companies in smaller batches
4. **Headless Mode**: Default headless is faster
5. **Monitor Logs**: Check logs regularly for issues

## API Reference

### NYSecretaryOfStateScraper Class

#### Methods

```javascript
// Initialize browser
await scraper.initialize()

// Navigate to search page
await scraper.navigateToSearchPage()

// Fill company name
await scraper.fillEntityName(companyName)

// Check all entity types
await scraper.checkAllEntityTypes()

// Click search button
await scraper.clickSearchButton()

// Capture results
await scraper.captureResults(companyName)

// Process single company
await scraper.processCompany(companyName)

// Process multiple companies
await scraper.scrapeCompanies(companies, startIndex, limit)

// Save results to files
await scraper.saveResults()

// Close browser
await scraper.close()
```

## License

MIT

## Support

For issues or questions, check the logs directory for detailed error messages.

---

**Note**: This scraper is designed for legitimate business research purposes. Always respect the website's terms of service and robots.txt.
