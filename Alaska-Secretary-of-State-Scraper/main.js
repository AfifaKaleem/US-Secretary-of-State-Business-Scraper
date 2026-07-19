import { ChromeBrowser } from './Utils/browserUtils.js';
import { logger } from './Utils/logger.js';
import { baseUrl, url } from './constants.js';
import { downloadFileViaHttp } from './Utils/downloadManager.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Define download folders
const downloadFolder = path.join(__dirname, '../alaska');
const tempDownloadFolder = path.join(__dirname, '../temp_downloads');

// List of download endpoints and their expected filenames
const downloadLinks = [
  { name: 'Corporations Download', path: '/cbp/main/DbDownload/CorporationsDownload', filename: 'Corporations.csv' },
  { name: 'Officials Download', path: '/cbp/main/DbDownload/OfficialsDownload', filename: 'Officials.csv' },
  { name: 'Agents Download', path: '/cbp/main/DbDownload/AgentsDownload', filename: 'Agents.csv' },
  { name: 'Trademark Download', path: '/cbp/main/DbDownload/TrademarkDownload', filename: 'Trademark.csv' },
  { name: 'Business License Download', path: '/cbp/main/DbDownload/BusinessLicenseDownload', filename: 'BusinessLicense.csv' },
  { name: 'Endorsement Download', path: '/cbp/main/DbDownload/EndorsementDownload', filename: 'Endorsement.csv' },
  { name: 'Naics Download', path: '/cbp/main/DbDownload/NaicsDownload', filename: 'Naics.csv' },
  { name: 'Professional License Download', path: '/cbp/main/DbDownload/ProfessionalLicenseDownload', filename: 'ProfessionalLicense.csv' },
  { name: 'Guide Use Area Download', path: '/cbp/main/DbDownload/GuideUseAreaDownload', filename: 'GuideUseArea.csv' }
];

/**
 * Create folder if it doesn't exist
 */
function ensureFolder(folderPath) {
  if (!existsSync(folderPath)) {
    mkdirSync(folderPath, { recursive: true });
    logger.info(`Created folder: ${folderPath}`);
  }
}

/**
 * Download file from Alaska commerce website
 */
async function downloadDataFile(browser, downloadLink) {
  try {
    const downloadUrl = baseUrl + downloadLink.path;
    const outputPath = path.join(downloadFolder, downloadLink.filename);
    
    logger.info(`Downloading: ${downloadLink.name}`);
    logger.info(`URL: ${downloadUrl}`);
    
    // First, navigate to the page to see what it contains
    try {
      await browser.getUrl(downloadUrl);
      // Wait for page load
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Try to evaluate if there's a download link or action we need to trigger
      const pageContent = await browser.driver.evaluate(() => {
        // Look for download links, buttons, or iframe src
        const downloadBtn = document.querySelector('a[href*="download"], button[onclick*="download"]');
        const iframe = document.querySelector('iframe');
        return {
          hasDownloadBtn: !!downloadBtn,
          iframeSrc: iframe ? iframe.src : null,
          pageUrl: window.location.href
        };
      });
      
      logger.info(`Page analysis: ${JSON.stringify(pageContent)}`);
    } catch (navError) {
      logger.warn(`Navigation failed, trying direct HTTP download: ${navError.message}`);
    }
    
    // Try direct HTTP download
    const success = await downloadFileViaHttp(downloadUrl, outputPath);
    
    if (success) {
      logger.info(`Successfully saved to: ${outputPath}`);
      return true;
    } else {
      // Try alternate download endpoint (some sites use /Export or /Download suffix)
      const altUrls = [
        downloadUrl + '/Export',
        downloadUrl + '/Download',
        downloadUrl + '?format=csv'
      ];
      
      for (const altUrl of altUrls) {
        logger.info(`Trying alternate URL: ${altUrl}`);
        const altSuccess = await downloadFileViaHttp(altUrl, outputPath);
        if (altSuccess) {
          logger.info(`Successfully saved to: ${outputPath}`);
          return true;
        }
      }
      
      return false;
    }
    
  } catch (error) {
    logger.error(`Failed to download ${downloadLink.name}: ${error.message}`);
    return false;
  }
}

/**
 * Main scraping function for Alaska data downloads
 */
async function main() {
  let browser = new ChromeBrowser();
  
  try {
    // Ensure download folders exist
    ensureFolder(downloadFolder);
    ensureFolder(tempDownloadFolder);
    
    // Initialize browser
    logger.info('Initializing browser...');
    await browser.initialize();
    
    // Verify browser driver is ready
    if (!browser.driver) {
      throw new Error('Browser initialization failed: driver is null');
    }
    logger.info('Browser initialized successfully');
    
    // Navigate to main page first to verify connectivity
    logger.info(`Navigating to main page: ${baseUrl}`);
    await browser.getUrl(baseUrl);
    logger.info('Main page loaded');
    
    // Wait for page to load
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Get page title to verify navigation
    const pageTitle = await browser.driver.evaluate(() => {
      return document.title;
    });
    logger.info(`Page title: ${pageTitle}`);
    
    // Download each file
    logger.info(`\nStarting downloads for ${downloadLinks.length} files...`);
    let successCount = 0;
    let failureCount = 0;
    
    for (const link of downloadLinks) {
      logger.info(`\n--- Processing: ${link.name} ---`);
      
      const success = await downloadDataFile(browser, link);
      if (success) {
        successCount++;
      } else {
        failureCount++;
      }
      
      // Wait between downloads to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    logger.warn(`\n========== DOWNLOAD SUMMARY ==========`);
    logger.warn(`Total downloads attempted: ${downloadLinks.length}`);
    logger.warn(`Successful: ${successCount}`);
    logger.warn(`Failed: ${failureCount}`);
    logger.warn(`Download folder: ${downloadFolder}`);
    logger.warn(`Files saved to: ${downloadFolder}`);
    logger.warn(`=====================================\n`);
    
    logger.info('Data download automation completed');
    
  } catch (error) {
    logger.error(`Fatal error: ${error.message}`);
    logger.error(`Error stack: ${error.stack}`);
  } finally {
    // Close browser
    try {
      await browser.closeDriver();
      logger.info('Browser closed successfully');
    } catch (e) {
      logger.error(`Error closing browser: ${e.message}`);
    }
  }
}

// Run main function
main().catch(error => {
  logger.error(`Unhandled error: ${error.message}`);
  process.exit(1);
});
