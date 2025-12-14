import { Request } from 'express';

// ============================================
// ENUMS
// ============================================

export enum UserRole {
  STUDENT = 'student',
  PARENT = 'parent',
}

export enum AccountStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  PENDING = 'pending',
}

export enum Grade {
  GRADE_5 = '5',
  GRADE_6 = '6',
  GRADE_7 = '7',
  GRADE_8 = '8',
}

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  LATE = 'late',
  EXCUSED = 'excused',
}

export enum AttendanceSource {
  TEACHER = 'teacher',
  AI_FACIAL = 'ai_facial',
  MANUAL = 'manual',
}

export enum AssignmentStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  CLOSED = 'closed',
}

export enum SubmissionStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  LATE = 'late',
  GRADED = 'graded',
}

export enum QuizStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

export enum QuestionType {
  MULTIPLE_CHOICE = 'multiple_choice',
  TRUE_FALSE = 'true_false',
  SHORT_ANSWER = 'short_answer',
  FILL_BLANK = 'fill_blank',
}

export enum NotificationType {
  ASSIGNMENT = 'assignment',
  QUIZ = 'quiz',
  ATTENDANCE = 'attendance',
  ANNOUNCEMENT = 'announcement',
  SYSTEM = 'system',
}

export enum NotificationStatus {
  UNREAD = 'unread',
  READ = 'read',
  ARCHIVED = 'archived',
}

export enum DoubtStatus {
  PENDING = 'pending',
  RESOLVED = 'resolved',
  FLAGGED = 'flagged',
}

// ============================================
// INTERFACES - Database Models
// ============================================

export interface School {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone: string;
  email: string;
  timezone: string;
  logoUrl?: string;
  isActive: boolean;
  settings: SchoolSettings;
  createdAt: Date;
  updatedAt: Date;
}

export interface SchoolSettings {
  aiEnabled: boolean;
  maxAiTokensPerDay: number;
  allowLateSubmissions: boolean;
  gradingScale: string;
}

