import { query } from '../../database/connection';
import { logger, logAudit } from '../../utils/logger';
import { NotFoundError } from '../../utils/errors';
import { StudentProfile, Grade } from '../../types';

interface StudentDetailRow {
  id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  grade: Grade;
  section: string;
  roll_number: string;
  parent_email: string;
  parent_name: string | null;
  date_of_birth: Date | null;
  profile_picture_url: string | null;
  account_status: string;
  last_login_at: Date | null;
  school_name: string;
  school_code: string;
  created_at: Date;
}

interface StudentDashboardStats {
  attendanceRate: number;
  pendingAssignments: number;
  completedAssignments: number;
  averageScore: number;
  upcomingQuizzes: number;
  unreadNotifications: number;
}

/**
 * Student Service
 * Handles student profile operations
 */
export class StudentService {
  /**
   * Get student profile by ID
   */
  async getProfile(studentId: string): Promise<StudentProfile> {
    const result = await query<StudentDetailRow>(
      `SELECT
        s.id,
        s.student_id,
        s.first_name,
        s.last_name,
        s.email,
        s.grade,
        s.section,
        s.roll_number,
        s.profile_picture_url,
        sc.name as school_name
      FROM students s
      JOIN schools sc ON s.school_id = sc.id
      WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [studentId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Student not found');
    }

    const student = result.rows[0];

    return {
      id: student.id,
      studentId: student.student_id,
      firstName: student.first_name,
      lastName: student.last_name,
      email: student.email || undefined,
      grade: student.grade,
      section: student.section,
      rollNumber: student.roll_number,
      schoolName: student.school_name,
      profilePictureUrl: student.profile_picture_url || undefined,
    };
  }

  /**
   * Get detailed student information
   */
  async getDetailedProfile(studentId: string): Promise<StudentDetailRow> {
    const result = await query<StudentDetailRow>(
      `SELECT
        s.id,
        s.student_id,
        s.first_name,
        s.last_name,
        s.email,
        s.grade,
        s.section,
        s.roll_number,
        s.parent_email,
        s.parent_name,
        s.date_of_birth,
        s.profile_picture_url,
        s.account_status,
        s.last_login_at,
        s.created_at,
        sc.name as school_name,
        sc.code as school_code
      FROM students s
      JOIN schools sc ON s.school_id = sc.id
      WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [studentId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Student not found');
    }

    return result.rows[0];
  }

  /**
   * Update student profile picture
   * Students can only update their profile picture, not other fields
   */
  async updateProfilePicture(studentId: string, profilePictureUrl: string | null): Promise<void> {
    const result = await query(
      `UPDATE students
       SET profile_picture_url = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND deleted_at IS NULL
       RETURNING id`,
      [profilePictureUrl, studentId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Student not found');
    }

    logAudit('profile_picture_update', studentId, '', {
      profilePictureUrl: profilePictureUrl ? 'updated' : 'removed',
    });
  }

  /**
   * Get student dashboard statistics
   */
  async getDashboardStats(studentId: string, schoolId: string): Promise<StudentDashboardStats> {
    // Get attendance rate for current month
    const attendanceResult = await query<{ total: string; present: string }>(
      `SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'present' OR status = 'late') as present
      FROM attendance
      WHERE student_id = $1
        AND date >= date_trunc('month', CURRENT_DATE)
        AND date <= CURRENT_DATE`,
      [studentId]
    );

    const attendance = attendanceResult.rows[0];
    const attendanceRate = attendance.total > '0'
      ? Math.round((parseInt(attendance.present) / parseInt(attendance.total)) * 100)
      : 100;

    // Get assignment statistics
    const assignmentResult = await query<{
      pending: string;
      completed: string;
      avg_score: string | null;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE sub.id IS NULL AND a.due_date > CURRENT_TIMESTAMP AND a.status = 'published') as pending,
        COUNT(*) FILTER (WHERE sub.id IS NOT NULL) as completed,
        AVG(sub.score) FILTER (WHERE sub.score IS NOT NULL) as avg_score
      FROM assignments a
      LEFT JOIN submissions sub ON a.id = sub.assignment_id AND sub.student_id = $1
      WHERE a.school_id = $2
        AND (a.section IS NULL OR a.section = (SELECT section FROM students WHERE id = $1))
        AND a.grade = (SELECT grade FROM students WHERE id = $1)
        AND a.status = 'published'`,
      [studentId, schoolId]
    );

    const assignments = assignmentResult.rows[0];

    // Get upcoming quizzes count
    const quizResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM quizzes q
       LEFT JOIN quiz_attempts qa ON q.id = qa.quiz_id AND qa.student_id = $1
       WHERE q.school_id = $2
         AND q.status = 'active'
         AND q.grade = (SELECT grade FROM students WHERE id = $1)
         AND (q.section IS NULL OR q.section = (SELECT section FROM students WHERE id = $1))
         AND qa.id IS NULL`,
      [studentId, schoolId]
    );

    // Get unread notifications count
    const notificationResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM notifications
       WHERE student_id = $1 AND status = 'unread'`,
      [studentId]
    );

    return {
      attendanceRate,
      pendingAssignments: parseInt(assignments.pending) || 0,
      completedAssignments: parseInt(assignments.completed) || 0,
      averageScore: assignments.avg_score ? Math.round(parseFloat(assignments.avg_score)) : 0,
      upcomingQuizzes: parseInt(quizResult.rows[0].count) || 0,
      unreadNotifications: parseInt(notificationResult.rows[0].count) || 0,
    };
  }

  /**
   * Get student's subjects
   */
  async getSubjects(schoolId: string, grade: Grade): Promise<Array<{ id: string; name: string; code: string }>> {
    const result = await query<{ id: string; name: string; code: string }>(
      `SELECT id, name, code
       FROM subjects
       WHERE school_id = $1
         AND (grade_level = $2 OR grade_level = 'all')
         AND is_active = true
       ORDER BY name`,
      [schoolId, grade]
    );

    return result.rows;
  }

  /**
   * Get student's classmates (limited info for privacy)
   * Only shows first name, last initial, and roll number
   */
  async getClassmates(
    schoolId: string,
    grade: Grade,
    section: string,
    excludeStudentId: string
  ): Promise<Array<{ firstName: string; lastInitial: string; rollNumber: string }>> {
    const result = await query<{ first_name: string; last_name: string; roll_number: string }>(
      `SELECT first_name, last_name, roll_number
       FROM students
       WHERE school_id = $1
         AND grade = $2
         AND section = $3
         AND id != $4
         AND account_status = 'active'
         AND deleted_at IS NULL
       ORDER BY roll_number`,
      [schoolId, grade, section, excludeStudentId]
    );

    return result.rows.map((row) => ({
      firstName: row.first_name,
      lastInitial: row.last_name.charAt(0) + '.',
      rollNumber: row.roll_number,
    }));
  }
}

export const studentService = new StudentService();
export default studentService;
