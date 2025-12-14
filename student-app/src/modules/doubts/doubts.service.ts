import OpenAI from 'openai';
import crypto from 'crypto';
import { query, withTransaction } from '../../database/connection';
import { config } from '../../config';
import { logger, logAudit } from '../../utils/logger';
import {
  AITokenLimitExceededError,
  AIServiceError,
  BadRequestError,
} from '../../utils/errors';
import { DoubtResponse, Grade } from '../../types';
import {
  getSystemPrompt,
  detectCheatingAttempt,
  getCheatingResponse,
} from './ai-prompts';

// Initialize OpenAI client
const openai = config.ai.openaiApiKey
  ? new OpenAI({ apiKey: config.ai.openaiApiKey })
  : null;

interface DoubtInteractionRow {
  id: string;
  question_text: string;
  ai_response: string;
  tokens_used: number;
  created_at: Date;
  subject_name?: string;
}

interface TokenUsageRow {
  tokens_used: number;
  request_count: number;
}

/**
 * AI Doubt Solving Service
 * Handles student doubt resolution with strict anti-cheating measures
 */
export class DoubtsService {
  /**
   * Process a student doubt and get AI response
   */
  async askDoubt(
    studentId: string,
    schoolId: string,
    grade: Grade,
    question: string,
    subjectId?: string,
    imageBase64?: string
  ): Promise<DoubtResponse> {
    // 1. Check if AI is enabled for this school
    const schoolResult = await query<{ settings: { aiEnabled: boolean; maxAiTokensPerDay: number } }>(
      `SELECT settings FROM schools WHERE id = $1`,
      [schoolId]
    );

    if (schoolResult.rows.length === 0 || !schoolResult.rows[0].settings.aiEnabled) {
      throw new BadRequestError('AI doubt solving is not enabled for your school');
    }

    const maxDailyTokens = schoolResult.rows[0].settings.maxAiTokensPerDay || config.ai.dailyTokenLimitPerStudent;

    // 2. Check daily token usage
    const usageResult = await query<TokenUsageRow>(
      `SELECT tokens_used, request_count
       FROM ai_token_usage
       WHERE student_id = $1 AND date = CURRENT_DATE`,
      [studentId]
    );

    const currentUsage = usageResult.rows[0]?.tokens_used || 0;
    const remainingTokens = maxDailyTokens - currentUsage;

    if (remainingTokens <= 0) {
      throw new AITokenLimitExceededError();
    }

    // 3. Detect cheating attempt
    const cheatingCheck = detectCheatingAttempt(question);
    if (cheatingCheck.isSuspicious) {
      logger.warn('Cheating attempt detected', {
        studentId,
        reason: cheatingCheck.reason,
        question: question.substring(0, 100),
      });

      // Return a polite refusal (still counts toward usage to prevent abuse)
      const cheatingResponse = getCheatingResponse(grade);

      // Log the flagged interaction
      await this.logInteraction(
        studentId,
        schoolId,
        question,
        cheatingResponse,
        50, // Minimal token count for flagged responses
        grade,
        subjectId,
        'flagged',
        cheatingCheck.reason
      );

      return {
        id: crypto.randomUUID(),
        response: cheatingResponse,
        tokensUsed: 50,
        remainingTokensToday: remainingTokens - 50,
      };
    }

    // 4. Get subject name if provided
    let subjectName: string | undefined;
    if (subjectId) {
      const subjectResult = await query<{ name: string }>(
        `SELECT name FROM subjects WHERE id = $1`,
        [subjectId]
      );
      subjectName = subjectResult.rows[0]?.name;
    }

    // 5. Build AI request
    if (!openai) {
      throw new AIServiceError('AI service is not configured');
    }

    const systemPrompt = getSystemPrompt(grade, subjectName);

    try {
      // 6. Make AI request
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question },
      ];

