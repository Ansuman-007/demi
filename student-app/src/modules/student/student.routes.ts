import { Router } from 'express';
import { studentController } from './student.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router = Router();

/**
 * Student Routes
 * Base path: /api/v1/student
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Profile routes
router.get('/profile', studentController.getProfile.bind(studentController));
router.get('/profile/detailed', studentController.getDetailedProfile.bind(studentController));
router.patch('/profile', studentController.updateProfile.bind(studentController));

// Dashboard
router.get('/dashboard', studentController.getDashboard.bind(studentController));

// Academic info
router.get('/subjects', studentController.getSubjects.bind(studentController));
router.get('/classmates', studentController.getClassmates.bind(studentController));

export default router;
