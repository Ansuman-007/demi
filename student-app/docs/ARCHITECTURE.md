# Student School App - System Architecture

## High-Level Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           CLIENT LAYER                                   │
├──────────────────────┬──────────────────────┬───────────────────────────┤
│    React Web App     │  React Native App    │     Parent Portal         │
│   (Student Portal)   │   (Mobile Student)   │    (Read-Only View)       │
└──────────┬───────────┴──────────┬───────────┴───────────┬───────────────┘
           │                      │                       │
           ▼                      ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          API GATEWAY / LOAD BALANCER                     │
│                    (Rate Limiting, SSL Termination)                      │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         APPLICATION LAYER                                │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────────────────┐   │
│  │ Auth Module   │  │ Student Module│  │ Attendance Module         │   │
│  └───────────────┘  └───────────────┘  └───────────────────────────┘   │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────────────────┐   │
│  │ Assignments   │  │ AI Doubts     │  │ Quizzes Module            │   │
│  └───────────────┘  └───────────────┘  └───────────────────────────┘   │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                    Notifications Module                           │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────┬───────────────────────────────────────┘
                                  │
           ┌──────────────────────┼──────────────────────┐
           ▼                      ▼                      ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────────┐
│   PostgreSQL    │  │     Redis       │  │        AWS S3               │
│   (Primary DB)  │  │ (Cache/Session) │  │    (File Storage)           │
└─────────────────┘  └─────────────────┘  └─────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         EXTERNAL SERVICES                                │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────────────────┐   │
│  │ OpenAI API    │  │ Email Service │  │ Monitoring (Optional)     │   │
│  │ (AI Tutoring) │  │ (SMTP)        │  │ (Datadog/CloudWatch)      │   │
│  └───────────────┘  └───────────────┘  └───────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

## Multi-Tenant Architecture

### School Isolation Strategy

```
┌─────────────────────────────────────────────────────────────────┐
│                      MULTI-TENANT DATA MODEL                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐                                                │
│  │   SCHOOL A  │──┬── Students (school_id = A)                  │
│  │  (Tenant)   │  ├── Attendance (school_id = A)                │
│  └─────────────┘  ├── Assignments (school_id = A)               │
│                   └── Notifications (school_id = A)              │
│                                                                  │
│  ┌─────────────┐                                                │
│  │   SCHOOL B  │──┬── Students (school_id = B)                  │
│  │  (Tenant)   │  ├── Attendance (school_id = B)                │
│  └─────────────┘  ├── Assignments (school_id = B)               │
│                   └── Notifications (school_id = B)              │
│                                                                  │
│  Row-Level Security (RLS) ensures data isolation                 │
│  All queries filtered by school_id from JWT token                │
└─────────────────────────────────────────────────────────────────┘
```

### Tenant Isolation Implementation

1. **JWT Token**: Contains `schoolId` claim
2. **Middleware**: Validates school access on every request
3. **Database**: RLS policies enforce row-level isolation
4. **Indexes**: Optimized for school-scoped queries

## Authentication Flow

```
┌─────────┐     ┌─────────┐     ┌─────────┐     ┌─────────┐
│ Student │     │   API   │     │  Auth   │     │   DB    │
└────┬────┘     └────┬────┘     └────┬────┘     └────┬────┘
     │               │               │               │
     │ POST /login   │               │               │
     │──────────────>│               │               │
     │               │ Validate      │               │
     │               │──────────────>│               │
     │               │               │ Check creds   │
     │               │               │──────────────>│
     │               │               │    bcrypt     │
     │               │               │<──────────────│
     │               │  JWT Tokens   │               │
     │               │<──────────────│               │
     │ Access Token  │               │               │
     │ Refresh Token │               │               │
     │<──────────────│               │               │
     │               │               │               │
     │ API Request   │               │               │
     │ + Bearer Token│               │               │
     │──────────────>│               │               │
     │               │ Verify JWT    │               │
     │               │──────────────>│               │
     │               │    Valid      │               │
     │               │<──────────────│               │
     │    Response   │               │               │
     │<──────────────│               │               │
```

## Module Structure

```
src/
├── config/             # Application configuration
│   └── index.ts        # Environment-based config
│
├── database/           # Database layer
│   ├── connection.ts   # PostgreSQL pool management
│   ├── migrations/     # Schema migrations
│   └── seeds/          # Sample data
│
├── middleware/         # Express middleware
│   ├── auth.middleware.ts      # JWT verification
│   ├── rateLimit.middleware.ts # Rate limiting
│   └── error.middleware.ts     # Error handling
│
├── modules/            # Feature modules
│   ├── auth/           # Authentication
│   ├── student/        # Profile management
│   ├── attendance/     # Attendance viewing
│   ├── assignments/    # Assignments & submissions
│   ├── doubts/         # AI tutoring
│   ├── quizzes/        # Practice quizzes
│   └── notifications/  # Notifications
│
├── types/              # TypeScript definitions
│   └── index.ts        # All type definitions
│
├── utils/              # Utilities
│   ├── errors.ts       # Custom error classes
│   ├── logger.ts       # Winston logger
│   └── validation.ts   # Joi schemas
│
└── main.ts             # Application entry point
```