      // Add image if provided (for image-based questions)
      if (imageBase64) {
        messages[1] = {
          role: 'user',
          content: [
            { type: 'text', text: question },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
                detail: 'low', // Use low detail to reduce tokens
              },
            },
          ],
        };
      }

      const completion = await openai.chat.completions.create({
        model: config.ai.model,
        messages,
        max_tokens: Math.min(config.ai.maxTokensPerRequest, remainingTokens),
        temperature: 0.7,
        presence_penalty: 0.1,
        frequency_penalty: 0.1,
      });

      const response = completion.choices[0]?.message?.content || 'I apologize, but I could not generate a response. Please try rephrasing your question.';
      const tokensUsed = completion.usage?.total_tokens || 0;

      // 7. Log the interaction
      const interactionId = await this.logInteraction(
        studentId,
        schoolId,
        question,
        response,
        tokensUsed,
        grade,
        subjectId,
        'resolved'
      );

      // 8. Update token usage
      await this.updateTokenUsage(studentId, schoolId, tokensUsed);

      logAudit('ai_doubt_asked', studentId, schoolId, {
        subjectId,
        tokensUsed,
        interactionId,
      });

      return {
        id: interactionId,
        response,
        tokensUsed,
        remainingTokensToday: remainingTokens - tokensUsed,
      };
    } catch (error) {
      logger.error('AI service error', { error, studentId });

      if (error instanceof OpenAI.APIError) {
        throw new AIServiceError(`AI service error: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Log doubt interaction to database
   */
  private async logInteraction(
    studentId: string,
    schoolId: string,
    question: string,
    response: string,
    tokensUsed: number,
    grade: Grade,
    subjectId?: string,
    status: 'pending' | 'resolved' | 'flagged' = 'resolved',
    flagReason?: string
  ): Promise<string> {
    const sessionId = crypto.randomUUID();

    const result = await query<{ id: string }>(
      `INSERT INTO doubt_interactions (
        student_id, school_id, subject_id, question_text,
        ai_response, tokens_used, grade, status, flag_reason,
        session_id, model_used
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id`,
      [
        studentId,
        schoolId,
        subjectId || null,
        question,
        response,
        tokensUsed,
        grade,
        status,
        flagReason || null,
        sessionId,
        config.ai.model,
      ]
    );

    return result.rows[0].id;
  }

  /**
   * Update daily token usage
   */
  private async updateTokenUsage(
    studentId: string,
    schoolId: string,
    tokensUsed: number
  ): Promise<void> {
    await query(
      `INSERT INTO ai_token_usage (student_id, school_id, tokens_used, request_count)
       VALUES ($1, $2, $3, 1)
       ON CONFLICT (student_id, date)
       DO UPDATE SET
         tokens_used = ai_token_usage.tokens_used + $3,
         request_count = ai_token_usage.request_count + 1,
         updated_at = CURRENT_TIMESTAMP`,
      [studentId, schoolId, tokensUsed]
    );
  }

  /**
   * Get remaining tokens for today
   */
  async getRemainingTokens(studentId: string, schoolId: string): Promise<{
    used: number;
    remaining: number;
    limit: number;
  }> {
    const schoolResult = await query<{ settings: { maxAiTokensPerDay: number } }>(
      `SELECT settings FROM schools WHERE id = $1`,
      [schoolId]
    );

    const limit = schoolResult.rows[0]?.settings?.maxAiTokensPerDay || config.ai.dailyTokenLimitPerStudent;

    const usageResult = await query<TokenUsageRow>(
      `SELECT tokens_used, request_count
       FROM ai_token_usage
       WHERE student_id = $1 AND date = CURRENT_DATE`,
      [studentId]
    );

    const used = usageResult.rows[0]?.tokens_used || 0;

    return {
      used,
      remaining: Math.max(0, limit - used),
      limit,
    };
  }

  /**
   * Get doubt history for a student
   */
  async getDoubtHistory(
    studentId: string,
    options: { page: number; limit: number; subjectId?: string }
  ): Promise<{
    data: Array<{
      id: string;
      question: string;
      response: string;
      subject?: string;
      createdAt: string;
    }>;
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const { page = 1, limit = 20, subjectId } = options;
    const offset = (page - 1) * limit;

    const conditions = ['d.student_id = $1'];
    const params: unknown[] = [studentId];
    let paramIndex = 2;

    if (subjectId) {
      conditions.push(`d.subject_id = $${paramIndex}`);
      params.push(subjectId);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    const countResult = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM doubt_interactions d WHERE ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const result = await query<DoubtInteractionRow>(
      `SELECT d.id, d.question_text, d.ai_response, d.tokens_used, d.created_at,
              s.name as subject_name
       FROM doubt_interactions d
       LEFT JOIN subjects s ON d.subject_id = s.id
       WHERE ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    return {
      data: result.rows.map((row) => ({
        id: row.id,
        question: row.question_text,
        response: row.ai_response,
        subject: row.subject_name,
        createdAt: row.created_at.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get usage statistics for a student
   */
  async getUsageStats(studentId: string): Promise<{
    today: { requests: number; tokens: number };
    thisWeek: { requests: number; tokens: number };
    thisMonth: { requests: number; tokens: number };
  }> {
    const result = await query<{
      period: string;
      request_count: string;
      total_tokens: string;
    }>(
      `SELECT
        'today' as period,
        COALESCE(SUM(request_count), 0) as request_count,
        COALESCE(SUM(tokens_used), 0) as total_tokens
       FROM ai_token_usage
       WHERE student_id = $1 AND date = CURRENT_DATE
       UNION ALL
       SELECT
        'week' as period,
        COALESCE(SUM(request_count), 0) as request_count,
        COALESCE(SUM(tokens_used), 0) as total_tokens
       FROM ai_token_usage
       WHERE student_id = $1 AND date >= date_trunc('week', CURRENT_DATE)
       UNION ALL
       SELECT
        'month' as period,
        COALESCE(SUM(request_count), 0) as request_count,
        COALESCE(SUM(tokens_used), 0) as total_tokens
       FROM ai_token_usage
       WHERE student_id = $1 AND date >= date_trunc('month', CURRENT_DATE)`,
      [studentId]
    );

    const stats = {
      today: { requests: 0, tokens: 0 },
      thisWeek: { requests: 0, tokens: 0 },
      thisMonth: { requests: 0, tokens: 0 },
    };

    result.rows.forEach((row) => {
      const data = {
        requests: parseInt(row.request_count),
        tokens: parseInt(row.total_tokens),
      };

      if (row.period === 'today') stats.today = data;
      else if (row.period === 'week') stats.thisWeek = data;
      else if (row.period === 'month') stats.thisMonth = data;
    });

    return stats;
  }
}

export const doubtsService = new DoubtsService();
export default doubtsService;
