/**
 * Batch Processing Script
 * Processes large company lists in smaller batches
 * Useful for processing hundreds or thousands of companies
 * 
 * Usage:
 * node batch-processor.js --total 500 --batchSize 50
 * 
 * This will process 500 companies in batches of 50
 */

const path = require('path');
const fs = require('fs-extra');
const { spawn } = require('child_process');
const Logger = require('./logger');

const logger = new Logger();

class BatchProcessor {
  constructor(totalCompanies, batchSize = 50) {
    this.totalCompanies = totalCompanies;
    this.batchSize = batchSize;
    this.batches = Math.ceil(totalCompanies / batchSize);
    this.results = [];
  }

  async processBatch(batchNumber, startIndex) {
    return new Promise((resolve, reject) => {
      logger.info(`Starting batch ${batchNumber}/${this.batches}`);
      
      const child = spawn('node', [
        'scraper.js',
        '--start', startIndex.toString(),
        '--limit', this.batchSize.toString()
      ]);

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
        console.log(data.toString());
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
        console.error(data.toString());
      });

      child.on('close', (code) => {
        if (code === 0) {
          logger.info(`Batch ${batchNumber} completed successfully`);
          resolve({ batchNumber, success: true, startIndex });
        } else {
          logger.error(`Batch ${batchNumber} failed with code ${code}`);
          resolve({ batchNumber, success: false, startIndex, error: stderr });
        }
      });

      child.on('error', (error) => {
        logger.error(`Batch ${batchNumber} error: ${error.message}`);
        reject(error);
      });
    });
  }

  async processAllBatches() {
    logger.info(`Processing ${this.totalCompanies} companies in ${this.batches} batches of ${this.batchSize}`);
    
    for (let i = 0; i < this.batches; i++) {
      const startIndex = i * this.batchSize;
      const result = await this.processBatch(i + 1, startIndex);
      this.results.push(result);
      
      // Wait between batches
      if (i < this.batches - 1) {
        logger.info(`Waiting 30 seconds before next batch...`);
        await this.delay(30000);
      }
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async saveBatchResults() {
    const outputDir = path.join(__dirname, 'output', 'batch-results');
    await fs.ensureDir(outputDir);
    
    const resultsPath = path.join(outputDir, `batch-summary-${new Date().toISOString().slice(0, 10)}.json`);
    await fs.writeJSON(resultsPath, {
      totalBatches: this.batches,
      batchSize: this.batchSize,
      totalCompanies: this.totalCompanies,
      results: this.results,
      completedAt: new Date().toISOString()
    }, { spaces: 2 });
    
    logger.info(`Batch results saved to ${resultsPath}`);
  }

  printSummary() {
    const successful = this.results.filter(r => r.success).length;
    const failed = this.results.filter(r => !r.success).length;
    
    console.log('\n');
    console.log('='.repeat(60));
    console.log('BATCH PROCESSING SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Batches: ${this.batches}`);
    console.log(`Successful: ${successful}`);
    console.log(`Failed: ${failed}`);
    console.log(`Success Rate: ${((successful / this.batches) * 100).toFixed(2)}%`);
    console.log('='.repeat(60));
    console.log('\n');
  }
}

async function main() {
  const args = process.argv.slice(2);
  let totalCompanies = 100;
  let batchSize = 50;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--total') totalCompanies = parseInt(args[i + 1]);
    if (args[i] === '--batchSize') batchSize = parseInt(args[i + 1]);
  }

  const processor = new BatchProcessor(totalCompanies, batchSize);
  
  try {
    await processor.processAllBatches();
    await processor.saveBatchResults();
    processor.printSummary();
  } catch (error) {
    logger.error('Batch processing failed: ' + error.message);
    processor.printSummary();
  }
}

main().catch(console.error);

module.exports = BatchProcessor;
