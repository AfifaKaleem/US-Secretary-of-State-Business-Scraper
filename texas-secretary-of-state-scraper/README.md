# Texas Secretary of State Scraper

This scraper reads company names from `../companies/companies_progress.csv`, searches the Texas franchise tax account status page, paginates through the result table, and writes rows to `texas.csv`.

If `texas.csv` already exists, new scrape results are appended to the file instead of replacing previously scraped rows. Rows already present in `texas.csv` are skipped so reruns do not add duplicate scraped companies.

For each new result row, the scraper opens the `Detail URL` and appends the Texas taxpayer details, registered agent details, registered office address, and Public Information Report title/name-address table data to `texas.csv`.

To fill detail columns for rows already in `texas.csv`, run `npm run scrape:details`. That command updates `texas.csv` in place and skips rows that already have detail data unless `--force` is used.

## Run

```powershell
npm install
npm start
```

`npm start` runs the combined workflow: search company names, open each new or incomplete row's `Detail URL`, and write the enriched rows to `texas.csv`.

Optional limited run:

```powershell
$env:LIMIT_COMPANIES = "5"
$env:HEADLESS = "true"
npm start
```

Useful environment variables:

- `LIMIT_COMPANIES`: only process the first N companies.
- `COMPANY_NAME`: process one explicit company name instead of reading the CSV.
- `HEADLESS`: set to `true` to run Chrome without a visible window.
- `CHROME_PATH`: explicit Chrome/Chromium executable path.
- `DELAY_MS`: delay between company searches, default `1000`.
