const fs = require('fs-extra');
const path = require('path');
const csv = require('csv-parser');

/**
 * Load companies from a CSV file.
 * Expects first column to be company name.
 */
async function loadCompaniesFromCSV(filePath) {
  return new Promise((resolve, reject) => {
    const companies = [];
    
    if (!fs.existsSync(filePath)) {
      reject(new Error(`File not found: ${filePath}`));
      return;
    }
    
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
        // Get the first column value (company name)
        const firstKey = Object.keys(row)[0];
        const companyName = row[firstKey];
        
        if (companyName && companyName.trim()) {
          companies.push(companyName.trim());
        }
      })
      .on('end', () => {
        console.log(`Loaded ${companies.length} companies from ${path.basename(filePath)}`);
        resolve(companies);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
}

/**
 * Load companies from a TXT file (one name per line).
 */
async function loadCompaniesFromTXT(filePath) {
  if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
  const raw = await fs.readFile(filePath, 'utf8');
  const companies = raw
    .split(/\r?\n/g)
    .map(s => s.trim())
    .filter(Boolean);
  console.log(`Loaded ${companies.length} companies from ${path.basename(filePath)}`);
  return companies;
}

/**
 * Load companies from multiple CSV files
 * @param {string[]} filePaths - Array of CSV file paths
 * @returns {Promise<string[]>} Combined array of company names
 */
async function loadCompaniesFromMultipleSources(filePaths) {
  const allCompanies = [];
  
  for (const filePath of filePaths) {
    try {
      const companies = await loadCompaniesFromCSV(filePath);
      allCompanies.push(...companies);
    } catch (error) {
      console.warn(`Failed to load from ${filePath}: ${error.message}`);
    }
  }
  
  // Remove duplicates
  return [...new Set(allCompanies)];
}

/**
 * Load companies from a JSON file
 * @param {string} filePath - Path to JSON file
 * @returns {Promise<string[]>} Array of company names
 */
async function loadCompaniesFromJSON(filePath) {
  try {
    const data = await fs.readJSON(filePath);
    
    // Handle different JSON structures
    if (Array.isArray(data)) {
      return data.map(item => {
        if (typeof item === 'string') return item;
        if (item.name) return item.name;
        if (item.companyName) return item.companyName;
        return Object.values(item)[0];
      }).filter(name => name && name.trim());
    }
    
    return [];
  } catch (error) {
    throw new Error(`Failed to load from JSON ${filePath}: ${error.message}`);
  }
}

async function loadCompaniesFromDirectory(dirPath) {
  if (!fs.existsSync(dirPath)) throw new Error(`Directory not found: ${dirPath}`);
  const stat = await fs.stat(dirPath);
  if (!stat.isDirectory()) throw new Error(`Not a directory: ${dirPath}`);

  const entries = await fs.readdir(dirPath);
  const files = entries
    .map(name => path.join(dirPath, name))
    .filter(p => {
      const ext = path.extname(p).toLowerCase();
      return ext === '.txt' || ext === '.csv' || ext === '.json';
    });

  if (files.length === 0) {
    throw new Error(`No company files found in ${dirPath} (expected .txt/.csv/.json)`);
  }

  const all = [];
  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.txt') all.push(...await loadCompaniesFromTXT(filePath));
    else if (ext === '.csv') all.push(...await loadCompaniesFromCSV(filePath));
    else if (ext === '.json') all.push(...await loadCompaniesFromJSON(filePath));
  }

  return [...new Set(all.map(s => (typeof s === 'string' ? s.trim() : '')).filter(Boolean))];
}

/**
 * Load companies from a file OR a directory.
 * - Directory: reads all .txt/.csv/.json inside
 * - File: reads based on extension (.txt/.csv/.json)
 */
async function loadCompanies(sourcePath) {
  if (!sourcePath) throw new Error('No companies source provided');
  if (!fs.existsSync(sourcePath)) throw new Error(`File not found: ${sourcePath}`);

  const stat = await fs.stat(sourcePath);
  if (stat.isDirectory()) return loadCompaniesFromDirectory(sourcePath);

  const ext = path.extname(sourcePath).toLowerCase();
  if (ext === '.txt') return loadCompaniesFromTXT(sourcePath);
  if (ext === '.csv') return loadCompaniesFromCSV(sourcePath);
  if (ext === '.json') return loadCompaniesFromJSON(sourcePath);
  throw new Error(`Unsupported file type: ${ext} (use .txt/.csv/.json)`);
}

/**
 * Save companies to a file for reference
 * @param {string[]} companies - Array of company names
 * @param {string} filePath - Path to save file
 * @returns {Promise<void>}
 */
async function saveCompanies(companies, filePath) {
  try {
    await fs.ensureDir(path.dirname(filePath));
    
    if (filePath.endsWith('.json')) {
      await fs.writeJSON(filePath, companies, { spaces: 2 });
    } else {
      // Save as CSV
      const csvContent = 'company_name\n' + companies.map(c => `"${c}"`).join('\n');
      await fs.writeFile(filePath, csvContent, 'utf-8');
    }
  } catch (error) {
    throw new Error(`Failed to save companies: ${error.message}`);
  }
}

module.exports = {
  loadCompanies,
  loadCompaniesFromMultipleSources,
  loadCompaniesFromJSON,
  loadCompaniesFromCSV,
  loadCompaniesFromTXT,
  loadCompaniesFromDirectory,
  saveCompanies
};
