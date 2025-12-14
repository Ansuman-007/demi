import { Response, NextFunction } from 'express';
import { quizzesService } from './quizzes.service';
import { studentService } from '../student/student.service';
import { AuthenticatedRequest, ApiResponse } from '../../types';
import { validate, quizQuerySchema, quizStartSchema, quizSubmitSchema } from '../../utils/validation';

/**
 * Quizzes Controller
 * Handles HTTP requests for practice quiz endpoints
 */
export class QuizzesController {
  /**
   * GET /student/quizzes
   * Get available quizzes
   */
  async getQuizzes(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{
        page: number;
        limit: number;
        subjectId?: string;
        status?: string;
      }>(quizQuerySchema, req.query);

      const profile = await studentService.getDetailedProfile(req.user.id);

      const result = await quizzesService.getQuizzes(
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
   * POST /student/quizzes/:id/start
   * Start a quiz attempt
   */
  async startQuiz(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;

      const quiz = await quizzesService.startQuiz(
        id,
        req.user.id,
        req.user.schoolId
      );

      const response: ApiResponse = {
        success: true,
        data: {
          quiz,
          startedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + quiz.timeLimitMinutes * 60 * 1000).toISOString(),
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
   * POST /student/quizzes/:id/submit
   * Submit quiz answers
   */
  async submitQuiz(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { answers } = validate<{
        quizId: string;
        answers: Array<{ questionId: string; answer: string }>;
      }>(quizSubmitSchema, { ...req.body, quizId: id });

      const result = await quizzesService.submitQuiz(
        id,
        req.user.id,
        req.user.schoolId,
        answers
      );

      // Generate feedback message
      let feedbackMessage: string;
      if (result.passed) {
        if (result.percentage >= 90) {
          feedbackMessage = 'Excellent work! You\'ve mastered this material! 🌟';
        } else if (result.percentage >= 80) {
          feedbackMessage = 'Great job! You have a strong understanding! 👏';
        } else {
          feedbackMessage = 'Good work! You passed the quiz! 👍';
        }
      } else {
        feedbackMessage = 'Keep practicing! Review the explanations to improve. 📚';
      }

      const response: ApiResponse = {
        success: true,
        data: {
          ...result,
          feedbackMessage,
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
   * GET /student/quizzes/:id/result
   * Get quiz result for a completed attempt
   */
  async getQuizResult(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;

      const result = await quizzesService.getQuizResult(id, req.user.id);

      if (!result) {
        const response: ApiResponse = {
          success: true,
          data: {
            message: 'No completed attempt found for this quiz',
            hasAttempt: false,
          },
          meta: {
            timestamp: new Date().toISOString(),
          },
        };
        res.status(200).json(response);
        return;
      }

      const response: ApiResponse = {
        success: true,
        data: {
          hasAttempt: true,
          result,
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
   * GET /student/quizzes/stats
   * Get quiz statistics
   */
  async getStats(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await quizzesService.getQuizStats(req.user.id);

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
}

export const quizzesController = new QuizzesController();
export default quizzesController;
