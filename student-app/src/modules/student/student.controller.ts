import { Response, NextFunction } from 'express';
import { studentService } from './student.service';
import { AuthenticatedRequest, ApiResponse } from '../../types';
import { validate, updateProfileSchema } from '../../utils/validation';

/**
 * Student Controller
 * Handles HTTP requests for student profile endpoints
 */
export class StudentController {
  /**
   * GET /student/profile
   * Get current student's profile
   */
  async getProfile(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await studentService.getProfile(req.user.id);

      const response: ApiResponse = {
        success: true,
        data: profile,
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
   * GET /student/profile/detailed
   * Get detailed student profile
   */
  async getDetailedProfile(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await studentService.getDetailedProfile(req.user.id);

      // Transform to camelCase and mask sensitive data
      const response: ApiResponse = {
        success: true,
        data: {
          id: profile.id,
          studentId: profile.student_id,
          firstName: profile.first_name,
          lastName: profile.last_name,
          email: profile.email,
          grade: profile.grade,
          section: profile.section,
          rollNumber: profile.roll_number,
          parentEmail: this.maskEmail(profile.parent_email),
          parentName: profile.parent_name,
          dateOfBirth: profile.date_of_birth,
          profilePictureUrl: profile.profile_picture_url,
          accountStatus: profile.account_status,
          lastLoginAt: profile.last_login_at,
          schoolName: profile.school_name,
          schoolCode: profile.school_code,
          memberSince: profile.created_at,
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
   * PATCH /student/profile
   * Update profile picture (only allowed field for students)
   */
  async updateProfile(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { profilePictureUrl } = validate<{ profilePictureUrl?: string | null }>(
        updateProfileSchema,
        req.body
      );

      await studentService.updateProfilePicture(req.user.id, profilePictureUrl || null);

      const response: ApiResponse = {
        success: true,
        data: { message: 'Profile updated successfully' },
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
   * GET /student/dashboard
   * Get dashboard statistics
   */
  async getDashboard(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await studentService.getDashboardStats(req.user.id, req.user.schoolId);

      const response: ApiResponse = {
        success: true,
        data: stats,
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
   * GET /student/subjects
   * Get available subjects for student's grade
   */
  async getSubjects(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const subjects = await studentService.getSubjects(req.user.schoolId, req.user.grade);

      const response: ApiResponse = {
        success: true,
        data: subjects,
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
   * GET /student/classmates
   * Get limited classmate information
   */
  async getClassmates(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      // First get student's section
      const profile = await studentService.getDetailedProfile(req.user.id);

      const classmates = await studentService.getClassmates(
        req.user.schoolId,
        req.user.grade,
        profile.section,
        req.user.id
      );

      const response: ApiResponse = {
        success: true,
        data: {
          grade: req.user.grade,
          section: profile.section,
          classmates,
          total: classmates.length,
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
   * Mask email for privacy (show first 2 chars and domain)
   */
  private maskEmail(email: string): string {
    const [localPart, domain] = email.split('@');
    if (localPart.length <= 2) {
      return `${localPart[0]}***@${domain}`;
    }
    return `${localPart.substring(0, 2)}***@${domain}`;
  }
}

export const studentController = new StudentController();
export default studentController;
