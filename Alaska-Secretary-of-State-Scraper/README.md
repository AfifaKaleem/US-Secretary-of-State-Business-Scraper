# Alaska Secretary of State Scraper

Web automation script for navigating to the Alaska Secretary of State business entities search page.

## Overview

This scraper uses Puppeteer and Chrome to automate navigation to the Alaska Secretary of State entities search page:
- **Target URL**: https://www.commerce.alaska.gov/cbp/main/search/entities

## Project Structure

```
Alaska-Secretary-of-State-Scraper/
├── main.js                 # Main automation script
├── constants.js            # Configuration constants
├── package.json            # Project dependencies
├── README.md              # This file
└── Utils/
    ├── browserUtils.js    # Browser automation utilities (Puppeteer wrapper)
    ├── csvSaver.js        # CSV export utilities
    ├── directoryCreator.js # Directory management
    ├── logger.js          # Logging configuration (Winston)
    └── getTime.js         # Time formatting utilities
```

## Installation

1. **Install dependencies**:
```bash
npm install
```

This will install:
- `puppeteer` (v24.40.0) - Browser automation
- `cheerio` (v1.0.0-rc.12) - HTML parsing
- `csv-writer` (v1.6.0) - CSV file writing
- `moment` (v2.29.4) - Date/time utilities
- `winston` (v3.11.0) - Logging

## Usage

### Start the scraper:

```bash
npm start
```

Or with file watching (auto-restart on changes):

```bash
npm run dev
```

## What It Does

The script performs the following steps:

1. **Initializes Chrome browser** - Launches Chrome with automation settings
2. **Navigates to search page** - Goes to the Alaska entities search URL
3. **Verifies page load** - Waits for page to fully load and checks the title
4. **Logs results** - Outputs status to console and log files

## Logging

Logs are stored in `../logs/` directory with timestamps:
- Console output: All debug level messages
- File output: Warning and error level messages

Log format: `YYYY-MM-DD_HH-MM.log`

## Configuration

Edit [constants.js](./constants.js) to modify:
- `baseUrl` - Base URL for Alaska commerce site
- `url` - Target search page URL

## Browser Options

The browser is configured with:
- Headless mode disabled (visible window)
- No sandbox mode (for compatibility)
- Maximized window
- 60-second timeout for navigation
- Realistic user agent

## Future Enhancements

This script can be extended to:
- Parse search results
- Extract entity information
- Handle pagination
- Save data to CSV files
- Perform searches with filters

## Troubleshooting

### Chrome Launch Issues

If Chrome fails to launch:
1. Ensure Chrome is installed on your system
2. Set `PUPPETEER_EXECUTABLE_PATH` environment variable to your Chrome binary path
3. The script will retry up to 3 times with exponential backoff

### Network Issues

If pages fail to load:
- Check internet connection
- Verify the target URL is accessible
- Increase timeout values in `constants.js` if needed

### File System Issues

If directory creation fails:
- Ensure write permissions in the script directory
- Check available disk space

## Requirements

- Node.js (v14 or higher)
- Google Chrome or Chromium browser
- ~500MB disk space for Puppeteer dependencies

## License

ISC

## Author

Beladed Marketing Automation
