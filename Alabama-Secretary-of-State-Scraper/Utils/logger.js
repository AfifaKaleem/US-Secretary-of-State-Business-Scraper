import winston from 'winston';
import fs from 'fs';
import path from 'path';
import { getTime } from './getTime.js';

// Create logs directory if it doesn't exist
const logPath = '../logs/';
if (!fs.existsSync(logPath)) {
  fs.mkdirSync(logPath, { recursive: true });
}

// Get current time for log file name
const nowTime = getTime();

// Define log format
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message }) => {
    return `${timestamp}: ${message}`;
  })
);

// Create logger
const logger = winston.createLogger({
  level: 'debug',
  format: logFormat,
  transports: [
    // Console output for all levels
    new winston.transports.Console({
      level: 'debug'
    }),
    // File output for warning and error levels
    new winston.transports.File({
      filename: path.join(logPath, `${nowTime}.log`),
      level: 'warning'
    })
  ]
});

export { logger };
