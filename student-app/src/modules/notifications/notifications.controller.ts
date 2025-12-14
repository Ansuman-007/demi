import { Response, NextFunction } from 'express';
import { notificationsService } from './notifications.service';
import { AuthenticatedRequest, ApiResponse, NotificationType, NotificationStatus } from '../../types';
import { validate, notificationQuerySchema, markNotificationReadSchema } from '../../utils/validation';

/**
 * Notifications Controller
 * Handles HTTP requests for notification endpoints
 */
export class NotificationsController {
  /**
   * GET /student/notifications
   * Get paginated notifications
   */
  async getNotifications(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{
        page: number;
        limit: number;
        type?: NotificationType;
        status?: NotificationStatus;
      }>(notificationQuerySchema, req.query);

      const result = await notificationsService.getNotifications(req.user.id, options);

      const response: ApiResponse = {
        success: true,
        data: result.data,
        meta: {
          timestamp: new Date().toISOString(),
          pagination: result.pagination,
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /student/notifications/unread-count
   * Get unread notification count
   */
  async getUnreadCount(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const count = await notificationsService.getUnreadCount(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: { unreadCount: count },
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /student/notifications/:id
   * Get a specific notification
   */
  async getNotification(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const notification = await notificationsService.getNotificationById(req.user.id, id);

      if (!notification) {
        const response: ApiResponse = {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Notification not found',
          },
          meta: {
            timestamp: new Date().toISOString(),
          },
        };
        res.status(404).json(response);
        return;
      }

      // Auto-mark as read when viewed
      if (notification.status === 'unread') {
        await notificationsService.markAsRead(req.user.id, [id]);
        notification.status = 'read';
      }

      const response: ApiResponse = {
        success: true,
        data: notification,
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /student/notifications/mark-read
   * Mark specific notifications as read
   */
  async markAsRead(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { notificationIds } = validate<{ notificationIds: string[] }>(
        markNotificationReadSchema,
        req.body
      );

      const updatedCount = await notificationsService.markAsRead(req.user.id, notificationIds);

      const response: ApiResponse = {
        success: true,
        data: {
          message: `${updatedCount} notification(s) marked as read`,
          updatedCount,
        },
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /student/notifications/mark-all-read
   * Mark all notifications as read
   */
  async markAllAsRead(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const updatedCount = await notificationsService.markAllAsRead(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: {
          message: `${updatedCount} notification(s) marked as read`,
          updatedCount,
        },
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /student/notifications/:id
   * Archive a notification
   */
  async archiveNotification(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const success = await notificationsService.archiveNotification(req.user.id, id);

      if (!success) {
        const response: ApiResponse = {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Notification not found',
          },
          meta: {
            timestamp: new Date().toISOString(),
          },
        };
        res.status(404).json(response);
        return;
      }

      const response: ApiResponse = {
        success: true,
        data: { message: 'Notification archived' },
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /student/notifications/preferences
   * Get notification preferences
   */
  async getPreferences(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const preferences = await notificationsService.getPreferences(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: preferences,
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }
}

export const notificationsController = new NotificationsController();
export default notificationsController;
