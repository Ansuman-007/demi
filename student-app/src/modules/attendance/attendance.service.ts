import { query } from '../../database/connection';
import {
  AttendanceRecord,
  AttendanceSummary,
  AttendanceStatus,
  PaginatedResponse,
  PaginationParams,
} from '../../types';

interface AttendanceRow {
  id: string;
  date: Date;
  status: AttendanceStatus;
  check_in_time: string | null;
  check_out_time: string | null;
  remarks: string | null;
  source: string;
}

interface AttendanceQueryOptions extends PaginationParams {
  startDate?: string;
  endDate?: string;
  status?: AttendanceStatus;
}

/**
 * Attendance Service
 * Handles attendance record retrieval for students
 * Note: Attendance records are immutable and created by teachers/AI
 */
export class AttendanceService {
  /**
   * Get attendance records for a student with pagination
   */
  async getAttendanceRecords(
    studentId: string,
    options: AttendanceQueryOptions
  ): Promise<PaginatedResponse<AttendanceRecord>> {
    const { page = 1, limit = 20, startDate, endDate, status } = options;
    const offset = (page - 1) * limit;

    // Build dynamic query
    const conditions: string[] = ['student_id = $1'];
    const params: unknown[] = [studentId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`date >= $${paramIndex}`);
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      conditions.push(`date <= $${paramIndex}`);
      params.push(endDate);
      paramIndex++;
    }

    if (status) {
      conditions.push(`status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Get total count
    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM attendance WHERE ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // Get records
    const result = await query<AttendanceRow>(
      `SELECT id, date, status, check_in_time, check_out_time, remarks, source
       FROM attendance
       WHERE ${whereClause}
       ORDER BY date DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const records: AttendanceRecord[] = result.rows.map((row) => ({
      date: row.date.toISOString().split('T')[0],
      status: row.status,
      checkInTime: row.check_in_time || undefined,
      checkOutTime: row.check_out_time || undefined,
      remarks: row.remarks || undefined,
    }));

    return {
      data: records,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get today's attendance status
   */
  async getTodayAttendance(studentId: string): Promise<AttendanceRecord | null> {
    const result = await query<AttendanceRow>(
      `SELECT id, date, status, check_in_time, check_out_time, remarks
       FROM attendance
       WHERE student_id = $1 AND date = CURRENT_DATE`,
      [studentId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      date: row.date.toISOString().split('T')[0],
      status: row.status,
      checkInTime: row.check_in_time || undefined,
      checkOutTime: row.check_out_time || undefined,
      remarks: row.remarks || undefined,
    };
  }

  /**
   * Get weekly attendance summary
   */
  async getWeeklyAttendance(studentId: string): Promise<AttendanceRecord[]> {
    const result = await query<AttendanceRow>(
      `SELECT id, date, status, check_in_time, check_out_time, remarks
       FROM attendance
       WHERE student_id = $1
         AND date >= date_trunc('week', CURRENT_DATE)
         AND date <= CURRENT_DATE
       ORDER BY date ASC`,
      [studentId]
    );

    return result.rows.map((row) => ({
      date: row.date.toISOString().split('T')[0],
      status: row.status,
      checkInTime: row.check_in_time || undefined,
      checkOutTime: row.check_out_time || undefined,
      remarks: row.remarks || undefined,
    }));
  }

  /**
   * Get monthly attendance summary with statistics
   */
  async getMonthlySummary(
    studentId: string,
    year?: number,
    month?: number
  ): Promise<{
    summary: AttendanceSummary;
    records: AttendanceRecord[];
  }> {
    const currentDate = new Date();
    const targetYear = year || currentDate.getFullYear();
    const targetMonth = month || currentDate.getMonth() + 1;

    // Calculate start and end of month
    const startDate = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
    const endDate = new Date(targetYear, targetMonth, 0).toISOString().split('T')[0];

    // Get all records for the month
    const result = await query<AttendanceRow>(
      `SELECT id, date, status, check_in_time, check_out_time, remarks
       FROM attendance
       WHERE student_id = $1
         AND date >= $2
         AND date <= $3
       ORDER BY date ASC`,
      [studentId, startDate, endDate]
    );

    const records: AttendanceRecord[] = result.rows.map((row) => ({
      date: row.date.toISOString().split('T')[0],
      status: row.status,
      checkInTime: row.check_in_time || undefined,
      checkOutTime: row.check_out_time || undefined,
      remarks: row.remarks || undefined,
    }));

    // Calculate summary
    const summary = this.calculateSummary(records);

    return { summary, records };
  }

  /**
   * Get attendance summary for a date range
   */
  async getAttendanceSummary(
    studentId: string,
    startDate: string,
    endDate: string
  ): Promise<AttendanceSummary> {
    const result = await query<{
      status: AttendanceStatus;
      count: string;
    }>(
      `SELECT status, COUNT(*) as count
       FROM attendance
       WHERE student_id = $1
         AND date >= $2
         AND date <= $3
       GROUP BY status`,
      [studentId, startDate, endDate]
    );

    const counts: Record<string, number> = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };

    result.rows.forEach((row) => {
      counts[row.status] = parseInt(row.count);
    });

    const totalDays = counts.present + counts.absent + counts.late + counts.excused;
    const attendancePercentage = totalDays > 0
      ? Math.round(((counts.present + counts.late) / totalDays) * 100)
      : 0;

    return {
      totalDays,
      present: counts.present,
      absent: counts.absent,
      late: counts.late,
      excused: counts.excused,
      attendancePercentage,
    };
  }

  /**
   * Get year-to-date attendance summary
   */
  async getYearToDateSummary(studentId: string): Promise<AttendanceSummary> {
    const currentYear = new Date().getFullYear();
    const startDate = `${currentYear}-01-01`;
    const endDate = new Date().toISOString().split('T')[0];

    return this.getAttendanceSummary(studentId, startDate, endDate);
  }

  /**
   * Calculate attendance summary from records
   */
  private calculateSummary(records: AttendanceRecord[]): AttendanceSummary {
    const counts = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };

    records.forEach((record) => {
      counts[record.status]++;
    });

    const totalDays = records.length;
    const attendancePercentage = totalDays > 0
      ? Math.round(((counts.present + counts.late) / totalDays) * 100)
      : 0;

    return {
      totalDays,
      present: counts.present,
      absent: counts.absent,
      late: counts.late,
      excused: counts.excused,
      attendancePercentage,
    };
  }

  /**
   * Get attendance streak (consecutive days present)
   */
  async getCurrentStreak(studentId: string): Promise<number> {
    const result = await query<AttendanceRow>(
      `SELECT date, status
       FROM attendance
       WHERE student_id = $1
       ORDER BY date DESC
       LIMIT 30`,
      [studentId]
    );

    let streak = 0;
    for (const row of result.rows) {
      if (row.status === 'present' || row.status === 'late') {
        streak++;
      } else if (row.status === 'absent') {
        break;
      }
      // 'excused' doesn't break streak
    }

    return streak;
  }
}

export const attendanceService = new AttendanceService();
export default attendanceService;
