import { Request, Response, NextFunction } from 'express';
import rateLimit, { Options } from 'express-rate-limit';
import { RateLimitError } from '../utils/errors';
import { config } from '../config';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';

interface RateLimitOptions {
  windowMs?: number;
  max?: number;
  keyPrefix?: string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  message?: string;
}

/**
 * Create a rate limiter middleware with custom options
 */
export function rateLimiter(options: RateLimitOptions = {}) {
  const {
    windowMs = config.rateLimit.windowMs,
    max = config.rateLimit.maxRequests,
    keyPrefix = 'global',
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    message = 'Too many requests, please try again later.',
  } = options;

  const limiterOptions: Partial<Options> = {
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    skipFailedRequests,

    // Custom key generator - use IP and optional user ID
    keyGenerator: (req: AuthenticatedRequest) => {
      const userId = req.user?.id || 'anonymous';
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      return `${keyPrefix}:${userId}:${ip}`;
    },

    // Custom handler for rate limit exceeded
    handler: (req: Request, _res: Response, next: NextFunction) => {
      logger.warn('Rate limit exceeded', {
        ip: req.ip,
        path: req.path,
        keyPrefix,
      });
      next(new RateLimitError(message));
    },

    // Skip rate limiting for certain conditions
    skip: (_req: Request) => {
      // Skip in test environment
      if (config.env === 'test') {
        return true;
      }
      return false;
    },
  };

  return rateLimit(limiterOptions);
}

/**
 * AI-specific rate limiter with stricter limits
 */
export const aiRateLimiter = rateLimiter({
  windowMs: config.rateLimit.ai.windowMs,
  max: config.rateLimit.ai.maxRequests,
  keyPrefix: 'ai',
  message: 'AI request limit exceeded. Please wait before asking more questions.',
});

/**
 * Login rate limiter
 */
export const loginRateLimiter = rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  keyPrefix: 'login',
  skipSuccessfulRequests: true, // Only count failed attempts
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

/**
 * File upload rate limiter
 */
export const uploadRateLimiter = rateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  keyPrefix: 'upload',
  message: 'Too many file uploads. Please try again later.',
});

/**
 * Global rate limiter for all routes
 */
export const globalRateLimiter = rateLimiter({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  keyPrefix: 'global',
});

/**
 * Sliding window rate limiter using Redis (for more accurate limiting)
 * This is a placeholder - implementation would require Redis connection
 */
export class RedisRateLimiter {
  private windowMs: number;
  private maxRequests: number;
  private keyPrefix: string;

  constructor(options: RateLimitOptions = {}) {
    this.windowMs = options.windowMs || config.rateLimit.windowMs;
    this.maxRequests = options.max || config.rateLimit.maxRequests;
    this.keyPrefix = options.keyPrefix || 'ratelimit';
  }

  middleware() {
    return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      try {
        // For now, use memory-based rate limiting
        // In production, this would use Redis INCR with TTL
        const key = this.getKey(req);

        // Placeholder: In production, check Redis
        // const count = await redis.incr(key);
        // if (count === 1) {
        //   await redis.pexpire(key, this.windowMs);
        // }
        // if (count > this.maxRequests) {
        //   throw new RateLimitError();
        // }

        logger.debug('Rate limit check', { key, prefix: this.keyPrefix });
        next();
      } catch (error) {
        next(error);
      }
    };
  }

  private getKey(req: AuthenticatedRequest): string {
    const userId = req.user?.id || 'anonymous';
    const ip = req.ip || 'unknown';
    return `${this.keyPrefix}:${userId}:${ip}`;
  }
}

export default {
  rateLimiter,
  aiRateLimiter,
  loginRateLimiter,
  uploadRateLimiter,
  globalRateLimiter,
  RedisRateLimiter,
};
