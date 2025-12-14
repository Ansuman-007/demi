import { Request, Response, NextFunction } from 'express';
import { AppError, isOperationalError } from '../utils/errors';
import { logger, logError } from '../utils/logger';
import { config } from '../config';
import { ApiResponse } from '../types';

/**
 * Global error handling middleware
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Log the error
  logError(err, {
    path: req.path,
    method: req.method,
    ip: req.ip,
  });

  // Default error response
  let statusCode = 500;
  let errorCode = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred';
  let details: unknown = undefined;

  // Handle known operational errors
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    errorCode = err.code;
    message = err.message;
    details = err.details;
  }

  // Handle Joi validation errors
  if (err.name === 'ValidationError' && 'details' in err) {
    statusCode = 422;
    errorCode = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = (err as { details?: unknown }).details;
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    errorCode = 'TOKEN_INVALID';
    message = 'Invalid token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    errorCode = 'TOKEN_EXPIRED';
    message = 'Token has expired';
  }

  // Handle database errors
  if ('code' in err && typeof (err as { code?: string }).code === 'string') {
    const dbCode = (err as { code: string }).code;

    if (dbCode === '23505') {
      // Unique violation
      statusCode = 409;
      errorCode = 'DUPLICATE_ENTRY';
      message = 'A record with this information already exists';
    } else if (dbCode === '23503') {
      // Foreign key violation
      statusCode = 400;
      errorCode = 'INVALID_REFERENCE';
      message = 'Referenced record does not exist';
    } else if (dbCode === '23502') {
      // Not null violation
      statusCode = 400;
      errorCode = 'MISSING_FIELD';
      message = 'Required field is missing';
    }
  }

  // Build response
  const response: ApiResponse = {
    success: false,
    error: {
      code: errorCode,
      message,
      details: config.isProduction ? undefined : details,
    },
    meta: {
      timestamp: new Date().toISOString(),
    },
  };

  // Add stack trace in development
  if (!config.isProduction && err.stack) {
    (response.error as { stack?: string }).stack = err.stack;
  }

  res.status(statusCode).json(response);

  // For non-operational errors, we might want to restart the process
  if (!isOperationalError(err) && config.isProduction) {
    logger.error('Non-operational error detected, process may need restart', {
      error: err.message,
      stack: err.stack,
    });
    // In production, you might want to notify monitoring systems
    // and potentially trigger a graceful restart
  }
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  const response: ApiResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.path} not found`,
    },
    meta: {
      timestamp: new Date().toISOString(),
    },
  };

  res.status(404).json(response);
}

/**
 * Async handler wrapper to catch async errors
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export default {
  errorHandler,
  notFoundHandler,
  asyncHandler,
};
