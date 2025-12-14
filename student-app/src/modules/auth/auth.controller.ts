import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service';
import { validate, loginSchema, refreshTokenSchema, changePasswordSchema } from '../../utils/validation';
import { LoginRequest, AuthenticatedRequest, ApiResponse } from '../../types';
import { UnauthorizedError } from '../../utils/errors';

/**
 * Authentication Controller
 * Handles HTTP requests for authentication endpoints
 */
export class AuthController {
  /**
   * POST /auth/login
   * Authenticate student and return tokens
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const credentials = validate<LoginRequest>(loginSchema, req.body);
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await authService.login(credentials, ipAddress);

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
   * POST /auth/refresh
   * Refresh access token using refresh token
   */
  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { refreshToken } = validate<{ refreshToken: string }>(refreshTokenSchema, req.body);

      const tokens = await authService.refreshTokens(refreshToken);

      const response: ApiResponse = {
        success: true,
        data: tokens,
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
   * POST /auth/logout
   * Revoke refresh token and end session
   */
  async logout(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const refreshToken = req.body.refreshToken as string;

      if (!refreshToken) {
        throw new UnauthorizedError('Refresh token required');
      }

      await authService.logout(req.user.id, refreshToken);

      const response: ApiResponse = {
        success: true,
        data: { message: 'Logged out successfully' },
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
   * POST /auth/change-password
   * Change student password
   */
  async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { currentPassword, newPassword } = validate<{
        currentPassword: string;
        newPassword: string;
        confirmPassword: string;
      }>(changePasswordSchema, req.body);

      await authService.changePassword(req.user.id, currentPassword, newPassword);

      const response: ApiResponse = {
        success: true,
        data: { message: 'Password changed successfully. Please login again.' },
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
   * GET /auth/me
   * Get current authenticated user info
   */
  async me(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const response: ApiResponse = {
        success: true,
        data: {
          id: req.user.id,
          studentId: req.user.studentId,
          schoolId: req.user.schoolId,
          role: req.user.role,
          grade: req.user.grade,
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
}

export const authController = new AuthController();
export default authController;
