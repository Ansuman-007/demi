import { Router } from 'express';
import { authController } from './auth.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { rateLimiter } from '../../middleware/rateLimit.middleware';

const router = Router();

/**
 * Authentication Routes
 * Base path: /api/v1/auth
 */

// Public routes
router.post(
  '/login',
  rateLimiter({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: 'login' }), // 10 attempts per 15 min
  authController.login.bind(authController)
);

router.post(
  '/refresh',
  rateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'refresh' }),
  authController.refresh.bind(authController)
);

// Protected routes
router.post(
  '/logout',
  authenticate,
  authController.logout.bind(authController)
);

router.post(
  '/change-password',
  authenticate,
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 5, keyPrefix: 'password' }), // 5 attempts per hour
  authController.changePassword.bind(authController)
);

router.get(
  '/me',
  authenticate,
  authController.me.bind(authController)
);

export default router;
