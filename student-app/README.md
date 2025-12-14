# Student School App

A production-ready, multi-tenant student portal for US K-8 private schools. Built with Node.js, Express, TypeScript, and PostgreSQL.

## Features

### Core Functionality
- 🔐 **Secure Authentication** - JWT with refresh token rotation, account lockout protection
- 👤 **Student Profile** - School-scoped profiles with parental visibility
- 📅 **Attendance Tracking** - Daily, weekly, monthly views with streak tracking
- 📚 **Assignments** - View assignments, submit work, track grades
- 🤖 **AI Tutoring** - GPT-4 powered doubt solving (teaches, never gives answers)
- 📝 **Practice Quizzes** - Time-limited quizzes with instant feedback
- 🔔 **Notifications** - In-app notifications for assignments, quizzes, announcements

### Security & Compliance
- ✅ COPPA-friendly design for minors
- ✅ Multi-tenant school isolation
- ✅ No student-to-student communication
- ✅ Rate limiting and abuse prevention
- ✅ Comprehensive audit logging
- ✅ AI anti-cheating safeguards

## Tech Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL 14+
- **Cache**: Redis (optional)
- **AI**: OpenAI GPT-4
- **Auth**: JWT with bcrypt

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis (optional, for caching)
- OpenAI API key (for AI features)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd student-app

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Edit .env with your configuration
nano .env

# Run database migrations
npm run db:migrate

# (Optional) Seed sample data
npm run db:seed

# Start development server
npm run start:dev
```

### Environment Variables

Key configuration options:

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=student_school_app
DB_USER=postgres
DB_PASSWORD=your_password

# JWT Secrets (generate secure random strings)
JWT_ACCESS_SECRET=your-256-bit-secret
JWT_REFRESH_SECRET=your-256-bit-secret

# OpenAI (for AI tutoring)
OPENAI_API_KEY=sk-...

# AI Limits
AI_DAILY_TOKEN_LIMIT_PER_STUDENT=10000
```

## API Overview

Base URL: `http://localhost:3000/api/v1`

### Endpoints

| Endpoint | Description |
|----------|-------------|
| `POST /auth/login` | Student login |
| `POST /auth/refresh` | Refresh access token |
| `GET /student/profile` | Get student profile |
| `GET /student/dashboard` | Get dashboard stats |
| `GET /student/attendance` | Get attendance records |
| `GET /student/assignments` | List assignments |
| `POST /student/assignments/:id/submit` | Submit assignment |
| `POST /student/doubts` | Ask AI tutor |
| `POST /student/quizzes/:id/start` | Start a quiz |
| `GET /student/notifications` | Get notifications |

See [API Documentation](docs/API.md) for complete details.

## Project Structure

```
student-app/
├── src/
│   ├── config/           # Configuration
│   ├── database/         # Database connection & migrations
│   ├── middleware/       # Express middleware
│   ├── modules/          # Feature modules
│   │   ├── auth/         # Authentication
│   │   ├── student/      # Profile management
│   │   ├── attendance/   # Attendance viewing
│   │   ├── assignments/  # Assignments & submissions
│   │   ├── doubts/       # AI tutoring
│   │   ├── quizzes/      # Practice quizzes
│   │   └── notifications/# Notifications
│   ├── types/            # TypeScript definitions
│   ├── utils/            # Utilities
│   └── main.ts           # Entry point
├── docs/                 # Documentation
└── scripts/              # CLI scripts
```

## Database Schema

Key tables:
- `schools` - Multi-tenant organizations
- `students` - Student profiles
- `student_auth` - Authentication data (separated for security)
- `attendance` - Immutable attendance records
- `assignments` / `submissions` - Assignment system
- `quizzes` / `quiz_attempts` - Quiz system
- `doubt_interactions` - AI interaction logs
- `notifications` - Student notifications
- `audit_logs` - Comprehensive audit trail

See [Architecture Documentation](docs/ARCHITECTURE.md) for schema details.

## AI Tutoring

The AI doubt-solving feature is designed to:

1. **Teach, Never Solve** - Explains concepts step-by-step
2. **Grade-Aware** - Adapts language for grades 5-8
3. **Anti-Cheating** - Detects and refuses direct answer requests
4. **Token-Limited** - Daily limits prevent abuse

Example interaction:
```
Student: "What is 3/4 + 1/2?"

AI: "Great question about adding fractions! 🎯

Before I help you work through this, let me ask: Do you
remember what we need to do when adding fractions with
different denominators?

Here's a hint: Look at the denominators (4 and 2). What's
special about them?

Try working it out, and let me know what you get!"
```

## Scripts

```bash
# Development
npm run start:dev     # Start with hot reload
npm run build         # Build for production
npm start             # Start production server

# Database
npm run db:migrate    # Run migrations
npm run db:seed       # Seed sample data

# Testing
npm test              # Run tests
npm run test:coverage # Coverage report

# Code Quality
npm run lint          # ESLint check
npm run lint:fix      # Fix lint issues
```

## Deployment

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use strong, unique JWT secrets
- [ ] Enable database SSL
- [ ] Configure rate limiting for your scale
- [ ] Set up monitoring (error tracking, metrics)
- [ ] Enable HTTPS with valid SSL certificate
- [ ] Configure backup strategy
- [ ] Review security checklist

### Docker (Optional)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

## Documentation

- [API Reference](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security & Compliance](docs/SECURITY.md)

## Security

This application is designed with security as a priority:

- **COPPA Compliance** - Safe for minors
- **Multi-tenant Isolation** - School data separation
- **Strong Authentication** - JWT + bcrypt + lockout
- **Input Validation** - All inputs validated
- **Audit Logging** - Comprehensive activity tracking

Report security issues to: security@studentapp.com

## License

Proprietary - All Rights Reserved

---

Built for US K-8 private schools. Designed with student safety and educational integrity in mind.
