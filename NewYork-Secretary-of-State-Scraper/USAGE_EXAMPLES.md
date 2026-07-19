# USAGE EXAMPLES - NY Secretary of State Scraper

This file contains real-world examples for common use cases.

## Installation

```bash
cd NewYork-Secretary-of-State-Scraper
npm install
```

## Example 1: First-Time Setup & Validation

**Goal**: Validate everything works before running full scrape

```bash
# 1. Validate installation
npm run validate

# Output should show all ✅ tests passing

# 2. Test with 1 company
npm start --limit 1

# 3. Check results
cat output/results.json | jq '.'

# 4. Check logs
tail logs/scraper-*.log
```

**Expected Result**:
- `output/results.json` with 1 entry
- No errors in log file
- Screenshot saved

---

## Example 2: Quick Test with 10 Companies

**Goal**: Verify scraper works before large-scale run

```bash
npm start --limit 10
```

**What happens**:
- Loads first 10 companies from CSV
- Searches each one
- Takes ~20-50 seconds
- Saves to `output/results.json`

**Check results**:
```bash
# Count successful searches
jq '[.[] | select(.success == true)] | length' output/results.json

# Count failed searches
jq '[.[] | select(.success == false)] | length' output/results.json

# View one result in detail
jq '.[0]' output/results.json
```

---

## Example 3: Process Companies in Batches

**Goal**: Process 500 companies without overloading

```bash
# Method 1: Use batch processor
node batch-processor.js --total 500 --batchSize 50

# This will:
# - Process first 50 companies
# - Wait 30 seconds
# - Process next 50 companies
# - Continue until 500 done
# - Save summary to output/batch-results/
```

**Or Method 2: Manual batching**
```bash
# Run 4 commands in separate terminal sessions
node scraper.js --start 0 --limit 100
node scraper.js --start 100 --limit 100
node scraper.js --start 200 --limit 100
node scraper.js --start 300 --limit 100

# Combine results
cat output/results.json > output/all-results.json
```

---

## Example 4: Use Different Company Data Source

**Goal**: Scrape companies from different CSV file

```bash
# See available data files
ls ../linkedin-company-automation/data/

# Use AngelList data
node scraper.js --file ../linkedin-company-automation/data/AngelList_Companies_Export_2.csv --limit 50

# Use Glassdoor data
node scraper.js --file ../linkedin-company-automation/data/Glassdoor_Companies_Export_1.csv --limit 50
```

---

## Example 5: Debug Specific Company

**Goal**: See browser and debug why search isn't working

```bash
# 1. Edit scraper.js to test specific company
# Or use this quick method:

# 2. Run in dev mode (visible browser)
npm run dev

# 3. Modify to test 1 company only
node scraper.js --limit 1

# 4. Watch browser do the search
# You'll see form filling, clicking, results loading

# 5. Check JavaScript console for errors
# Fix any issues in config.js
```

---

## Example 6: Increase Search Speed (Risky)

**Goal**: Scrape faster (may get rate limited)

**Edit config.js**:
```javascript
delayBetweenRequests: 1000,      // Reduced from 2000
pageLoadTimeout: 15000,          // Reduced from 30000
maxRetries: 2                    // Reduced from 3
```

**Then run**:
```bash
npm start --limit 100
```

**Risk**: Website may rate limit you. Monitor logs for errors.

---

## Example 7: Reduce Risk of Blocking (Safe)

**Goal**: Scrape slowly to avoid rate limiting

**Edit config.js**:
```javascript
delayBetweenRequests: 5000,      // Increased from 2000
pageLoadTimeout: 45000,          // Increased timeout
maxRetries: 5                    // More retries
```

**Then run**:
```bash
npm start
```

**Benefit**: Much less likely to be blocked. Takes longer but safer.

---

## Example 8: Monitor Progress While Running

**Terminal 1**: Start scraping
```bash
npm start
```

**Terminal 2**: Watch logs in real-time
```bash
tail -f logs/scraper-*.log
```

**Terminal 3**: Check results as they arrive
```bash
watch -n 5 'jq "length" output/results.json'
```

---

## Example 9: Analyze Results After Scraping

```bash
# Count total companies processed
jq 'length' output/results.json

# Count successful searches
jq '[.[] | select(.success == true)] | length' output/results.json

# Count companies with results
jq '[.[] | select(.hasResults == true)] | length' output/results.json

# See average result count
jq '[.[] | .resultCount] | add / length' output/results.json

# List all failed companies
jq '[.[] | select(.success == false) | .companyName]' output/results.json

# Export failed companies to CSV
jq -r '.[] | select(.success == false) | .companyName' output/results.json > failed-companies.txt

# See summary
jq . output/summary.json
```

---

## Example 10: Resume After Interruption

**Scenario**: Scraping 1000 companies, interrupted at 250

```bash
# See last successful company
tail output/results.json | jq -r '.[].companyName' | tail -1

# Or check summary
jq '.totalProcessed' output/summary.json

# Resume from company 251
node scraper.js --start 251 --limit 750
```

**Note**: Results will append to output/results.json

---

## Example 11: Compare Old vs New Results

**Goal**: See what changed between runs

