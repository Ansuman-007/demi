import { query } from '../../database/connection';
import { logger } from '../../utils/logger';
import {
  NotificationItem,
  NotificationType,
  NotificationStatus,
  PaginatedResponse,
  PaginationParams,
} from '../../types';

interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  status: NotificationStatus;
  reference_id: string | null;
  reference_type: string | null;
  created_at: Date;
  read_at: Date | null;
}

/**
 * Notifications Service
 * Handles student notifications
 */
export class NotificationsService {
  /**
   * Get notifications for a student
   */
  async getNotifications(
    studentId: string,
    options: PaginationParams & { type?: NotificationType; status?: NotificationStatus }
  ): Promise<PaginatedResponse<NotificationItem>> {
    const { page = 1, limit = 20, type, status } = options;
    const offset = (page - 1) * limit;

    const conditions: string[] = ['student_id = $1'];
    const params: unknown[] = [studentId];
    let paramIndex = 2;

    if (type) {
      conditions.push(`type = $${paramIndex}`);
      params.push(type);
      paramIndex++;
    }

    if (status) {
      conditions.push(`status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }

    // Exclude expired notifications
    conditions.push('(expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)');

    const whereClause = conditions.join(' AND ');

    // Get count
    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM notifications WHERE ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Get notifications
    const result = await query<NotificationRow>(
      `SELECT id, type, title, message, status, reference_id, reference_type, created_at
       FROM notifications
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const notifications: NotificationItem[] = result.rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      referenceId: row.reference_id || undefined,
      referenceType: row.reference_type || undefined,
    }));

    return {
      data: notifications,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(studentId: string): Promise<number> {
    const result = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM notifications
       WHERE student_id = $1
         AND status = 'unread'
         AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)`,
      [studentId]
    );
    return parseInt(result.rows[0].count);
  }

  /**
   * Mark notifications as read
   */
  async markAsRead(studentId: string, notificationIds: string[]): Promise<number> {
    const result = await query(
      `UPDATE notifications
       SET status = 'read', read_at = CURRENT_TIMESTAMP
       WHERE student_id = $1 AND id = ANY($2) AND status = 'unread'`,
      [studentId, notificationIds]
    );
    return result.rowCount || 0;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(studentId: string): Promise<number> {
    const result = await query(
      `UPDATE notifications
       SET status = 'read', read_at = CURRENT_TIMESTAMP
       WHERE student_id = $1 AND status = 'unread'`,
      [studentId]
    );
    return result.rowCount || 0;
  }

  /**
   * Archive a notification
   */
  async archiveNotification(studentId: string, notificationId: string): Promise<boolean> {
    const result = await query(
      `UPDATE notifications
       SET status = 'archived'
       WHERE student_id = $1 AND id = $2`,
      [studentId, notificationId]
    );
    return (result.rowCount || 0) > 0;
  }

  /**
   * Get notification by ID
   */
  async getNotificationById(
    studentId: string,
    notificationId: string
  ): Promise<NotificationItem | null> {
    const result = await query<NotificationRow>(
      `SELECT id, type, title, message, status, reference_id, reference_type, created_at
       FROM notifications
       WHERE student_id = $1 AND id = $2`,
      [studentId, notificationId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      referenceId: row.reference_id || undefined,
      referenceType: row.reference_type || undefined,
    };
  }

  /**
   * Create a notification (internal use)
   */
  async createNotification(
    schoolId: string,
    studentId: string,
    type: NotificationType,
    title: string,
    message: string,
    referenceId?: string,
    referenceType?: string,
    expiresAt?: Date
  ): Promise<string> {
    const result = await query<{ id: string }>(
      `INSERT INTO notifications (
        school_id, student_id, type, title, message,
        reference_id, reference_type, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id`,
      [
        schoolId,
        studentId,
        type,
        title,
        message,
        referenceId || null,
        referenceType || null,
        expiresAt || null,
      ]
    );

    logger.info('Notification created', {
      notificationId: result.rows[0].id,
      studentId,
      type,
    });

    return result.rows[0].id;
  }

  /**
   * Create bulk notifications for multiple students
   */
  async createBulkNotifications(
    schoolId: string,
    studentIds: string[],
    type: NotificationType,
    title: string,
    message: string,
    referenceId?: string,
    referenceType?: string
  ): Promise<number> {
    if (studentIds.length === 0) return 0;

    const values = studentIds.map((_, i) => {
      const base = i * 7;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
    }).join(', ');

    const params = studentIds.flatMap((studentId) => [
      schoolId,
      studentId,
      type,
      title,
      message,
      referenceId || null,
      referenceType || null,
    ]);

    const result = await query(
      `INSERT INTO notifications (
        school_id, student_id, type, title, message, reference_id, reference_type
      ) VALUES ${values}`,
      params
    );

    logger.info('Bulk notifications created', {
      count: result.rowCount,
      type,
    });

    return result.rowCount || 0;
  }

  /**
   * Delete expired notifications (maintenance task)
   */
  async cleanupExpiredNotifications(): Promise<number> {
    const result = await query(
      `DELETE FROM notifications
       WHERE expires_at IS NOT NULL AND expires_at < CURRENT_TIMESTAMP`,
      []
    );

    if ((result.rowCount || 0) > 0) {
      logger.info('Cleaned up expired notifications', { count: result.rowCount });
    }

    return result.rowCount || 0;
  }

  /**
   * Get notification preferences (placeholder for future feature)
   */
  async getPreferences(_studentId: string): Promise<{
    email: boolean;
    inApp: boolean;
    types: Record<NotificationType, boolean>;
  }> {
    // Default preferences - in future, this would be stored in database
    return {
      email: false, // Email notifications disabled by default for minors
      inApp: true,
      types: {
        assignment: true,
        quiz: true,
        attendance: true,
        announcement: true,
        system: true,
      },
    };
  }
}

export const notificationsService = new NotificationsService();
export default notificationsService;
