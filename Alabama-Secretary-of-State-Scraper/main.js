import { ChromeBrowser } from './Utils/browserUtils.js';
import { businessCsvSaver } from './Utils/csvSaver.js';
import { directoryCreator } from './Utils/directoryCreator.js';
import { logger } from './Utils/logger.js';
import { baseUrl, url } from './constants.js';

// Main scraping function
async function main() {
  let browser = new ChromeBrowser();
  
  try {
    // Initialize browser
    await browser.initialize();
    
    // Verify browser driver is ready
    if (!browser.driver) {
      throw new Error('Browser initialization failed: driver is null');
    }
    logger.info('Browser initialized');
    
    // Navigate to main URL
    if (!browser.driver || !browser.driver.goto) {
      throw new Error('Browser driver is not properly initialized');
    }
    await browser.getUrl(url);
    logger.info(`Navigated to ${url}`);
    
    // Wait for page to fully load
    await new Promise(resolve => setTimeout(resolve, 8000));
    logger.info('Page load wait completed');
    
    // Click search button
    logger.info('Clicking search button...');
    if (!browser.driver || !browser.driver.evaluate) {
      throw new Error('Browser driver lost connection');
    }
    await browser.driver.evaluate(() => {
      const selector = '.js-view-dom-id-ebf276740bf00a58475dfaf81711812ba4f5cc9d3d3f63ff74a6741de816a3d9 > div:nth-child(1) > form:nth-child(4) > div:nth-child(6) > input:nth-child(1)';
      const element = document.querySelector(selector);
      if (!element) {
        throw new Error('Search button not found on landing page');
      }
      element.click();
    });
    await browser.driver.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 });
    
    // Initialize data structures
    let temp = [];
    let result = {};
    let page = 1;
    let uniqueId = 1;
    let nextLink = null;
    
    /**
     * Get list of business links from current page
     */
    async function getBusinessRows() {
      const $ = await browser.getCurrentSoup();
      const section = $('tbody');
      const rows = section.find('tr');
      const records = [];
      
      rows.each((index, row) => {
        const cells = $(row).find('td');
        
        if (cells.length === 5) {
          const idAnchor = $(cells[0]).find('a');
          const href = idAnchor.attr('href');

          // Only include entity rows; skip pagination row
          if (!href || !href.includes('/cgi/corpdetail.mbr/detail')) {
            return;
          }

          records.push({
            'Entity ID': idAnchor.text().trim(),
            'Entity Name': $(cells[1]).text().trim(),
            'City': $(cells[2]).text().trim(),
            'Type': $(cells[3]).text().trim(),
            'Status': $(cells[4]).text().trim(),
            'Detail Link': href.startsWith('http') ? href : `${baseUrl}${href}`
          });
        }
      });
      
      return records;
    }
    
    /**
     * Get next page link from current page
     */
    async function getNextLink() {
      const $ = await browser.getCurrentSoup();
      const section = $('tbody');
      const rows = section.find('tr');
      let nextPageLink = null;
      
      rows.each((index, row) => {
        const cells = $(row).find('td');
        
        if (cells.length === 1) {
          // Extract next page link
          const links = $(cells[0]).find('a');
          if (links.length > 0) {
            const nextLinkElement = links
              .toArray()
              .map((item) => $(item))
              .find((item) => item.text().trim().startsWith('Next'));

            if (nextLinkElement && nextLinkElement.attr('href')) {
              const href = nextLinkElement.attr('href');
              nextPageLink = href.startsWith('http') ? href : `${baseUrl}/cgi/corpname.mbr/${href}`;
            }
          }
        }
      });
      
      return nextPageLink;
    }
    
    // Pagination loop
    while (true) {
      try {
        logger.info(`Page: (${page})`);
        
        // Get all listing rows and next page URL while on current page
        const businessRows = await getBusinessRows();
        const nextPageLink = await getNextLink();
        logger.info(`Found ${businessRows.length} businesses on page ${page}`);
        temp.push(...businessRows);
        
        // Move to next listing page after processing details
        nextLink = nextPageLink;
        
        if (!nextLink) {
          logger.info('Reached last page, stopping pagination');
          break;
        }
        
        // Navigate to next page
        await browser.getUrl(nextLink);
        await new Promise(resolve => setTimeout(resolve, 3000)); // Wait for page to load
        page++;
        
      } catch (error) {
        logger.error(`Error during pagination: ${error.message}`);
        break;
      }
    }
    
    logger.info(`Extracted data for ${temp.length} businesses`);
    
    // Convert array to object with IDs
    for (const item of temp) {
      result[uniqueId] = item;
      uniqueId++;
    }
    
    // Save report
    logger.info('Creating output directory...');
    const createdDirectory = directoryCreator('../csv_files/');
    logger.info('Saving data to CSV...');
    await businessCsvSaver(result, createdDirectory + 'Government_entities.csv');
    
    logger.info('Scraping completed successfully');
    
  } catch (error) {
    logger.error(`Fatal error: ${error.message}`);
  } finally {
    // Close browser
    try {
      await browser.closeDriver();
      logger.info('Browser closed');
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
