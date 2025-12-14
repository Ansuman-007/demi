import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { query, withTransaction } from '../../database/connection';
import { config } from '../../config';
import { logger, logAudit, logSecurity } from '../../utils/logger';
import {
  InvalidCredentialsError,
  AccountLockedError,
  AccountInactiveError,
  SchoolNotFoundError,
  SchoolInactiveError,
  TokenExpiredError,
  TokenInvalidError,
  TokenRevokedError,
  NotFoundError,
  BadRequestError,
} from '../../utils/errors';
import {
  LoginRequest,
  LoginResponse,
  StudentProfile,
  UserRole,
  Grade,
  AccountStatus,
} from '../../types';

// Constants
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 30;

interface TokenPayload {
  id: string;
  studentId: string;
  schoolId: string;
  role: UserRole;
  grade: Grade;
  iat?: number;
  exp?: number;
}

interface StudentWithAuth {
  id: string;
  school_id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  grade: Grade;
  section: string;
  roll_number: string;
  profile_picture_url: string | null;
  account_status: AccountStatus;
  school_name: string;
  password_hash: string;
  failed_login_attempts: number;
  locked_until: Date | null;
}

/**
 * Authentication Service
 * Handles student login, token management, and session handling
 */
export class AuthService {
  /**
   * Authenticate student with school code, student ID, and password
   */
  async login(credentials: LoginRequest, ipAddress?: string): Promise<LoginResponse> {
    const { schoolCode, studentId, password } = credentials;

    // 1. Verify school exists and is active
    const schoolResult = await query<{ id: string; name: string; is_active: boolean }>(
      `SELECT id, name, is_active FROM schools WHERE code = $1`,
      [schoolCode.toUpperCase()]
    );

    if (schoolResult.rows.length === 0) {
      logSecurity('login_invalid_school', { schoolCode, studentId, ipAddress });
      throw new SchoolNotFoundError();
    }

    const school = schoolResult.rows[0];
    if (!school.is_active) {
      logSecurity('login_inactive_school', { schoolCode, studentId, ipAddress });
      throw new SchoolInactiveError();
    }

    // 2. Find student with auth data
    const studentResult = await query<StudentWithAuth>(
      `SELECT
        s.id,
        s.school_id,
        s.student_id,
        s.first_name,
        s.last_name,
        s.email,
        s.grade,
        s.section,
        s.roll_number,
        s.profile_picture_url,
        s.account_status,
        sc.name as school_name,
        sa.password_hash,
        sa.failed_login_attempts,
        sa.locked_until
      FROM students s
      JOIN schools sc ON s.school_id = sc.id
      JOIN student_auth sa ON s.id = sa.student_id
      WHERE s.school_id = $1 AND s.student_id = $2 AND s.deleted_at IS NULL`,
      [school.id, studentId]
    );

    if (studentResult.rows.length === 0) {
      logSecurity('login_invalid_student', { schoolCode, studentId, ipAddress });
      // Use same error to prevent user enumeration
      throw new InvalidCredentialsError();
    }

    const student = studentResult.rows[0];

    // 3. Check if account is locked
    if (student.locked_until && new Date(student.locked_until) > new Date()) {
      logSecurity('login_account_locked', {
        studentId: student.id,
        lockedUntil: student.locked_until
      });
      throw new AccountLockedError(new Date(student.locked_until));
    }

    // 4. Check account status
    if (student.account_status !== 'active') {
      logSecurity('login_inactive_account', {
        studentId: student.id,
        status: student.account_status
      });
      throw new AccountInactiveError();
    }

    // 5. Verify password
    const isValidPassword = await bcrypt.compare(password, student.password_hash);

    if (!isValidPassword) {
      // Increment failed attempts
      const newAttempts = student.failed_login_attempts + 1;
      const shouldLock = newAttempts >= MAX_LOGIN_ATTEMPTS;

      await query(
        `UPDATE student_auth
         SET failed_login_attempts = $1,
             locked_until = $2
         WHERE student_id = $3`,
        [
          newAttempts,
          shouldLock
            ? new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000)
            : null,
          student.id
        ]
      );

      logSecurity('login_failed_password', {
        studentId: student.id,
        attempts: newAttempts,
        locked: shouldLock
      });

      if (shouldLock) {
        throw new AccountLockedError(new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000));
      }

