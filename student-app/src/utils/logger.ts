import winston from 'winston';
import path from 'path';
import { config } from '../config';

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
    return `[${timestamp}] ${level}: ${message} ${metaStr}`;
  })
);

// Custom format for file output
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.json()
);

// Define transports
const transports: winston.transport[] = [
  new winston.transports.Console({
    format: consoleFormat,
  }),
];

// Add file transports in production
if (config.isProduction) {
  transports.push(
    new winston.transports.File({
      filename: path.join(config.logging.filePath, 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(config.logging.filePath, 'combined.log'),
      format: fileFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 10,
    })
  );
}

// Create the logger instance
export const logger = winston.createLogger({
  level: config.logging.level,
  defaultMeta: { service: 'student-app' },
  transports,
  exitOnError: false,
});

// Stream for Morgan HTTP logging
export const httpLogStream = {
  write: (message: string) => {
    logger.http(message.trim());
  },
};

// Utility functions for structured logging
export const logRequest = (requestId: string, method: string, path: string, meta?: object) => {
  logger.http('Incoming request', { requestId, method, path, ...meta });
};

export const logResponse = (
  requestId: string,
  statusCode: number,
  duration: number,
  meta?: object
) => {
  const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'http';
  logger.log(level, 'Response sent', { requestId, statusCode, duration, ...meta });
};

export const logError = (error: Error, context?: object) => {
  logger.error(error.message, {
    stack: error.stack,
    name: error.name,
    ...context,
  });
};

export const logAudit = (
  action: string,
  userId: string,
  schoolId: string,
  details?: object
) => {
  logger.info('Audit log', {
    type: 'audit',
    action,
    userId,
    schoolId,
    ...details,
  });
};

export const logSecurity = (event: string, details: object) => {
  logger.warn('Security event', {
    type: 'security',
    event,
    ...details,
  });
};

export default logger;
