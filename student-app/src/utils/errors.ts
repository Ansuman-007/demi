/**
 * Custom error classes for the Student App
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    isOperational: boolean = true,
    details?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    this.details = details;

    // Capture stack trace
    Error.captureStackTrace(this, this.constructor);

    // Set prototype explicitly for instanceof checks
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

// 400 Bad Request
export class BadRequestError extends AppError {
  constructor(message: string = 'Bad Request', details?: unknown) {
    super(message, 400, 'BAD_REQUEST', true, details);
  }
}

// 401 Unauthorized
export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED', true);
  }
}

// 403 Forbidden
export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 403, 'FORBIDDEN', true);
  }
}

// 404 Not Found
export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found') {
    super(message, 404, 'NOT_FOUND', true);
  }
}

// 409 Conflict
export class ConflictError extends AppError {
  constructor(message: string = 'Resource conflict') {
    super(message, 409, 'CONFLICT', true);
  }
}

// 422 Unprocessable Entity
export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed', details?: unknown) {
    super(message, 422, 'VALIDATION_ERROR', true, details);
  }
}

// 429 Too Many Requests
export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED', true);
  }
}

// 500 Internal Server Error
export class InternalError extends AppError {
  constructor(message: string = 'Internal server error') {
    super(message, 500, 'INTERNAL_ERROR', false);
  }
}

// 503 Service Unavailable
export class ServiceUnavailableError extends AppError {
  constructor(message: string = 'Service temporarily unavailable') {
    super(message, 503, 'SERVICE_UNAVAILABLE', true);
  }
}

// Authentication specific errors
export class InvalidCredentialsError extends AppError {
  constructor() {
    super('Invalid credentials', 401, 'INVALID_CREDENTIALS', true);
  }
}

export class AccountLockedError extends AppError {
  constructor(lockedUntil?: Date) {
    const message = lockedUntil
      ? `Account locked until ${lockedUntil.toISOString()}`
      : 'Account is locked';
    super(message, 423, 'ACCOUNT_LOCKED', true);
  }
}

export class AccountInactiveError extends AppError {
  constructor() {
    super('Account is inactive', 403, 'ACCOUNT_INACTIVE', true);
  }
}

export class TokenExpiredError extends AppError {
  constructor() {
    super('Token has expired', 401, 'TOKEN_EXPIRED', true);
  }
}

export class TokenInvalidError extends AppError {
  constructor() {
    super('Invalid token', 401, 'TOKEN_INVALID', true);
  }
}

export class TokenRevokedError extends AppError {
  constructor() {
    super('Token has been revoked', 401, 'TOKEN_REVOKED', true);
  }
}

// School/Tenant specific errors
export class SchoolNotFoundError extends AppError {
  constructor() {
    super('School not found', 404, 'SCHOOL_NOT_FOUND', true);
  }
}

export class SchoolInactiveError extends AppError {
  constructor() {
    super('School is currently inactive', 403, 'SCHOOL_INACTIVE', true);
  }
}

// AI specific errors
export class AITokenLimitExceededError extends AppError {
  constructor() {
    super('Daily AI token limit exceeded', 429, 'AI_TOKEN_LIMIT_EXCEEDED', true);
  }
}

export class AIServiceError extends AppError {
  constructor(message: string = 'AI service error') {
    super(message, 503, 'AI_SERVICE_ERROR', true);
  }
}

// Assignment/Submission errors
export class SubmissionClosedError extends AppError {
  constructor() {
    super('Assignment submission is closed', 403, 'SUBMISSION_CLOSED', true);
  }
}

export class AlreadySubmittedError extends AppError {
  constructor() {
    super('Assignment already submitted', 409, 'ALREADY_SUBMITTED', true);
  }
}

// Quiz errors
export class QuizNotAvailableError extends AppError {
  constructor() {
    super('Quiz is not available', 403, 'QUIZ_NOT_AVAILABLE', true);
  }
}

export class QuizAlreadyCompletedError extends AppError {
  constructor() {
    super('Quiz has already been completed', 409, 'QUIZ_ALREADY_COMPLETED', true);
  }
}

export class QuizTimeLimitExceededError extends AppError {
  constructor() {
    super('Quiz time limit exceeded', 403, 'QUIZ_TIME_EXCEEDED', true);
  }
}

/**
 * Check if error is operational (expected) vs programming error
 */
export function isOperationalError(error: Error): boolean {
  if (error instanceof AppError) {
    return error.isOperational;
  }
  return false;
}

export default {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  RateLimitError,
  InternalError,
  ServiceUnavailableError,
  InvalidCredentialsError,
  AccountLockedError,
  AccountInactiveError,
  TokenExpiredError,
  TokenInvalidError,
  TokenRevokedError,
  SchoolNotFoundError,
  SchoolInactiveError,
  AITokenLimitExceededError,
  AIServiceError,
  SubmissionClosedError,
  AlreadySubmittedError,
  QuizNotAvailableError,
  QuizAlreadyCompletedError,
  QuizTimeLimitExceededError,
  isOperationalError,
};
