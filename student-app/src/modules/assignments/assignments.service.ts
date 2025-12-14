import { query, withTransaction } from '../../database/connection';
import { logger, logAudit } from '../../utils/logger';
import {
  NotFoundError,
  SubmissionClosedError,
  AlreadySubmittedError,
  BadRequestError,
} from '../../utils/errors';
import {
  AssignmentListItem,
  AssignmentDetail,
  SubmissionDetail,
  SubmissionStatus,
  PaginatedResponse,
  PaginationParams,
  Grade,
} from '../../types';

interface AssignmentRow {
  id: string;
  title: string;
  description: string;
  instructions: string | null;
  attachment_urls: string[];
  due_date: Date;
  max_score: number;
  status: string;
  allow_late_submission: boolean;
  late_penalty_percent: number | null;
  subject_name: string;
  subject_code: string;
  submission_id: string | null;
  submission_status: SubmissionStatus | null;
  submission_score: number | null;
  submitted_at: Date | null;
}

interface SubmissionRow {
  id: string;
  content: string | null;
  attachment_urls: string[];
  submitted_at: Date;
  status: SubmissionStatus;
  score: number | null;
  feedback: string | null;
  is_late: boolean;
}

interface AssignmentQueryOptions extends PaginationParams {
  subjectId?: string;
  status?: 'pending' | 'submitted' | 'graded' | 'overdue';
  sortBy?: 'dueDate' | 'createdAt' | 'title';
  sortOrder?: 'asc' | 'desc';
}

/**
 * Assignments Service
 * Handles assignment viewing and submission
 */
