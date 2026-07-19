import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { logger } from './logger.js';

/**
 * Download file from URL using HTTP request
 * @param {string} url - URL to download from
 * @param {string} outputPath - Path where to save the file
 * @returns {Promise<boolean>} True if successful
 */
async function downloadFileViaHttp(url, outputPath) {
  return new Promise((resolve) => {
    try {
      const protocol = url.startsWith('https') ? https : http;
      
      const file = fs.createWriteStream(outputPath);
      
      protocol.get(url, { 
        timeout: 30000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      }, (response) => {
        // Check for redirects (3xx status codes)
        if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
          file.destroy();
          fs.unlink(outputPath, () => {}); // Clean up partial file
          // Recursively follow redirect
          downloadFileViaHttp(response.headers.location, outputPath).then(resolve);
          return;
        }
        
        if (response.statusCode !== 200) {
          file.destroy();
          fs.unlink(outputPath, () => {});
          logger.warn(`HTTP ${response.statusCode} for ${url}`);
          resolve(false);
          return;
        }
        
        response.pipe(file);
        
        file.on('finish', () => {
          file.close();
          logger.info(`Downloaded: ${path.basename(outputPath)}`);
          resolve(true);
        });
      }).on('error', (err) => {
        file.destroy();
        fs.unlink(outputPath, () => {});
        logger.error(`Download error: ${err.message}`);
        resolve(false);
      });
      
    } catch (error) {
      logger.error(`Failed to download: ${error.message}`);
      resolve(false);
    }
  });
}

export { downloadFileViaHttp };
