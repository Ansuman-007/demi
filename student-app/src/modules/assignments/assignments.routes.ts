import { Router } from 'express';
import { assignmentsController } from './assignments.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { rateLimiter } from '../../middleware/rateLimit.middleware';

const router = Router();

/**
 * Assignment Routes
 * Base path: /api/v1/student/assignments
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Get upcoming assignments
router.get('/upcoming', assignmentsController.getUpcomingAssignments.bind(assignmentsController));

// Get overdue assignments
router.get('/overdue', assignmentsController.getOverdueAssignments.bind(assignmentsController));

// Get paginated list of assignments
router.get('/', assignmentsController.getAssignments.bind(assignmentsController));

// Get assignment details
router.get('/:id', assignmentsController.getAssignmentDetail.bind(assignmentsController));

// Submit assignment (with rate limiting)
router.post(
  '/:id/submit',
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 30, keyPrefix: 'submit' }), // 30 submissions per hour
  assignmentsController.submitAssignment.bind(assignmentsController)
);

// Get submission history
router.get('/history/submissions', assignmentsController.getSubmissionHistory.bind(assignmentsController));

export default router;
