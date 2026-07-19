import { createObjectCsvWriter } from 'csv-writer';
import { logger } from './logger.js';

/**
 * Normalize business data for CSV export
 * @param {Object} data - Raw data object
 * @returns {Array} Array of normalized rows
 */
function businessDataNormalizer(data) {
  const processedData = [];
  
  for (const [key, value] of Object.entries(data)) {
    const row = {
      'Id': key,
      'Entity ID': value['Entity ID'] || '',
      'Entity Name': value['Entity Name'] || '',
      'City': value['City'] || '',
      'Type': value['Type'] || '',
      'Status': value['Status'] || '',
      'Detail Link': value['Detail Link'] || ''
    };
    processedData.push(row);
  }
  
  return processedData;
}

/**
 * Save business data to CSV file
 * @param {Object} data - Data object to save
 * @param {string} filePath - Path where CSV should be saved
 */
async function businessCsvSaver(data, filePath) {
  try {
    const preProcessedData = businessDataNormalizer(data);
    
    const headers = [
      { id: 'Id', title: 'Id' },
      { id: 'Entity ID', title: 'Entity ID' },
      { id: 'Entity Name', title: 'Entity Name' },
      { id: 'City', title: 'City' },
      { id: 'Type', title: 'Type' },
      { id: 'Status', title: 'Status' },
      { id: 'Detail Link', title: 'Detail Link' }
    ];
    
    const writer = createObjectCsvWriter({
      path: filePath,
      header: headers
    });
    
    await writer.writeRecords(preProcessedData);
    logger.warn(`Item's File saved to ${filePath}`);
  } catch (error) {
    logger.error(`Failed to save CSV: ${error.message}`);
  }
}

export { businessDataNormalizer, businessCsvSaver };
