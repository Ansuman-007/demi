import { Router } from 'express';
import { attendanceController } from './attendance.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router = Router();

/**
 * Attendance Routes
 * Base path: /api/v1/student/attendance
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Get paginated attendance records
router.get('/', attendanceController.getAttendance.bind(attendanceController));

// Get today's attendance
router.get('/today', attendanceController.getTodayAttendance.bind(attendanceController));

// Get weekly attendance
router.get('/weekly', attendanceController.getWeeklyAttendance.bind(attendanceController));

// Get monthly attendance with summary
router.get('/monthly', attendanceController.getMonthlyAttendance.bind(attendanceController));

// Get attendance summary for date range
router.get('/summary', attendanceController.getAttendanceSummary.bind(attendanceController));

// Get year-to-date summary
router.get('/year-to-date', attendanceController.getYearToDateSummary.bind(attendanceController));

// Get attendance streak
router.get('/streak', attendanceController.getStreak.bind(attendanceController));

export default router;
