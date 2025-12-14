import { Response, NextFunction } from 'express';
import { assignmentsService } from './assignments.service';
import { studentService } from '../student/student.service';
import { AuthenticatedRequest, ApiResponse } from '../../types';
import { validate, assignmentQuerySchema, submissionSchema, paginationSchema } from '../../utils/validation';

/**
 * Assignments Controller
 * Handles HTTP requests for assignment endpoints
 */
export class AssignmentsController {
  /**
   * GET /student/assignments
   * Get paginated list of assignments
   */
  async getAssignments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{
        page: number;
        limit: number;
        subjectId?: string;
        status?: 'pending' | 'submitted' | 'graded' | 'overdue';
        sortBy?: 'dueDate' | 'createdAt' | 'title';
        sortOrder?: 'asc' | 'desc';
      }>(assignmentQuerySchema, req.query);

      // Get student's section
      const profile = await studentService.getDetailedProfile(req.user.id);

      const result = await assignmentsService.getAssignments(
        req.user.id,
        req.user.schoolId,
        req.user.grade,
        profile.section,
        options
      );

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
   * GET /student/assignments/:id
   * Get assignment details
   */
  async getAssignmentDetail(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;

      const assignment = await assignmentsService.getAssignmentDetail(
        id,
        req.user.id,
        req.user.schoolId
      );

      const response: ApiResponse = {
        success: true,
        data: assignment,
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
   * POST /student/assignments/:id/submit
   * Submit assignment
   */
  async submitAssignment(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { content } = validate<{ assignmentId: string; content?: string }>(
        submissionSchema,
        { ...req.body, assignmentId: id }
      );

      // Handle file attachments (would come from file upload middleware)
      const attachmentUrls: string[] = req.body.attachmentUrls || [];

      const submission = await assignmentsService.submitAssignment(
        id,
        req.user.id,
        req.user.schoolId,
        content || '',
        attachmentUrls
      );

      const response: ApiResponse = {
        success: true,
        data: {
          message: 'Assignment submitted successfully',
          submission,
        },
        meta: {
          timestamp: new Date().toISOString(),
        },
      };

      res.status(201).json(response);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /student/assignments/upcoming
   * Get upcoming assignments (due within 7 days)
   */
  async getUpcomingAssignments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await studentService.getDetailedProfile(req.user.id);

      const assignments = await assignmentsService.getUpcomingAssignments(
        req.user.id,
        req.user.schoolId,
        req.user.grade,
        profile.section
      );

      const response: ApiResponse = {
        success: true,
        data: assignments,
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
   * GET /student/assignments/overdue
   * Get overdue assignments
   */
  async getOverdueAssignments(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await studentService.getDetailedProfile(req.user.id);

      const assignments = await assignmentsService.getOverdueAssignments(
        req.user.id,
        req.user.schoolId,
        req.user.grade,
        profile.section
      );

      const response: ApiResponse = {
        success: true,
        data: assignments,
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
   * GET /student/submissions
   * Get submission history
   */
  async getSubmissionHistory(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{ page: number; limit: number }>(paginationSchema, req.query);

      const result = await assignmentsService.getSubmissionHistory(req.user.id, options);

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
}

export const assignmentsController = new AssignmentsController();
export default assignmentsController;
