const fs = require('fs-extra');
const path = require('path');
const config = require('./config');

class Logger {
  constructor() {
    this.logsDir = config.logsDir;
    this.logFile = path.join(this.logsDir, `scraper-${new Date().toISOString().slice(0, 10)}.log`);
    fs.ensureDirSync(this.logsDir);
  }

  async write(level, message) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${level}] ${message}`;
    
    console.log(logMessage);
    
    try {
      await fs.appendFile(this.logFile, logMessage + '\n', 'utf-8');
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
  }

  info(message) {
    this.write('INFO', message);
  }

  error(message) {
    this.write('ERROR', message);
  }

  warn(message) {
    this.write('WARN', message);
  }

  debug(message) {
    if (config.logLevel === 'debug') {
      this.write('DEBUG', message);
    }
  }
}

module.exports = Logger;