export interface Student {
  id: string;
  schoolId: string;
  studentId: string; // School-assigned ID
  firstName: string;
  lastName: string;
  email?: string;
  grade: Grade;
  section: string;
  rollNumber: string;
  parentEmail: string;
  parentName?: string;
  dateOfBirth?: Date;
  profilePictureUrl?: string;
  accountStatus: AccountStatus;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface StudentAuth {
  id: string;
  studentId: string;
  passwordHash: string;
  passwordChangedAt?: Date;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  refreshToken?: string;
  refreshTokenExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Parent {
  id: string;
  schoolId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  accountStatus: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudentParent {
  id: string;
  studentId: string;
  parentId: string;
  relationship: string;
  isPrimary: boolean;
  createdAt: Date;
}

export interface Subject {
  id: string;
  schoolId: string;
  name: string;
  code: string;
  description?: string;
  gradeLevel: Grade;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Attendance {
  id: string;
  studentId: string;
  schoolId: string;
  date: Date;
  status: AttendanceStatus;
  source: AttendanceSource;
  checkInTime?: Date;
  checkOutTime?: Date;
  remarks?: string;
  recordedBy?: string;
  createdAt: Date;
  // Attendance records are immutable - no updatedAt
}

export interface Assignment {
  id: string;
  schoolId: string;
  subjectId: string;
  teacherId: string;
  title: string;
  description: string;
  instructions?: string;
  attachmentUrls: string[];
  grade: Grade;
  section?: string;
  dueDate: Date;
  maxScore: number;
  status: AssignmentStatus;
  allowLateSubmission: boolean;
  latePenaltyPercent?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  content?: string;
  attachmentUrls: string[];
  submittedAt: Date;
  status: SubmissionStatus;
  score?: number;
  feedback?: string;
  gradedAt?: Date;
  gradedBy?: string;
  isLate: boolean;
  createdAt: Date;
  // Submissions are append-only, no updates to content
}

export interface Quiz {
  id: string;
  schoolId: string;
  subjectId: string;
  teacherId: string;
  title: string;
  description?: string;
  grade: Grade;
  section?: string;
  timeLimitMinutes: number;
  totalQuestions: number;
  totalPoints: number;
  passingScore: number;
  shuffleQuestions: boolean;
  showResults: boolean;
  status: QuizStatus;
  startDate?: Date;
  endDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizQuestion {
  id: string;
  quizId: string;
  questionType: QuestionType;
  questionText: string;
  options?: string[]; // For multiple choice
  correctAnswer: string;
  explanation?: string;
  points: number;
  orderIndex: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  studentId: string;
  startedAt: Date;
  completedAt?: Date;
  score?: number;
  totalPoints: number;
  timeTakenSeconds?: number;
  answers: QuizAnswer[];
  createdAt: Date;
}

export interface QuizAnswer {
  questionId: string;
  selectedAnswer: string;
  isCorrect: boolean;
  pointsEarned: number;
}

export interface DoubtInteraction {
  id: string;
  studentId: string;
  schoolId: string;
  subjectId?: string;
  questionText: string;
  questionImageUrl?: string;
  aiResponse: string;
  tokensUsed: number;
  grade: Grade;
  status: DoubtStatus;
  flagReason?: string;
  sessionId: string;
  createdAt: Date;
}

export interface Notification {
  id: string;
  schoolId: string;
  studentId: string;
  type: NotificationType;
  title: string;
  message: string;
  referenceId?: string; // ID of related entity (assignment, quiz, etc.)
  referenceType?: string;
  status: NotificationStatus;
  readAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
}

export interface AuditLog {
  id: string;
  schoolId: string;
  userId: string;
  userRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

export interface RefreshTokenBlacklist {
  id: string;
  tokenHash: string;
  studentId: string;
  expiresAt: Date;
  revokedAt: Date;
  reason: string;
}

// ============================================
// INTERFACES - Request/Response Types
// ============================================

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    studentId: string;
    schoolId: string;
    role: UserRole;
    grade: Grade;
  };
}

export interface LoginRequest {
  schoolCode: string;
  studentId: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  student: StudentProfile;
}

export interface StudentProfile {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  email?: string;
  grade: Grade;
  section: string;
  rollNumber: string;
  schoolName: string;
  profilePictureUrl?: string;
}

export interface AttendanceRecord {
  date: string;
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  remarks?: string;
}

export interface AttendanceSummary {
  totalDays: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendancePercentage: number;
}

export interface AssignmentListItem {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  status: string;
  maxScore: number;
  submissionStatus?: SubmissionStatus;
  score?: number;
}

export interface AssignmentDetail {
  id: string;
  title: string;
  description: string;
  instructions?: string;
  attachmentUrls: string[];
  subject: string;
  dueDate: string;
  maxScore: number;
  allowLateSubmission: boolean;
  latePenaltyPercent?: number;
  submission?: SubmissionDetail;
}

export interface SubmissionDetail {
  id: string;
  content?: string;
  attachmentUrls: string[];
  submittedAt: string;
  status: SubmissionStatus;
  score?: number;
  feedback?: string;
  isLate: boolean;
}

export interface DoubtRequest {
  question: string;
  subjectId?: string;
  imageBase64?: string;
}

export interface DoubtResponse {
  id: string;
  response: string;
  tokensUsed: number;
  remainingTokensToday: number;
}

export interface QuizListItem {
  id: string;
  title: string;
  subject: string;
  totalQuestions: number;
  timeLimitMinutes: number;
  status: string;
  attemptStatus?: 'not_started' | 'in_progress' | 'completed';
  score?: number;
}

export interface QuizDetail {
  id: string;
  title: string;
  description?: string;
  subject: string;
  timeLimitMinutes: number;
  totalQuestions: number;
  totalPoints: number;
  questions: QuizQuestionForStudent[];
}

export interface QuizQuestionForStudent {
  id: string;
  questionType: QuestionType;
  questionText: string;
  options?: string[];
  points: number;
}

export interface QuizSubmitRequest {
  quizId: string;
  answers: { questionId: string; answer: string }[];
}

export interface QuizResult {
  quizId: string;
  score: number;
  totalPoints: number;
  percentage: number;
  passed: boolean;
  timeTakenSeconds: number;
  results?: QuizQuestionResult[];
}

export interface QuizQuestionResult {
  questionId: string;
  questionText: string;
  yourAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  pointsEarned: number;
  explanation?: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  status: NotificationStatus;
  createdAt: string;
  referenceId?: string;
  referenceType?: string;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    timestamp: string;
    requestId?: string;
  };
}
