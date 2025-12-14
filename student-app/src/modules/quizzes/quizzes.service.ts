import { query, withTransaction } from '../../database/connection';
import { logger, logAudit } from '../../utils/logger';
import {
  NotFoundError,
  QuizNotAvailableError,
  QuizAlreadyCompletedError,
  QuizTimeLimitExceededError,
  BadRequestError,
} from '../../utils/errors';
import {
  QuizListItem,
  QuizDetail,
  QuizQuestionForStudent,
  QuizResult,
  QuizQuestionResult,
  QuestionType,
  PaginatedResponse,
  PaginationParams,
  Grade,
} from '../../types';

interface QuizRow {
  id: string;
  title: string;
  description: string | null;
  time_limit_minutes: number;
  total_questions: number;
  total_points: number;
  passing_score: number;
  shuffle_questions: boolean;
  show_results: boolean;
  status: string;
  subject_name: string;
  attempt_id: string | null;
  attempt_score: number | null;
  attempt_completed: boolean;
}

interface QuestionRow {
  id: string;
  question_type: QuestionType;
  question_text: string;
  options: string[] | null;
  correct_answer: string;
  explanation: string | null;
  points: number;
  order_index: number;
}

interface AttemptRow {
  id: string;
  quiz_id: string;
  started_at: Date;
  completed_at: Date | null;
  score: number | null;
  total_points: number;
  time_taken_seconds: number | null;
  answers: Array<{
    questionId: string;
    selectedAnswer: string;
    isCorrect: boolean;
    pointsEarned: number;
  }>;
}

/**
 * Quizzes Service
 * Handles practice quiz functionality
 */
