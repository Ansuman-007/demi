import { Response, NextFunction } from 'express';
import { doubtsService } from './doubts.service';
import { AuthenticatedRequest, ApiResponse } from '../../types';
import { validate, doubtRequestSchema, paginationSchema } from '../../utils/validation';
import Joi from 'joi';

// Extended doubt query schema
const doubtHistorySchema = paginationSchema.keys({
  subjectId: Joi.string().uuid(),
});

/**
 * Doubts Controller
 * Handles HTTP requests for AI doubt solving endpoints
 */
export class DoubtsController {
  /**
   * POST /student/doubts
   * Ask an AI-powered doubt
   */
  async askDoubt(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { question, subjectId } = validate<{ question: string; subjectId?: string }>(
        doubtRequestSchema,
        req.body
      );

      // Handle image if provided (base64 encoded)
      const imageBase64 = req.body.imageBase64 as string | undefined;

      const result = await doubtsService.askDoubt(
        req.user.id,
        req.user.schoolId,
        req.user.grade,
        question,
        subjectId,
        imageBase64
      );

      const response: ApiResponse = {
        success: true,
        data: result,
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
   * GET /student/doubts/remaining
   * Get remaining AI tokens for today
   */
  async getRemainingTokens(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await doubtsService.getRemainingTokens(req.user.id, req.user.schoolId);

      const response: ApiResponse = {
        success: true,
        data: {
          tokensUsedToday: result.used,
          tokensRemainingToday: result.remaining,
          dailyLimit: result.limit,
          percentageUsed: Math.round((result.used / result.limit) * 100),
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
   * GET /student/doubts/history
   * Get doubt interaction history
   */
  async getHistory(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const options = validate<{ page: number; limit: number; subjectId?: string }>(
        doubtHistorySchema,
        req.query
      );

      const result = await doubtsService.getDoubtHistory(req.user.id, options);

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
   * GET /student/doubts/stats
   * Get AI usage statistics
   */
  async getUsageStats(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await doubtsService.getUsageStats(req.user.id);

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
   * GET /student/doubts/tips
   * Get tips for asking better questions
   */
  async getTips(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const tips = [
        {
          title: 'Be Specific',
          description: 'Instead of "I don\'t understand fractions", try "How do I add fractions with different denominators?"',
        },
        {
          title: 'Show Your Work',
          description: 'Tell me what you\'ve tried so far. This helps me understand where you\'re stuck.',
        },
        {
          title: 'Ask "Why" Questions',
          description: 'Understanding why something works helps you remember it better than just knowing the steps.',
        },
        {
          title: 'One Concept at a Time',
          description: 'Focus on one problem or concept per question for clearer explanations.',
        },
        {
          title: 'Use Subject Tags',
          description: 'Selecting a subject helps me tailor my explanation to what you\'re learning.',
        },
        {
          title: 'Upload Images',
          description: 'If your question involves a diagram or graph, take a clear photo and upload it.',
        },
      ];

      const response: ApiResponse = {
        success: true,
        data: { tips },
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

export const doubtsController = new DoubtsController();
export default doubtsController;
