import { Response, NextFunction } from 'express';
import { authService } from '../modules/auth/auth.service';
import { AuthenticatedRequest, UserRole } from '../types';
import { UnauthorizedError, ForbiddenError, AccountInactiveError } from '../utils/errors';
import { query } from '../database/connection';
import { logger } from '../utils/logger';

/**
 * Authentication Middleware
 * Verifies JWT access token and attaches user info to request
 */
export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. Extract token from header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      throw new UnauthorizedError('Invalid token format');
    }

    // 2. Verify token
    const payload = authService.verifyAccessToken(token);

    // 3. Verify student still exists and is active
    const result = await query<{ account_status: string; school_is_active: boolean }>(
      `SELECT s.account_status, sc.is_active as school_is_active
       FROM students s
       JOIN schools sc ON s.school_id = sc.id
       WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [payload.id]
    );

    if (result.rows.length === 0) {
      throw new UnauthorizedError('Student not found');
    }

    const { account_status, school_is_active } = result.rows[0];

    if (!school_is_active) {
      throw new ForbiddenError('School is inactive');
    }

    if (account_status !== 'active') {
      throw new AccountInactiveError();
    }

    // 4. Attach user to request
    req.user = {
      id: payload.id,
      studentId: payload.studentId,
      schoolId: payload.schoolId,
      role: payload.role,
      grade: payload.grade,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Role Authorization Middleware
 * Restricts access to specific user roles
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Not authenticated'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn('Unauthorized role access attempt', {
        userId: req.user.id,
        role: req.user.role,
        requiredRoles: allowedRoles,
      });
      return next(new ForbiddenError('Insufficient permissions'));
    }

    next();
  };
}

/**
 * School Isolation Middleware
 * Ensures users can only access their own school's data
 */
export function schoolIsolation(schoolIdParam: string = 'schoolId') {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Not authenticated'));
    }

    const requestedSchoolId = req.params[schoolIdParam] || req.body[schoolIdParam];

    if (requestedSchoolId && requestedSchoolId !== req.user.schoolId) {
      logger.warn('Cross-school access attempt blocked', {
        userId: req.user.id,
        userSchool: req.user.schoolId,
        requestedSchool: requestedSchoolId,
      });
      return next(new ForbiddenError('Access denied to this school\'s data'));
    }

    next();
  };
}

/**
 * Optional Authentication Middleware
 * Attaches user info if token provided, but doesn't require it
 */
export async function optionalAuthenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return next();
    }

    const payload = authService.verifyAccessToken(token);
    req.user = {
      id: payload.id,
      studentId: payload.studentId,
      schoolId: payload.schoolId,
      role: payload.role,
      grade: payload.grade,
    };

    next();
  } catch {
    // Token invalid, continue without user
    next();
  }
}

export default {
  authenticate,
  authorize,
  schoolIsolation,
  optionalAuthenticate,
};