## Security Architecture

### Defense in Depth

```
┌───────────────────────────────────────────────────────────────┐
│                    SECURITY LAYERS                             │
├───────────────────────────────────────────────────────────────┤
│                                                                │
│  1. NETWORK LAYER                                              │
│     ├── SSL/TLS encryption                                     │
│     ├── Rate limiting (IP-based)                               │
│     └── CORS restrictions                                      │
│                                                                │
│  2. APPLICATION LAYER                                          │
│     ├── Helmet.js security headers                             │
│     ├── Input validation (Joi)                                 │
│     ├── SQL injection prevention (parameterized queries)       │
│     └── XSS protection                                         │
│                                                                │
│  3. AUTHENTICATION LAYER                                       │
│     ├── JWT with short expiry (15min access)                  │
│     ├── Refresh token rotation                                 │
│     ├── Token blacklisting on logout                           │
│     └── Account lockout after failed attempts                  │
│                                                                │
│  4. AUTHORIZATION LAYER                                        │
│     ├── Role-based access control                              │
│     ├── School-scoped data isolation                           │
│     └── Resource ownership validation                          │
│                                                                │
│  5. DATA LAYER                                                 │
│     ├── bcrypt password hashing (12 rounds)                    │
│     ├── Encrypted sensitive fields                             │
│     ├── Audit logging                                          │
│     └── Soft deletes for data retention                        │
│                                                                │
└───────────────────────────────────────────────────────────────┘
```

### COPPA Compliance Measures

1. **No public profiles** - Student data is school-scoped
2. **No student-to-student chat** - No peer communication features
3. **Parent email for contact** - No direct student email collection
4. **Limited data collection** - Only essential educational data
5. **Parental visibility** - Read-only parent portal
6. **Data retention policies** - Configurable per school

## AI Tutoring Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    AI DOUBT SOLVING FLOW                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Student Question                                                │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ Rate Limit   │ ── Exceeded ──> Error: Try again later        │
│  │ Check        │                                                │
│  └──────┬───────┘                                               │
│         │ Pass                                                   │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ Token Limit  │ ── Exceeded ──> Error: Daily limit reached    │
│  │ Check        │                                                │
│  └──────┬───────┘                                               │
│         │ Pass                                                   │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ Cheating     │ ── Detected ──> Polite refusal + guidance     │
│  │ Detection    │                                                │
│  └──────┬───────┘                                               │
│         │ Clean                                                  │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ Grade-Aware  │                                                │
│  │ System Prompt│ ── Grade 5-8 language adaptation              │
│  └──────┬───────┘                                               │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ OpenAI API   │                                                │
│  │ (GPT-4)      │                                                │
│  └──────┬───────┘                                               │
│         │                                                        │
│         ▼                                                        │
│  ┌──────────────┐                                               │
│  │ Log & Track  │ ── Store interaction for audit                │
│  │ Usage        │                                                │
│  └──────┬───────┘                                               │
│         │                                                        │
│         ▼                                                        │
│  Tutorial Response (explains concepts, NEVER gives answers)      │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Database Schema Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    DATABASE RELATIONSHIPS                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  schools ─────────┬──────────────────────────────────────────── │
│     │             │                                              │
│     │             ├── students ──── student_auth                 │
│     │             │     │                                        │
│     │             │     ├── attendance                           │
│     │             │     ├── submissions                          │
│     │             │     ├── quiz_attempts                        │
│     │             │     ├── doubt_interactions                   │
│     │             │     ├── ai_token_usage                       │
│     │             │     └── notifications                        │
│     │             │                                              │
│     │             ├── subjects                                   │
│     │             │     ├── assignments ── submissions           │
│     │             │     └── quizzes ── quiz_questions            │
│     │             │                    └── quiz_attempts         │
│     │             │                                              │
│     │             └── parents ── student_parents                 │
│     │                                                            │
│     └── audit_logs                                               │
│                                                                  │
│  Shared Tables:                                                  │
│  - refresh_token_blacklist                                       │
│  - sessions                                                      │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Scalability Considerations

### Horizontal Scaling

1. **Stateless API servers** - No server-side sessions
2. **Database connection pooling** - Efficient resource usage
3. **Redis for caching** - Reduce database load
4. **Load balancer ready** - Standard REST API

### Performance Optimizations

1. **Database indexes** on frequently queried columns
2. **Pagination** on all list endpoints
3. **Response compression** with gzip
4. **Query optimization** with EXPLAIN ANALYZE

### Future Scaling Options

1. **Read replicas** for heavy read workloads
2. **Database sharding** by school for extreme scale
3. **CDN** for static assets
4. **Message queues** for async operations
