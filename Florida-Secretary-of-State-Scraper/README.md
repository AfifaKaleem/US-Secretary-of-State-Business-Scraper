# Florida Secretary of State (SunBiz) Scraper

Node.js tooling to search and extract business records from the Florida Division of Corporations [SunBiz](https://search.sunbiz.org/) “Search by Name” site. The project includes a small **Express API** for on-demand lookups and **CLI batch scrapers** that read company names from a CSV and write results to disk.

## Features

- **Playwright automation** against SunBiz search and detail pages  
- **Field coverage** (where the site exposes them): corporate name, document number, FEI/EIN, filing date, status, state, principal and mailing addresses, registered agent, officers/directors, annual report links, document image links  
- **REST API** (`POST /crawl/`, `GET /health`) with optional append to `businesses_data.csv`  
- **Batch pipelines**: search-only CSV export or full detail scrape into `florida.csv` (or a path you choose)  
- **Shared config** (`config.js`) for URLs, selectors, and browser defaults  

## Prerequisites

- Node.js 18+ recommended (ES modules)  
- Playwright Chromium: after `npm install`, install browsers once:

```bash
npx playwright install chromium
```

## Installation

```bash
cd Florida-Secretary-of-State-Scraper
npm install
npx playwright install chromium
```

Optional environment file:

```bash
copy .env.example .env
```
#To start the Scraping process 

```bash
 node scrape-companies-to-florida-csv.js
 node scrape-florida-detail-link.js
 ```

 
On Unix shells, use `cp .env.example .env`.

## Usage overview

| What | Command |
|------|---------|
| API server (reload in dev) | `npm run dev` |
| API server (no reload) | `npm start` |
| Tests | `npm test` |
| Open SunBiz “by name” in a browser (smoke test) | `npm run navigate:byname` |
| Batch scrape: full details → CSV | `npm run scrape:florida` — or `node scrape-companies-to-florida-full.js` with flags below |
| Batch scrape: search results only → CSV | `node scrape-companies-to-florida-csv.js` with flags below |

---

## REST API

Start the server (`npm start` or `npm run dev`). Default port **8000** unless `PORT` is set in `.env`.

### `POST /crawl/`

Search SunBiz by business name and append matches to **`businesses_data.csv`** in this folder (created with headers on first write). Response body includes the scraped objects and insert counts.

**Request**

```bash
curl -X POST http://localhost:8000/crawl/ ^
  -H "Content-Type: application/json" ^
  -d "{\"business_name\": \"Example Company LLC\"}"
```

(PowerShell: use `` ` `` for line continuation, or a single line.)

**Example response (success)**

```json
{
  "message": "Successfully crawled and stored business data",
  "results_found": 1,
  "inserted": { "success": 1, "failed": 0 },
  "results": [
    {
      "corporate_name": "EXAMPLE COMPANY LLC",
      "document_number": "L12345678901",
      "fein_number": "",
      "date_filed": "01/01/2020",
      "state": "FL",
      "status": "ACTIVE",
      "principal_address": "...",
      "mailing_address": "...",
      "registered_agent": "...",
      "officer_director_detail": "...",
      "annual_reports": ["https://..."],
      "document_images": ["https://..."]
    }
  ]
}
```

Some fields may be HTML fragments or empty strings depending on the listing.

### `GET /health`

```bash
curl http://localhost:8000/health
```

```json
{ "status": "ok", "timestamp": "2026-04-17T12:00:00.000Z" }
```

### Environment

| Variable | Description |
|----------|-------------|
| `PORT` | HTTP port (default `8000`) |
| `HEADLESS` | `true` / `false` — used by batch scripts that read this env (see below) |

---

## CSV outputs

### API: `businesses_data.csv`

Written by `app.js` when you call `POST /crawl/`. Columns align with the API result shape (corporate name, document number, FEIN, date filed, state, status, addresses, agent, officers, annual report URLs, document image URLs).

### Batch: `florida.csv` (default `--out`)

Used by `scrape-companies-to-florida-csv.js` (search rows) and `scrape-companies-to-florida-full.js` (search + detail pages). Default output path is `florida.csv` in this directory. **`florida.csv` is gitignored** so local runs do not pollute the repo; use `--out path\to\file.csv` for a different location.

Default **input** for both batch scripts is `../companies/companies_progress.csv` (relative to this folder), with company names taken from **Search Name** or **Company Name** columns (first 45 characters per term).

### Batch CLI flags (common)

Both batch scripts support (defaults in parentheses):

| Flag | Purpose |
|------|---------|
| `--input <path>` | Input companies CSV (`../companies/companies_progress.csv`) |
| `--out <path>` | Output CSV (`florida.csv` in this folder) |
| `--offset <n>` | Skip first *n* input rows (`0`) |
| `--limit <n>` | Max companies to process from input (omit = no limit) |
| `--delayMs <n>` | Pause between steps where applicable (`0`) |
| `--timeout <ms>` | Playwright timeouts (`30000`) |
| `--headless true\|false` | Override headless mode; also respects `HEADLESS` env |

**`scrape-companies-to-florida-csv.js` only**

| Flag | Purpose |
|------|---------|
| `--maxResults <n>` | Cap result rows processed per search term |
| `--maxDetailPages <n>` | Cap total rows appended (when used with limits) |
| `--no-dedupe` | Do not skip rows already present in output |
| `--reset-out` | Reset output file to header only (destructive) |

**`scrape-companies-to-florida-full.js` only**

| Flag | Purpose |
|------|---------|
| `--flushEveryCompanies <n>` | Flush merged rows to disk every *n* companies (`5`) |

**Examples**

```bash
node scrape-companies-to-florida-csv.js --limit 10 --out ./out/search-results.csv
npm run scrape:florida -- --limit 5 --headless true --out ./out/florida-full.csv
```

---

## Other scripts

### `npm run navigate:byname`

Opens SunBiz “Search by Name” in Chromium **with a visible window** (`headless: false` in code) to verify connectivity and selectors.

- Optional: `--screenshot` — saves PNGs under `screenshots/` (folder is gitignored when present)  
- Optional: `--wait-for-search-input` — wait for the search field to attach  
- Optional: `--timeout <ms>`  

### `examples.js` and `scraper.js`

`scraper.js` exposes a reusable scraper class; `examples.js` shows programmatic use and **optional** patterns (e.g. Supabase) that are **not** required for `app.js` or the batch CSV tools. Run examples only if you intend to wire your own storage.

---

## Project structure

```
Florida-Secretary-of-State-Scraper/
├── app.js                              # Express server, crawl + businesses_data.csv
├── config.js                           # URLs, selectors, browser defaults
├── utils.js                            # Helpers shared by batch scripts
├── scraper.js                          # Scraper class (used by examples.js)
├── navigate-byname.js                  # Smoke test / debug navigation
├── scrape-companies-to-florida-csv.js  # Batch: search table → CSV
├── scrape-companies-to-florida-full.js # Batch: search + detail pages → CSV
├── examples.js                         # Optional integration examples
├── test.js                             # Node test runner tests
├── package.json
├── .env.example
├── .gitignore                          # Ignores node_modules, .env, florida.csv, pw-user-data/, screenshots/, dist/, etc.
├── README.md
├── API_SPECIFICATION.md
├── QUICK_START.md
├── DEPLOYMENT_GUIDE.md
├── MIGRATION_GUIDE.md
└── TROUBLESHOOTING.md
```

Local artifacts created at runtime (ignored by git): **`pw-user-data/`** (if you point Playwright user data there), **`screenshots/`**, **`florida.csv`**, **`businesses_data.csv`** (API output), **`dist/`** if you run a bundler build.

---

## Key implementation notes

- **`crawlBusinessDetails(businessName)`** (in `app.js`): launches Chromium, runs the by-name search, opens each result’s detail page, collects fields, returns an array of objects.  
- **`storeBusinessDataInCSV`**: appends rows to `businesses_data.csv` with CSV escaping.  
- Batch full scraper merges existing output rows so reruns do not wipe prior detail columns.  
- SunBiz markup and anti-bot behavior can change; failures often show up as timeouts or empty selectors—see **TROUBLESHOOTING.md** and adjust `config.js` if the site structure shifts.  

## Legal and etiquette

Use this software in line with SunBiz **terms of service** and applicable law. Prefer reasonable request spacing (`--delayMs`) for batch jobs.

## License

MIT
