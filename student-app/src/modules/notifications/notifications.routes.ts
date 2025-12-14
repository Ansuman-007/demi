import { Router } from 'express';
import { notificationsController } from './notifications.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router = Router();

/**
 * Notification Routes
 * Base path: /api/v1/student/notifications
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(authenticate);

// Get unread count
router.get('/unread-count', notificationsController.getUnreadCount.bind(notificationsController));

// Get preferences
router.get('/preferences', notificationsController.getPreferences.bind(notificationsController));

// Mark all as read
router.post('/mark-all-read', notificationsController.markAllAsRead.bind(notificationsController));

// Mark specific as read
router.post('/mark-read', notificationsController.markAsRead.bind(notificationsController));

// Get all notifications
router.get('/', notificationsController.getNotifications.bind(notificationsController));

// Get specific notification
router.get('/:id', notificationsController.getNotification.bind(notificationsController));

// Archive notification
router.delete('/:id', notificationsController.archiveNotification.bind(notificationsController));

export default router;
