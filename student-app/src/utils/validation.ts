import Joi from 'joi';
import { ValidationError } from './errors';

/**
 * Common validation schemas
 */

// UUID validation
export const uuidSchema = Joi.string().uuid({ version: 'uuidv4' });

// Pagination
export const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

// Date range
export const dateRangeSchema = Joi.object({
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')),
});

// Grade validation (5-8)
export const gradeSchema = Joi.string().valid('5', '6', '7', '8');

// School code
export const schoolCodeSchema = Joi.string()
  .alphanum()
  .min(4)
  .max(20)
  .uppercase();

// Student ID
export const studentIdSchema = Joi.string()
  .alphanum()
  .min(3)
  .max(20);

// Password validation
export const passwordSchema = Joi.string()
  .min(8)
  .max(128)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
  .messages({
    'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, and one number',
    'string.min': 'Password must be at least 8 characters long',
  });

// Email validation
export const emailSchema = Joi.string()
  .email()
  .max(255)
  .lowercase();

// Safe text (no HTML/scripts)
export const safeTextSchema = Joi.string()
  .max(10000)
  .replace(/<[^>]*>/g, ''); // Strip HTML tags

// File upload validation
export const fileUploadSchema = Joi.object({
  filename: Joi.string().max(255).required(),
  mimetype: Joi.string().valid(
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ).required(),
  size: Joi.number().max(10 * 1024 * 1024), // 10MB max
});

/**
 * Authentication schemas
 */
export const loginSchema = Joi.object({
  schoolCode: schoolCodeSchema.required(),
  studentId: studentIdSchema.required(),
  password: Joi.string().required(), // Don't validate format on login
});

export const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: passwordSchema.required(),
  confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required()
    .messages({ 'any.only': 'Passwords do not match' }),
});

/**
 * Student profile schemas
 */
export const updateProfileSchema = Joi.object({
  // Students can only update limited fields
  profilePictureUrl: Joi.string().uri().max(500).allow(null),
});

/**
 * Attendance schemas
 */
export const attendanceQuerySchema = Joi.object({
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().min(Joi.ref('startDate')),
  status: Joi.string().valid('present', 'absent', 'late', 'excused'),
}).concat(paginationSchema);

/**
 * Assignment schemas
 */
export const assignmentQuerySchema = Joi.object({
  subjectId: uuidSchema,
  status: Joi.string().valid('pending', 'submitted', 'graded', 'overdue'),
  sortBy: Joi.string().valid('dueDate', 'createdAt', 'title'),
  sortOrder: Joi.string().valid('asc', 'desc'),
}).concat(paginationSchema);

export const submissionSchema = Joi.object({
  assignmentId: uuidSchema.required(),
  content: safeTextSchema.allow(''),
  // attachmentUrls validated separately after file upload
});

/**
 * AI Doubt schemas
 */
export const doubtRequestSchema = Joi.object({
  question: Joi.string()
    .min(10)
    .max(2000)
    .required()
    .messages({
      'string.min': 'Please provide more details about your question',
      'string.max': 'Question is too long. Please be more concise.',
    }),
  subjectId: uuidSchema,
  // Image handled separately
});

/**
 * Quiz schemas
 */
export const quizQuerySchema = Joi.object({
  subjectId: uuidSchema,
  status: Joi.string().valid('available', 'in_progress', 'completed'),
}).concat(paginationSchema);

export const quizStartSchema = Joi.object({
  quizId: uuidSchema.required(),
});

export const quizSubmitSchema = Joi.object({
  quizId: uuidSchema.required(),
  answers: Joi.array()
    .items(
      Joi.object({
        questionId: uuidSchema.required(),
        answer: Joi.string().max(1000).required(),
      })
    )
    .min(1)
    .required(),
});

/**
 * Notification schemas
 */
export const notificationQuerySchema = Joi.object({
  type: Joi.string().valid('assignment', 'quiz', 'attendance', 'announcement', 'system'),
  status: Joi.string().valid('unread', 'read', 'archived'),
}).concat(paginationSchema);

export const markNotificationReadSchema = Joi.object({
  notificationIds: Joi.array().items(uuidSchema).min(1).max(100).required(),
});

/**
 * Validation helper function
 */
export function validate<T>(
  schema: Joi.Schema,
  data: unknown,
  options: Joi.ValidationOptions = {}
): T {
  const defaultOptions: Joi.ValidationOptions = {
    abortEarly: false,
    stripUnknown: true,
    ...options,
  };

  const { error, value } = schema.validate(data, defaultOptions);

  if (error) {
    const details = error.details.map((d) => ({
      field: d.path.join('.'),
      message: d.message,
    }));
    throw new ValidationError('Validation failed', details);
  }

  return value as T;
}

/**
 * Async validation wrapper for middleware
 */
export function validateRequest(schema: Joi.Schema, property: 'body' | 'query' | 'params' = 'body') {
  return (req: { [key: string]: unknown }, _res: unknown, next: (err?: Error) => void) => {
    try {
      req[property] = validate(schema, req[property]);
      next();
    } catch (error) {
      next(error as Error);
    }
  };
}

export default {
  // Schemas
  uuidSchema,
  paginationSchema,
  dateRangeSchema,
  gradeSchema,
  schoolCodeSchema,
  studentIdSchema,
  passwordSchema,
  emailSchema,
  safeTextSchema,
  fileUploadSchema,
  loginSchema,
  refreshTokenSchema,
  changePasswordSchema,
  updateProfileSchema,
  attendanceQuerySchema,
  assignmentQuerySchema,
  submissionSchema,
  doubtRequestSchema,
  quizQuerySchema,
  quizStartSchema,
  quizSubmitSchema,
  notificationQuerySchema,
  markNotificationReadSchema,
  // Functions
  validate,
  validateRequest,
};
