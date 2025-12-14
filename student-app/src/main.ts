import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { config } from './config';
import { logger } from './utils/logger';
import { checkConnection, closePool } from './database/connection';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { globalRateLimiter } from './middleware/rateLimit.middleware';

// Import routes
import authRoutes from './modules/auth/auth.routes';
import studentRoutes from './modules/student/student.routes';
import attendanceRoutes from './modules/attendance/attendance.routes';
import assignmentsRoutes from './modules/assignments/assignments.routes';
import doubtsRoutes from './modules/doubts/doubts.routes';
import quizzesRoutes from './modules/quizzes/quizzes.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';

// Create Express application
const app: Application = express();

/**
 * Security Middleware
 */
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      scriptSrc: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS configuration
app.use(cors({
  origin: config.security.allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  maxAge: 86400, // 24 hours
}));

/**
 * Request Parsing
 */
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

/**
 * Compression
 */
app.use(compression());

/**
 * Global Rate Limiting
 */
app.use(globalRateLimiter);

/**
 * Request ID and Logging
 */
app.use((req: Request, res: Response, next) => {
  const requestId = req.headers['x-request-id'] as string || `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);

  // Log request
  logger.http('Incoming request', {
    requestId,
    method: req.method,
    path: req.path,
    ip: req.ip,
  });

  // Log response on finish
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.http('Response sent', {
      requestId,
      statusCode: res.statusCode,
      duration,
    });
  });

  next();
});

/**
 * Health Check Endpoint
 */
app.get('/health', async (_req: Request, res: Response) => {
  const dbConnected = await checkConnection();

  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    version: config.apiVersion,
    services: {
      database: dbConnected ? 'connected' : 'disconnected',
    },
  });
});

/**
 * API Routes
 */
const apiPrefix = `/api/${config.apiVersion}`;

app.use(`${apiPrefix}/auth`, authRoutes);
app.use(`${apiPrefix}/student`, studentRoutes);
app.use(`${apiPrefix}/student/attendance`, attendanceRoutes);
app.use(`${apiPrefix}/student/assignments`, assignmentsRoutes);
app.use(`${apiPrefix}/student/doubts`, doubtsRoutes);
app.use(`${apiPrefix}/student/quizzes`, quizzesRoutes);
app.use(`${apiPrefix}/student/notifications`, notificationsRoutes);

/**
 * API Documentation Endpoint
 */
app.get(`${apiPrefix}`, (_req: Request, res: Response) => {
  res.json({
    name: 'Student School App API',
    version: config.apiVersion,
    description: 'Student-side API for US K-8 school management platform',
    documentation: '/docs',
    endpoints: {
      auth: `${apiPrefix}/auth`,
      student: `${apiPrefix}/student`,
      attendance: `${apiPrefix}/student/attendance`,
      assignments: `${apiPrefix}/student/assignments`,
      doubts: `${apiPrefix}/student/doubts`,
      quizzes: `${apiPrefix}/student/quizzes`,
      notifications: `${apiPrefix}/student/notifications`,
    },
  });
});

/**
 * Error Handlers
 */
app.use(notFoundHandler);
app.use(errorHandler);

/**
 * Graceful Shutdown
 */
async function gracefulShutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, starting graceful shutdown...`);

  // Close database pool
  await closePool();

  logger.info('Graceful shutdown completed');
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception:', { error: error.message, stack: error.stack });
  process.exit(1);
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Rejection:', { reason });
  process.exit(1);
});

/**
 * Start Server
 */
async function startServer(): Promise<void> {
  try {
    // Verify database connection
    const dbConnected = await checkConnection();
    if (!dbConnected) {
      throw new Error('Unable to connect to database');
    }
    logger.info('Database connection established');

    // Start listening
    app.listen(config.port, () => {
      logger.info(`🚀 Server started`, {
        port: config.port,
        env: config.env,
        apiVersion: config.apiVersion,
      });
      logger.info(`📚 API available at http://localhost:${config.port}${apiPrefix}`);
    });
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

// Start the server
startServer();

export default app;