      throw new InvalidCredentialsError();
    }

    // 6. Reset failed attempts on successful login
    await query(
      `UPDATE student_auth
       SET failed_login_attempts = 0, locked_until = NULL
       WHERE student_id = $1`,
      [student.id]
    );

    // 7. Update last login time
    await query(
      `UPDATE students SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [student.id]
    );

    // 8. Generate tokens
    const accessToken = this.generateAccessToken({
      id: student.id,
      studentId: student.student_id,
      schoolId: student.school_id,
      role: UserRole.STUDENT,
      grade: student.grade,
    });

    const refreshToken = this.generateRefreshToken(student.id);

    // 9. Store refresh token hash
    const refreshTokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    await query(
      `UPDATE student_auth
       SET refresh_token_hash = $1,
           refresh_token_expires_at = $2
       WHERE student_id = $3`,
      [
        refreshTokenHash,
        new Date(Date.now() + this.parseExpiry(config.jwt.refreshExpiry)),
        student.id
      ]
    );

    // 10. Log successful login
    logAudit('login', student.id, student.school_id, { ipAddress });

    // 11. Return response
    const profile: StudentProfile = {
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

    return {
      accessToken,
      refreshToken,
      expiresIn: this.parseExpiry(config.jwt.accessExpiry) / 1000, // in seconds
      student: profile,
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshTokens(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    // 1. Hash the token to look it up
    const tokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    // 2. Check if token is blacklisted
    const blacklistResult = await query(
      `SELECT id FROM refresh_token_blacklist WHERE token_hash = $1`,
      [tokenHash]
    );

    if (blacklistResult.rows.length > 0) {
      throw new TokenRevokedError();
    }

    // 3. Find student with matching refresh token
    const result = await query<{
      id: string;
      student_id: string;
      school_id: string;
      grade: Grade;
      refresh_token_expires_at: Date;
      account_status: AccountStatus;
    }>(
      `SELECT
        s.id,
        s.student_id,
        s.school_id,
        s.grade,
        s.account_status,
        sa.refresh_token_expires_at
      FROM students s
      JOIN student_auth sa ON s.id = sa.student_id
      WHERE sa.refresh_token_hash = $1 AND s.deleted_at IS NULL`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      throw new TokenInvalidError();
    }

    const student = result.rows[0];

    // 4. Check if token has expired
    if (new Date(student.refresh_token_expires_at) < new Date()) {
      throw new TokenExpiredError();
    }

    // 5. Check account status
    if (student.account_status !== 'active') {
      throw new AccountInactiveError();
    }

    // 6. Generate new tokens
    const newAccessToken = this.generateAccessToken({
      id: student.id,
      studentId: student.student_id,
      schoolId: student.school_id,
      role: UserRole.STUDENT,
      grade: student.grade,
    });

    const newRefreshToken = this.generateRefreshToken(student.id);
    const newRefreshTokenHash = crypto
      .createHash('sha256')
      .update(newRefreshToken)
      .digest('hex');

    // 7. Update refresh token (rotate)
    await withTransaction(async (txQuery) => {
      // Blacklist old token
      await txQuery(
        `INSERT INTO refresh_token_blacklist (token_hash, student_id, expires_at, reason)
         VALUES ($1, $2, $3, 'rotation')`,
        [tokenHash, student.id, student.refresh_token_expires_at]
      );

      // Store new token
      await txQuery(
        `UPDATE student_auth
         SET refresh_token_hash = $1,
             refresh_token_expires_at = $2
         WHERE student_id = $3`,
        [
          newRefreshTokenHash,
          new Date(Date.now() + this.parseExpiry(config.jwt.refreshExpiry)),
          student.id
        ]
      );
    });

    logger.debug('Tokens refreshed', { studentId: student.id });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  /**
   * Logout - revoke refresh token
   */
  async logout(studentId: string, refreshToken: string): Promise<void> {
    const tokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    await withTransaction(async (txQuery) => {
      // Get expiry for blacklist
      const result = await txQuery(
        `SELECT refresh_token_expires_at FROM student_auth WHERE student_id = $1`,
        [studentId]
      );

      if (result.rows.length > 0) {
        // Add to blacklist
        await txQuery(
          `INSERT INTO refresh_token_blacklist (token_hash, student_id, expires_at, reason)
           VALUES ($1, $2, $3, 'logout')
           ON CONFLICT (token_hash) DO NOTHING`,
          [tokenHash, studentId, result.rows[0].refresh_token_expires_at]
        );

        // Clear refresh token
        await txQuery(
          `UPDATE student_auth
           SET refresh_token_hash = NULL, refresh_token_expires_at = NULL
           WHERE student_id = $1`,
          [studentId]
        );
      }
    });

    logAudit('logout', studentId, '', {});
  }

  /**
   * Change password
   */
  async changePassword(
    studentId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    // 1. Get current password hash
    const result = await query<{ password_hash: string }>(
      `SELECT password_hash FROM student_auth WHERE student_id = $1`,
      [studentId]
    );

    if (result.rows.length === 0) {
      throw new NotFoundError('Student not found');
    }

    // 2. Verify current password
    const isValid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
    if (!isValid) {
      throw new BadRequestError('Current password is incorrect');
    }

    // 3. Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, config.security.bcryptSaltRounds);

    // 4. Update password and revoke all sessions
    await withTransaction(async (txQuery) => {
      // Update password
      await txQuery(
        `UPDATE student_auth
         SET password_hash = $1, password_changed_at = CURRENT_TIMESTAMP
         WHERE student_id = $2`,
        [newPasswordHash, studentId]
      );

      // Revoke all refresh tokens
      await txQuery(
        `INSERT INTO refresh_token_blacklist (token_hash, student_id, expires_at, reason)
         SELECT refresh_token_hash, student_id, refresh_token_expires_at, 'password_change'
         FROM student_auth
         WHERE student_id = $1 AND refresh_token_hash IS NOT NULL`,
        [studentId]
      );

      // Clear current refresh token
      await txQuery(
        `UPDATE student_auth
         SET refresh_token_hash = NULL, refresh_token_expires_at = NULL
         WHERE student_id = $1`,
        [studentId]
      );
    });

    logAudit('password_change', studentId, '', {});
  }

  /**
   * Verify access token
   */
  verifyAccessToken(token: string): TokenPayload {
    try {
      const payload = jwt.verify(token, config.jwt.accessSecret) as TokenPayload;
      return payload;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new TokenExpiredError();
      }
      throw new TokenInvalidError();
    }
  }

  /**
   * Generate access token
   */
  private generateAccessToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, config.jwt.accessSecret, {
      expiresIn: config.jwt.accessExpiry,
    });
  }

  /**
   * Generate refresh token
   */
  private generateRefreshToken(studentId: string): string {
    const payload = {
      id: studentId,
      type: 'refresh',
      jti: crypto.randomUUID(), // Unique token ID
    };
    return jwt.sign(payload, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshExpiry,
    });
  }

  /**
   * Parse expiry string to milliseconds
   */
  private parseExpiry(expiry: string): number {
    const unit = expiry.slice(-1);
    const value = parseInt(expiry.slice(0, -1), 10);

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      case 'd':
        return value * 24 * 60 * 60 * 1000;
      default:
        return 15 * 60 * 1000; // Default 15 minutes
    }
  }
}

export const authService = new AuthService();
export default authService;
