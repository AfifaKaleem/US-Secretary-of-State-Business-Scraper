import fs from 'fs';
import path from 'path';

/**
 * Create directory if it doesn't exist
 * @param {string} newDirectoryPath - Path to directory to create
 * @returns {string} The directory path
 */
function directoryCreator(newDirectoryPath) {
  if (!fs.existsSync(newDirectoryPath)) {
    fs.mkdirSync(newDirectoryPath, { recursive: true });
    console.log(`Directory '${newDirectoryPath}' created.`);
  } else {
    console.log(`Directory '${newDirectoryPath}' already exists.`);
  }
  
  return newDirectoryPath;
}

export { directoryCreator };
