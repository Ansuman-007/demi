import { Router } from 'express';
import { quizzesController } from './quizzes.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { rateLimiter } from '../../middleware/rateLimit.middleware';

const router = Router();

/**
 * Quiz Routes
 * Base path: /api/v1/student/quizzes
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Get quiz statistics
router.get('/stats', quizzesController.getStats.bind(quizzesController));

// Get available quizzes
router.get('/', quizzesController.getQuizzes.bind(quizzesController));

// Start a quiz
router.post(
  '/:id/start',
  rateLimiter({ windowMs: 60 * 1000, max: 5, keyPrefix: 'quiz-start' }), // 5 starts per minute
  quizzesController.startQuiz.bind(quizzesController)
);

// Submit quiz answers
router.post(
  '/:id/submit',
  rateLimiter({ windowMs: 60 * 1000, max: 10, keyPrefix: 'quiz-submit' }),
  quizzesController.submitQuiz.bind(quizzesController)
);

// Get quiz result
router.get('/:id/result', quizzesController.getQuizResult.bind(quizzesController));

export default router;