```bash
# First run
npm start --limit 100
cp output/results.json output/results-run1.json

# Second run (later)
npm start --limit 100
cp output/results.json output/results-run2.json

# Compare
diff output/results-run1.json output/results-run2.json

# Or use jq to find differences
jq -s '.[0] - .[1]' output/results-run1.json output/results-run2.json
```

---

## Example 12: Create Formatted Report

```bash
# Create human-readable report
cat > generate-report.js << 'EOF'
const fs = require('fs');
const results = JSON.parse(fs.readFileSync('output/results.json', 'utf-8'));

console.log('\n=== NY SECRETARY OF STATE SCRAPE REPORT ===\n');
console.log(`Total Companies: ${results.length}`);
console.log(`Successful: ${results.filter(r => r.success).length}`);
console.log(`Failed: ${results.filter(r => !r.success).length}`);
console.log(`With Results: ${results.filter(r => r.hasResults).length}`);
console.log(`No Results: ${results.filter(r => r.noResults).length}`);

console.log('\nFailed Companies:');
results.filter(r => !r.success).forEach(r => {
  console.log(`  - ${r.companyName}`);
});

console.log('\nDone.\n');
EOF

node generate-report.js
```

---

## Example 13: Filter Results by Criteria

```bash
# Only companies with NO results found
jq '.[] | select(.noResults == true)' output/results.json

# Only companies with results
jq '.[] | select(.resultCount > 0)' output/results.json

# Only companies with many results
jq '.[] | select(.resultCount >= 10)' output/results.json

# Companies searched today
jq '.[] | select(.timestamp | startswith("2025-04-22"))' output/results.json
```

---

## Example 14: Troubleshooting Network Issues

```bash
# 1. Check if website is accessible
curl https://apps.dos.ny.gov/publicInquiry/

# 2. Run validation again
npm run validate

# 3. Check network connection
ping google.com

# 4. Try with increased timeouts
# Edit config.js:
# pageLoadTimeout: 60000
# searchTimeout: 30000

npm start --limit 5
```

---

## Example 15: Production Deployment

```bash
# 1. Install PM2 process manager
npm install -g pm2

# 2. Start scraper with PM2
pm2 start scraper.js --name "ny-sos-scraper" --instances 1

# 3. Monitor
pm2 logs ny-sos-scraper

# 4. Set to auto-start on reboot
pm2 startup
pm2 save

# 5. Check status
pm2 status

# 6. Stop if needed
pm2 stop ny-sos-scraper

# 7. Restart
pm2 restart ny-sos-scraper
```

---

## Example 16: Optimize for Large Datasets

**Scenario**: 10,000+ companies to search

```bash
# Strategy: Use batch processor with larger batches
node batch-processor.js --total 10000 --batchSize 200

# Or process in separate batches on different times:

# Day 1: Process 0-2000
node scraper.js --start 0 --limit 2000

# Day 2: Process 2000-4000
node scraper.js --start 2000 --limit 2000

# Day 3: Process 4000-6000
node scraper.js --start 4000 --limit 2000

# etc...
```

---

## Example 17: Extract Specific Companies

**Goal**: Only search for companies matching criteria

```bash
# Create filtered CSV with just certain companies
cat > filter-companies.js << 'EOF'
const csv = require('csv-parser');
const fs = require('fs');

const input = fs.createReadStream('../linkedin-company-automation/data/company.csv');
const output = fs.createWriteStream('filtered-companies.csv');

output.write('name\n');

input
  .pipe(csv())
  .on('data', (row) => {
    const name = Object.values(row)[0];
    // Only include if starts with specific letter
    if (name && name.startsWith('G')) {
      output.write(`"${name}"\n`);
    }
  })
  .on('end', () => {
    console.log('Filtered file created: filtered-companies.csv');
  });
EOF

node filter-companies.js

# Now scrape only filtered companies
node scraper.js --file filtered-companies.csv
```

---

## Example 18: Schedule Recurring Scrapes

**On Linux/Mac** using cron:
```bash
# Edit crontab
crontab -e

# Add this line to run at 2 AM daily
0 2 * * * cd /path/to/scraper && npm start >> scraper.log 2>&1

# Check scheduled jobs
crontab -l
```

**On Windows** using Task Scheduler:
- Create new task
- Trigger: Daily at 2 AM
- Action: Run program: `node` 
- Arguments: `scraper.js`
- Start in: `C:\path\to\scraper`

---

## Quick Reference Table

| Goal | Command |
|------|---------|
| Setup | `npm install` |
| Validate | `npm run validate` |
| Test (5 cos) | `npm start --limit 5` |
| Search first 100 | `npm start --limit 100` |
| Resume from 250 | `npm start --start 250` |
| Different file | `node scraper.js --file path.csv` |
| Visible browser | `npm run dev` |
| Debug mode | `npm run debug` |
| Batch process | `node batch-processor.js --total 500` |
| View results | `cat output/results.json` |
| Count results | `jq 'length' output/results.json` |
| View summary | `jq . output/summary.json` |

---

## Support

If you encounter issues:

1. Check logs: `tail logs/scraper-*.log`
2. Run validation: `npm run validate`
3. Try with single company: `npm start --limit 1`
4. Check your internet connection
5. Review IMPLEMENTATION_GUIDE.md
6. Review README.md

---

**Last Updated**: April 2025
