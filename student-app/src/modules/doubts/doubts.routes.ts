import { Router } from 'express';
import { doubtsController } from './doubts.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { aiRateLimiter } from '../../middleware/rateLimit.middleware';

const router = Router();

/**
 * Doubts Routes
 * Base path: /api/v1/student/doubts
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Get tips for asking better questions
router.get('/tips', doubtsController.getTips.bind(doubtsController));

// Get remaining AI tokens
router.get('/remaining', doubtsController.getRemainingTokens.bind(doubtsController));

// Get usage statistics
router.get('/stats', doubtsController.getUsageStats.bind(doubtsController));

// Get doubt history
router.get('/history', doubtsController.getHistory.bind(doubtsController));

// Ask a doubt (with AI rate limiting)
router.post(
  '/',
  aiRateLimiter,
  doubtsController.askDoubt.bind(doubtsController)
);

export default router;
