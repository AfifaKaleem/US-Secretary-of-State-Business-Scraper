# Alabama Secretary of State Scraper - JavaScript Version

A web scraping application built with Node.js to extract business entity data from the Alabama Secretary of State website.

## Overview

This is a complete JavaScript conversion of the Python Alabama Secretary of State Scraper. It automates the extraction of business information from the Alabama Secretary of State's website and saves the data to CSV format.

## Features

- Automated web scraping using Puppeteer
- HTML parsing with Cheerio
- Structured logging with Winston
- CSV data export
- Error handling and recovery
- Pagination support

## Installation

1. Make sure you have Node.js (v16 or higher) installed
2. Install dependencies:

```bash
npm install
```

## Project Structure

```
JavaScript-Scraper/
├── main.js                      # Main scraping logic
├── constants.js                 # Configuration constants
├── package.json                 # Project dependencies
├── README.md                    # This file
└── Utils/
    ├── logger.js               # Winston logging configuration
    ├── getTime.js              # Time formatting utility
    ├── directoryCreator.js     # Directory creation utility
    ├── browserUtils.js         # Browser automation classes
    └── csvSaver.js             # CSV export functionality
```

## Configuration

Edit `constants.js` to modify:
- `baseUrl`: Base URL for the Alabama Secretary of State website
- `url`: Starting URL for scraping
- `profilePath`: Browser profile path (if needed)

## Usage

Run the scraper:

```bash
npm start
```

Or with watch mode (auto-restarts on changes):

```bash
npm run dev
```

## Output

The scraper creates:
- `../csv_files/Government_entities.csv`: Extracted business data
- `../logs/YYYY-MM-DD_HH-MM.log`: Application logs

## Data Extracted

The scraper extracts the following information for each business entity:
- Entity ID Number
- Entity Type
- Principal Address
- Principal Mailing Address
- Status
- Place of Formation
- Registered Agent Name
- Registered Office Street Address
- Registered Office Mailing Address
- Nature of Business
- Link to entity details

## Dependencies

- **puppeteer**: Browser automation
- **cheerio**: HTML parsing (BeautifulSoup equivalent)
- **csv-writer**: CSV file generation
- **winston**: Logging framework
- **moment**: Date/time utilities (optional)

## Logging

Logs are output to:
1. **Console**: Info and debug level messages
2. **File**: Warning and error level messages in `../logs/`

## Error Handling

The scraper includes error handling for:
- Network requests
- Page loading
- Data extraction
- File operations

## Notes

- The scraper includes deliberate delays to avoid overwhelming the server
- Some CSS selectors may need updating if the website structure changes
- Firefox support may require additional setup; Chrome is the default fallback

## Conversion Notes

This is a direct conversion from Python to JavaScript:
- `selenium` → `puppeteer`
- `BeautifulSoup` → `cheerio`
- `pandas` → `csv-writer`
- `logging` → `winston`
- `time.sleep()` → `setTimeout()` with `Promise`
- `os` module → `fs` module

## License

ISC
