import { Response, NextFunction } from 'express';
import { attendanceService } from './attendance.service';
import { AuthenticatedRequest, ApiResponse } from '../../types';
import { validate, attendanceQuerySchema, paginationSchema } from '../../utils/validation';
import Joi from 'joi';

// Month/Year query schema
const monthYearSchema = Joi.object({
  year: Joi.number().integer().min(2020).max(2100),
  month: Joi.number().integer().min(1).max(12),
});

// Date range schema
const dateRangeSchema = Joi.object({
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')).required(),
});

/**
 * Attendance Controller
 * Handles HTTP requests for attendance viewing endpoints
 */
export class AttendanceController {
  /**
   * GET /student/attendance
   * Get paginated attendance records
   */
  async getAttendance(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{
        page: number;
        limit: number;
        startDate?: string;
        endDate?: string;
        status?: string;
      }>(attendanceQuerySchema, req.query);

      const result = await attendanceService.getAttendanceRecords(req.user.id, options);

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
   * GET /student/attendance/today
   * Get today's attendance status
   */
  async getTodayAttendance(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const attendance = await attendanceService.getTodayAttendance(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: attendance || { status: 'not_recorded', message: 'Attendance not yet recorded for today' },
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
   * GET /student/attendance/weekly
   * Get current week's attendance
   */
  async getWeeklyAttendance(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const records = await attendanceService.getWeeklyAttendance(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: {
          weekStart: this.getWeekStart(),
          records,
          daysRecorded: records.length,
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
   * GET /student/attendance/monthly
   * Get monthly attendance with summary
   */
  async getMonthlyAttendance(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { year, month } = validate<{ year?: number; month?: number }>(monthYearSchema, req.query);

      const result = await attendanceService.getMonthlySummary(req.user.id, year, month);

      const response: ApiResponse = {
        success: true,
        data: {
          year: year || new Date().getFullYear(),
          month: month || new Date().getMonth() + 1,
          summary: result.summary,
          records: result.records,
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
   * GET /student/attendance/summary
   * Get attendance summary for date range
   */
  async getAttendanceSummary(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { startDate, endDate } = validate<{ startDate: string; endDate: string }>(
        dateRangeSchema,
        req.query
      );

      const summary = await attendanceService.getAttendanceSummary(
        req.user.id,
        startDate,
        endDate
      );

      const response: ApiResponse = {
        success: true,
        data: {
          period: { startDate, endDate },
          summary,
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
   * GET /student/attendance/year-to-date
   * Get year-to-date attendance summary
   */
  async getYearToDateSummary(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const summary = await attendanceService.getYearToDateSummary(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: {
          year: new Date().getFullYear(),
          summary,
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
   * GET /student/attendance/streak
   * Get current attendance streak
   */
  async getStreak(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const streak = await attendanceService.getCurrentStreak(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: {
          currentStreak: streak,
          message: streak > 0
            ? `Great job! You've been present for ${streak} day${streak > 1 ? 's' : ''} in a row!`
            : 'Start your attendance streak today!',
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
   * Get the start of the current week (Monday)
   */
  private getWeekStart(): string {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const monday = new Date(now.setDate(diff));
    return monday.toISOString().split('T')[0];
  }
}

export const attendanceController = new AttendanceController();
export default attendanceController;