export class QuizzesService {
  /**
   * Get available quizzes for a student
   */
  async getQuizzes(
    studentId: string,
    schoolId: string,
    grade: Grade,
    section: string,
    options: PaginationParams & { subjectId?: string; status?: string }
  ): Promise<PaginatedResponse<QuizListItem>> {
    const { page = 1, limit = 20, subjectId, status } = options;
    const offset = (page - 1) * limit;

    const conditions: string[] = [
      'q.school_id = $1',
      'q.grade = $2',
      "(q.section IS NULL OR q.section = $3)",
      "q.status = 'active'",
    ];
    const params: unknown[] = [schoolId, grade, section];
    let paramIndex = 4;

    if (subjectId) {
      conditions.push(`q.subject_id = $${paramIndex}`);
      params.push(subjectId);
      paramIndex++;
    }

    // Filter by attempt status
    let statusCondition = '';
    if (status === 'available') {
      statusCondition = 'AND qa.id IS NULL';
    } else if (status === 'in_progress') {
      statusCondition = 'AND qa.id IS NOT NULL AND qa.completed_at IS NULL';
    } else if (status === 'completed') {
      statusCondition = 'AND qa.completed_at IS NOT NULL';
    }

    const whereClause = conditions.join(' AND ');

    // Get count
    const countResult = await query<{ count: string }>(
      `SELECT COUNT(DISTINCT q.id) as count
       FROM quizzes q
       LEFT JOIN quiz_attempts qa ON q.id = qa.quiz_id AND qa.student_id = $${paramIndex}
       WHERE ${whereClause} ${statusCondition}`,
      [...params, studentId]
    );
    const total = parseInt(countResult.rows[0].count);

    // Get quizzes
    const result = await query<QuizRow>(
      `SELECT DISTINCT ON (q.id)
        q.id,
        q.title,
        q.time_limit_minutes,
        q.total_questions,
        q.total_points,
        q.status,
        s.name as subject_name,
        qa.id as attempt_id,
        qa.score as attempt_score,
        qa.completed_at IS NOT NULL as attempt_completed
      FROM quizzes q
      JOIN subjects s ON q.subject_id = s.id
      LEFT JOIN quiz_attempts qa ON q.id = qa.quiz_id AND qa.student_id = $${paramIndex}
      WHERE ${whereClause} ${statusCondition}
      ORDER BY q.id, qa.started_at DESC
      LIMIT $${paramIndex + 1} OFFSET $${paramIndex + 2}`,
      [...params, studentId, limit, offset]
    );

    const quizzes: QuizListItem[] = result.rows.map((row) => {
      let attemptStatus: 'not_started' | 'in_progress' | 'completed' = 'not_started';
      if (row.attempt_id) {
        attemptStatus = row.attempt_completed ? 'completed' : 'in_progress';
      }

      return {
        id: row.id,
        title: row.title,
        subject: row.subject_name,
        totalQuestions: row.total_questions,
        timeLimitMinutes: row.time_limit_minutes,
        status: row.status,
        attemptStatus,
        score: row.attempt_score || undefined,
      };
    });

    return {
      data: quizzes,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Start a quiz attempt
   */
  async startQuiz(
    quizId: string,
    studentId: string,
    schoolId: string
  ): Promise<QuizDetail> {
    // 1. Get quiz details
    const quizResult = await query<QuizRow>(
      `SELECT q.id, q.title, q.description, q.time_limit_minutes,
              q.total_questions, q.total_points, q.shuffle_questions,
              q.show_results, q.status,
              s.name as subject_name
       FROM quizzes q
       JOIN subjects s ON q.subject_id = s.id
       WHERE q.id = $1 AND q.school_id = $2 AND q.status = 'active'`,
      [quizId, schoolId]
    );

    if (quizResult.rows.length === 0) {
      throw new NotFoundError('Quiz not found');
    }

    const quiz = quizResult.rows[0];

    // 2. Check for existing completed attempt
    const existingAttempt = await query<AttemptRow>(
      `SELECT id, completed_at FROM quiz_attempts
       WHERE quiz_id = $1 AND student_id = $2
       ORDER BY started_at DESC LIMIT 1`,
      [quizId, studentId]
    );

    if (existingAttempt.rows.length > 0 && existingAttempt.rows[0].completed_at) {
      throw new QuizAlreadyCompletedError();
    }

    // 3. Check if there's an in-progress attempt
    let attemptId: string;
    if (existingAttempt.rows.length > 0 && !existingAttempt.rows[0].completed_at) {
      // Resume existing attempt
      attemptId = existingAttempt.rows[0].id;

      // Check if time has expired
      const attempt = await query<{ started_at: Date }>(
        `SELECT started_at FROM quiz_attempts WHERE id = $1`,
        [attemptId]
      );
      const startedAt = new Date(attempt.rows[0].started_at);
      const elapsedMinutes = (Date.now() - startedAt.getTime()) / (1000 * 60);

      if (elapsedMinutes > quiz.time_limit_minutes) {
        // Auto-complete with zero score
        await this.autoCompleteExpiredQuiz(attemptId);
        throw new QuizTimeLimitExceededError();
      }
    } else {
      // Create new attempt
      const newAttempt = await query<{ id: string }>(
        `INSERT INTO quiz_attempts (quiz_id, student_id, total_points)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [quizId, studentId, quiz.total_points]
      );
      attemptId = newAttempt.rows[0].id;

      logAudit('quiz_started', studentId, schoolId, { quizId, attemptId });
    }

    // 4. Get questions
    const questionsResult = await query<QuestionRow>(
      `SELECT id, question_type, question_text, options, points, order_index
       FROM quiz_questions
       WHERE quiz_id = $1
       ORDER BY ${quiz.shuffle_questions ? 'RANDOM()' : 'order_index'}`,
      [quizId]
    );

    const questions: QuizQuestionForStudent[] = questionsResult.rows.map((q) => ({
      id: q.id,
      questionType: q.question_type,
      questionText: q.question_text,
      options: q.options || undefined,
      points: q.points,
    }));

    return {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description || undefined,
      subject: quiz.subject_name,
      timeLimitMinutes: quiz.time_limit_minutes,
      totalQuestions: quiz.total_questions,
      totalPoints: quiz.total_points,
      questions,
    };
  }

  /**
   * Submit quiz answers
   */
  async submitQuiz(
    quizId: string,
    studentId: string,
    schoolId: string,
    answers: Array<{ questionId: string; answer: string }>
  ): Promise<QuizResult> {
    // 1. Get the active attempt
    const attemptResult = await query<AttemptRow>(
      `SELECT id, started_at, completed_at, total_points
       FROM quiz_attempts
       WHERE quiz_id = $1 AND student_id = $2 AND completed_at IS NULL
       ORDER BY started_at DESC LIMIT 1`,
      [quizId, studentId]
    );

    if (attemptResult.rows.length === 0) {
      throw new BadRequestError('No active quiz attempt found');
    }

    const attempt = attemptResult.rows[0];
    const startedAt = new Date(attempt.started_at);
    const timeTakenSeconds = Math.floor((Date.now() - startedAt.getTime()) / 1000);

    // 2. Get quiz details
    const quizResult = await query<{ time_limit_minutes: number; passing_score: number; show_results: boolean }>(
      `SELECT time_limit_minutes, passing_score, show_results FROM quizzes WHERE id = $1`,
      [quizId]
    );
    const quiz = quizResult.rows[0];

    // 3. Check time limit (allow 30 second grace period)
    const maxTimeSeconds = (quiz.time_limit_minutes * 60) + 30;
    if (timeTakenSeconds > maxTimeSeconds) {
      await this.autoCompleteExpiredQuiz(attempt.id);
      throw new QuizTimeLimitExceededError();
    }

    // 4. Get correct answers
    const questionsResult = await query<QuestionRow>(
      `SELECT id, correct_answer, points, explanation, question_text
       FROM quiz_questions WHERE quiz_id = $1`,
      [quizId]
    );

    const correctAnswers = new Map(
      questionsResult.rows.map((q) => [q.id, { answer: q.correct_answer, points: q.points, explanation: q.explanation, text: q.question_text }])
    );

    // 5. Grade answers
    let totalScore = 0;
    const gradedAnswers: Array<{
      questionId: string;
      selectedAnswer: string;
      isCorrect: boolean;
      pointsEarned: number;
    }> = [];
    const questionResults: QuizQuestionResult[] = [];

    for (const answer of answers) {
      const correct = correctAnswers.get(answer.questionId);
      if (!correct) continue;

      const isCorrect = this.compareAnswers(answer.answer, correct.answer);
      const pointsEarned = isCorrect ? correct.points : 0;
      totalScore += pointsEarned;

      gradedAnswers.push({
        questionId: answer.questionId,
        selectedAnswer: answer.answer,
        isCorrect,
        pointsEarned,
      });

      if (quiz.show_results) {
        questionResults.push({
          questionId: answer.questionId,
          questionText: correct.text,
          yourAnswer: answer.answer,
          correctAnswer: correct.answer,
          isCorrect,
          pointsEarned,
          explanation: correct.explanation || undefined,
        });
      }
    }

    // 6. Update attempt
    await query(
      `UPDATE quiz_attempts
       SET completed_at = CURRENT_TIMESTAMP,
           score = $1,
           time_taken_seconds = $2,
           answers = $3
       WHERE id = $4`,
      [totalScore, timeTakenSeconds, JSON.stringify(gradedAnswers), attempt.id]
    );

    logAudit('quiz_submitted', studentId, schoolId, {
      quizId,
      attemptId: attempt.id,
      score: totalScore,
      totalPoints: attempt.total_points,
    });

    const percentage = Math.round((totalScore / attempt.total_points) * 100);
    const passed = percentage >= quiz.passing_score;

    return {
      quizId,
      score: totalScore,
      totalPoints: attempt.total_points,
      percentage,
      passed,
      timeTakenSeconds,
      results: quiz.show_results ? questionResults : undefined,
    };
  }

  /**
   * Get quiz result for a completed attempt
   */
  async getQuizResult(
    quizId: string,
    studentId: string
  ): Promise<QuizResult | null> {
    const result = await query<AttemptRow & { passing_score: number; show_results: boolean }>(
      `SELECT qa.id, qa.score, qa.total_points, qa.time_taken_seconds, qa.answers,
              q.passing_score, q.show_results
       FROM quiz_attempts qa
       JOIN quizzes q ON qa.quiz_id = q.id
       WHERE qa.quiz_id = $1 AND qa.student_id = $2 AND qa.completed_at IS NOT NULL
       ORDER BY qa.completed_at DESC LIMIT 1`,
      [quizId, studentId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const attempt = result.rows[0];
    const percentage = Math.round(((attempt.score || 0) / attempt.total_points) * 100);

    return {
      quizId,
      score: attempt.score || 0,
      totalPoints: attempt.total_points,
      percentage,
      passed: percentage >= attempt.passing_score,
      timeTakenSeconds: attempt.time_taken_seconds || 0,
      results: attempt.show_results ? await this.getDetailedResults(quizId, attempt.answers) : undefined,
    };
  }

  /**
   * Get detailed question results
   */
  private async getDetailedResults(
    quizId: string,
    answers: Array<{ questionId: string; selectedAnswer: string; isCorrect: boolean; pointsEarned: number }>
  ): Promise<QuizQuestionResult[]> {
    const questionsResult = await query<QuestionRow>(
      `SELECT id, question_text, correct_answer, explanation
       FROM quiz_questions WHERE quiz_id = $1`,
      [quizId]
    );

    const questionMap = new Map(
      questionsResult.rows.map((q) => [q.id, q])
    );

    return answers.map((a) => {
      const question = questionMap.get(a.questionId);
      return {
        questionId: a.questionId,
        questionText: question?.question_text || '',
        yourAnswer: a.selectedAnswer,
        correctAnswer: question?.correct_answer || '',
        isCorrect: a.isCorrect,
        pointsEarned: a.pointsEarned,
        explanation: question?.explanation || undefined,
      };
    });
  }

  /**
   * Auto-complete expired quiz with zero score
   */
  private async autoCompleteExpiredQuiz(attemptId: string): Promise<void> {
    await query(
      `UPDATE quiz_attempts
       SET completed_at = CURRENT_TIMESTAMP, score = 0
       WHERE id = $1`,
      [attemptId]
    );
  }

  /**
   * Compare answers (case-insensitive, trimmed)
   */
  private compareAnswers(submitted: string, correct: string): boolean {
    const normalize = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ');
    return normalize(submitted) === normalize(correct);
  }

  /**
   * Get student's quiz statistics
   */
  async getQuizStats(studentId: string): Promise<{
    totalAttempts: number;
    completed: number;
    averageScore: number;
    passRate: number;
  }> {
    const result = await query<{
      total_attempts: string;
      completed: string;
      avg_percentage: string;
      pass_count: string;
    }>(
      `SELECT
        COUNT(*) as total_attempts,
        COUNT(*) FILTER (WHERE qa.completed_at IS NOT NULL) as completed,
        AVG(CASE WHEN qa.completed_at IS NOT NULL THEN (qa.score::float / qa.total_points * 100) END) as avg_percentage,
        COUNT(*) FILTER (WHERE qa.completed_at IS NOT NULL AND (qa.score::float / qa.total_points * 100) >= q.passing_score) as pass_count
       FROM quiz_attempts qa
       JOIN quizzes q ON qa.quiz_id = q.id
       WHERE qa.student_id = $1`,
      [studentId]
    );

    const stats = result.rows[0];
    const completed = parseInt(stats.completed) || 0;

    return {
      totalAttempts: parseInt(stats.total_attempts) || 0,
      completed,
      averageScore: Math.round(parseFloat(stats.avg_percentage) || 0),
      passRate: completed > 0 ? Math.round((parseInt(stats.pass_count) / completed) * 100) : 0,
    };
  }
}

export const quizzesService = new QuizzesService();
export default quizzesService;