export class AssignmentsService {
  /**
   * Get assignments for a student with pagination
   */
  async getAssignments(
    studentId: string,
    schoolId: string,
    grade: Grade,
    section: string,
    options: AssignmentQueryOptions
  ): Promise<PaginatedResponse<AssignmentListItem>> {
    const {
      page = 1,
      limit = 20,
      subjectId,
      status,
      sortBy = 'dueDate',
      sortOrder = 'asc',
    } = options;
    const offset = (page - 1) * limit;

    // Build dynamic query conditions
    const conditions: string[] = [
      'a.school_id = $1',
      'a.grade = $2',
      "(a.section IS NULL OR a.section = $3)",
      "a.status = 'published'",
    ];
    const params: unknown[] = [schoolId, grade, section];
    let paramIndex = 4;

    if (subjectId) {
      conditions.push(`a.subject_id = $${paramIndex}`);
      params.push(subjectId);
      paramIndex++;
    }

    // Handle status filter
    let statusCondition = '';
    if (status === 'pending') {
      statusCondition = 'AND sub.id IS NULL AND a.due_date > CURRENT_TIMESTAMP';
    } else if (status === 'submitted') {
      statusCondition = "AND sub.id IS NOT NULL AND sub.status != 'graded'";
    } else if (status === 'graded') {
      statusCondition = "AND sub.status = 'graded'";
    } else if (status === 'overdue') {
      statusCondition = 'AND sub.id IS NULL AND a.due_date < CURRENT_TIMESTAMP';
    }

    const whereClause = conditions.join(' AND ');

    // Sort mapping
    const sortMapping: Record<string, string> = {
      dueDate: 'a.due_date',
      createdAt: 'a.created_at',
      title: 'a.title',
    };
    const sortColumn = sortMapping[sortBy] || 'a.due_date';

    // Get total count
    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count
       FROM assignments a
       LEFT JOIN submissions sub ON a.id = sub.assignment_id AND sub.student_id = $${paramIndex}
       WHERE ${whereClause} ${statusCondition}`,
      [...params, studentId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get assignments
    const result = await query<AssignmentRow>(
      `SELECT
        a.id,
        a.title,
        a.due_date,
        a.max_score,
        a.status,
        s.name as subject_name,
        s.code as subject_code,
        sub.id as submission_id,
        sub.status as submission_status,
        sub.score as submission_score,
        sub.submitted_at
      FROM assignments a
      JOIN subjects s ON a.subject_id = s.id
      LEFT JOIN submissions sub ON a.id = sub.assignment_id AND sub.student_id = $${paramIndex}
      WHERE ${whereClause} ${statusCondition}
      ORDER BY ${sortColumn} ${sortOrder.toUpperCase()}
      LIMIT $${paramIndex + 1} OFFSET $${paramIndex + 2}`,
      [...params, studentId, limit, offset]
    );

    const assignments: AssignmentListItem[] = result.rows.map((row) => {
      let displayStatus = 'pending';
      if (row.submission_id) {
        displayStatus = row.submission_status || 'submitted';
      } else if (new Date(row.due_date) < new Date()) {
        displayStatus = 'overdue';
      }

      return {
        id: row.id,
        title: row.title,
        subject: row.subject_name,
        dueDate: row.due_date.toISOString(),
        status: displayStatus,
        maxScore: row.max_score,
        submissionStatus: row.submission_status || undefined,
        score: row.submission_score || undefined,
      };
    });

    return {
      data: assignments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get assignment details by ID
   */
  async getAssignmentDetail(
    assignmentId: string,
    studentId: string,
    schoolId: string
  ): Promise<AssignmentDetail> {
    const result = await query<AssignmentRow>(
      `SELECT
        a.id,
        a.title,
        a.description,
        a.instructions,
        a.attachment_urls,
        a.due_date,
        a.max_score,
        a.status,
        a.allow_late_submission,
        a.late_penalty_percent,
        s.name as subject_name
      FROM assignments a
      JOIN subjects s ON a.subject_id = s.id
      WHERE a.id = $1 AND a.school_id = $2 AND a.status = 'published'`,
      [assignmentId, schoolId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Assignment not found');
    }

    const assignment = result.rows[0];

    // Get submission if exists
    const submissionResult = await query<SubmissionRow>(
      `SELECT id, content, attachment_urls, submitted_at, status, score, feedback, is_late
       FROM submissions
       WHERE assignment_id = $1 AND student_id = $2`,
      [assignmentId, studentId]
    );

    let submission: SubmissionDetail | undefined;
    if (submissionResult.rows.length > 0) {
      const sub = submissionResult.rows[0];
      submission = {
        id: sub.id,
        content: sub.content || undefined,
        attachmentUrls: sub.attachment_urls || [],
        submittedAt: sub.submitted_at.toISOString(),
        status: sub.status,
        score: sub.score || undefined,
        feedback: sub.feedback || undefined,
        isLate: sub.is_late,
      };
    }

    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      instructions: assignment.instructions || undefined,
      attachmentUrls: assignment.attachment_urls || [],
      subject: assignment.subject_name,
      dueDate: assignment.due_date.toISOString(),
      maxScore: assignment.max_score,
      allowLateSubmission: assignment.allow_late_submission,
      latePenaltyPercent: assignment.late_penalty_percent || undefined,
      submission,
    };
  }

  /**
   * Submit assignment
   */
  async submitAssignment(
    assignmentId: string,
    studentId: string,
    schoolId: string,
    content: string,
    attachmentUrls: string[] = []
  ): Promise<SubmissionDetail> {
    // 1. Verify assignment exists and is accessible
    const assignmentResult = await query<{
      id: string;
      due_date: Date;
      allow_late_submission: boolean;
      late_penalty_percent: number;
      status: string;
    }>(
      `SELECT id, due_date, allow_late_submission, late_penalty_percent, status
       FROM assignments
       WHERE id = $1 AND school_id = $2`,
      [assignmentId, schoolId]
    );

    if (assignmentResult.rows.length === 0) {
      throw new NotFoundError('Assignment not found');
    }

    const assignment = assignmentResult.rows[0];

    // 2. Check if assignment is closed
    if (assignment.status === 'closed') {
      throw new SubmissionClosedError();
    }

    // 3. Check for existing submission
    const existingSubmission = await query(
      `SELECT id FROM submissions WHERE assignment_id = $1 AND student_id = $2`,
      [assignmentId, studentId]
    );

    if (existingSubmission.rows.length > 0) {
      throw new AlreadySubmittedError();
    }

    // 4. Check if past due date
    const now = new Date();
    const dueDate = new Date(assignment.due_date);
    const isLate = now > dueDate;

    if (isLate && !assignment.allow_late_submission) {
      throw new SubmissionClosedError();
    }

    // 5. Validate submission has content
    if (!content && attachmentUrls.length === 0) {
      throw new BadRequestError('Submission must include content or attachments');
    }

    // 6. Create submission
    const submissionResult = await query<SubmissionRow>(
      `INSERT INTO submissions (
        assignment_id,
        student_id,
        content,
        attachment_urls,
        status,
        is_late
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, content, attachment_urls, submitted_at, status, score, feedback, is_late`,
      [
        assignmentId,
        studentId,
        content || null,
        JSON.stringify(attachmentUrls),
        isLate ? 'late' : 'submitted',
        isLate,
      ]
    );

    const submission = submissionResult.rows[0];

    // 7. Log audit
    logAudit('assignment_submission', studentId, schoolId, {
      assignmentId,
      isLate,
    });

    logger.info('Assignment submitted', {
      assignmentId,
      studentId,
      isLate,
    });

    return {
      id: submission.id,
      content: submission.content || undefined,
      attachmentUrls: submission.attachment_urls || [],
      submittedAt: submission.submitted_at.toISOString(),
      status: submission.status,
      score: undefined,
      feedback: undefined,
      isLate: submission.is_late,
    };
  }

  /**
   * Get upcoming assignments (due within next 7 days)
   */
  async getUpcomingAssignments(
    studentId: string,
    schoolId: string,
    grade: Grade,
    section: string
  ): Promise<AssignmentListItem[]> {
    const result = await query<AssignmentRow>(
      `SELECT
        a.id,
        a.title,
        a.due_date,
        a.max_score,
        s.name as subject_name
      FROM assignments a
      JOIN subjects s ON a.subject_id = s.id
      LEFT JOIN submissions sub ON a.id = sub.assignment_id AND sub.student_id = $1
      WHERE a.school_id = $2
        AND a.grade = $3
        AND (a.section IS NULL OR a.section = $4)
        AND a.status = 'published'
        AND sub.id IS NULL
        AND a.due_date BETWEEN CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP + INTERVAL '7 days'
      ORDER BY a.due_date ASC
      LIMIT 10`,
      [studentId, schoolId, grade, section]
    );

    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      subject: row.subject_name,
      dueDate: row.due_date.toISOString(),
      status: 'pending',
      maxScore: row.max_score,
    }));
  }

  /**
   * Get overdue assignments
   */
  async getOverdueAssignments(
    studentId: string,
    schoolId: string,
    grade: Grade,
    section: string
  ): Promise<AssignmentListItem[]> {
    const result = await query<AssignmentRow>(
      `SELECT
        a.id,
        a.title,
        a.due_date,
        a.max_score,
        a.allow_late_submission,
        s.name as subject_name
      FROM assignments a
      JOIN subjects s ON a.subject_id = s.id
      LEFT JOIN submissions sub ON a.id = sub.assignment_id AND sub.student_id = $1
      WHERE a.school_id = $2
        AND a.grade = $3
        AND (a.section IS NULL OR a.section = $4)
        AND a.status = 'published'
        AND sub.id IS NULL
        AND a.due_date < CURRENT_TIMESTAMP
      ORDER BY a.due_date DESC
      LIMIT 10`,
      [studentId, schoolId, grade, section]
    );

    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      subject: row.subject_name,
      dueDate: row.due_date.toISOString(),
      status: 'overdue',
      maxScore: row.max_score,
    }));
  }

  /**
   * Get student's submission history
   */
  async getSubmissionHistory(
    studentId: string,
    options: PaginationParams
  ): Promise<PaginatedResponse<{
    assignmentTitle: string;
    subject: string;
    submittedAt: string;
    status: SubmissionStatus;
    score: number | null;
    maxScore: number;
  }>> {
    const { page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM submissions WHERE student_id = $1`,
      [studentId]
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await query<{
      assignment_title: string;
      subject_name: string;
      submitted_at: Date;
      status: SubmissionStatus;
      score: number | null;
      max_score: number;
    }>(
      `SELECT
        a.title as assignment_title,
        s.name as subject_name,
        sub.submitted_at,
        sub.status,
        sub.score,
        a.max_score
      FROM submissions sub
      JOIN assignments a ON sub.assignment_id = a.id
      JOIN subjects s ON a.subject_id = s.id
      WHERE sub.student_id = $1
      ORDER BY sub.submitted_at DESC
      LIMIT $2 OFFSET $3`,
      [studentId, limit, offset]
    );

    return {
      data: result.rows.map((row) => ({
        assignmentTitle: row.assignment_title,
        subject: row.subject_name,
        submittedAt: row.submitted_at.toISOString(),
        status: row.status,
        score: row.score,
        maxScore: row.max_score,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

export const assignmentsService = new AssignmentsService();
export default assignmentsService;
