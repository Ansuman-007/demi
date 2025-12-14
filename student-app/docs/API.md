# Student School App - API Documentation

## Base URL
```
Production: https://api.studentapp.com/api/v1
Development: http://localhost:3000/api/v1
```

## Authentication

All protected endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <access_token>
```

---

## Auth Endpoints

### POST /auth/login
Authenticate a student with school code, student ID, and password.

**Request:**
```json
{
  "schoolCode": "LINCOLN2024",
  "studentId": "STU001",
  "password": "student123"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
    "expiresIn": 900,
    "student": {
      "id": "uuid",
      "studentId": "STU001",
      "firstName": "Emma",
      "lastName": "Johnson",
      "grade": "6",
      "section": "A",
      "rollNumber": "101",
      "schoolName": "Lincoln Middle School"
    }
  }
}
```

**Error Responses:**
- `401 INVALID_CREDENTIALS` - Wrong password or student ID
- `423 ACCOUNT_LOCKED` - Too many failed attempts
- `403 ACCOUNT_INACTIVE` - Account suspended
- `404 SCHOOL_NOT_FOUND` - Invalid school code

---

### POST /auth/refresh
Refresh access token using refresh token.

**Request:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

---

### POST /auth/logout
Revoke refresh token and end session.

**Headers:** `Authorization: Bearer <token>` required

**Request:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Response (200):**
```json
{
  "success": true,
  "data": { "message": "Logged out successfully" }
}
```

---

### POST /auth/change-password
Change student password.

**Headers:** `Authorization: Bearer <token>` required

**Request:**
```json
{
  "currentPassword": "oldpassword123",
  "newPassword": "NewSecure123",
  "confirmPassword": "NewSecure123"
}
```

---

## Student Profile Endpoints

### GET /student/profile
Get current student's basic profile.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "studentId": "STU001",
    "firstName": "Emma",
    "lastName": "Johnson",
    "grade": "6",
    "section": "A",
    "rollNumber": "101",
    "schoolName": "Lincoln Middle School",
    "profilePictureUrl": "https://..."
  }
}
```

---

### GET /student/dashboard
Get dashboard statistics.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "attendanceRate": 95,
    "pendingAssignments": 3,
    "completedAssignments": 12,
    "averageScore": 87,
    "upcomingQuizzes": 2,
    "unreadNotifications": 5
  }
}
```

---

### GET /student/subjects
Get available subjects for student's grade.

**Response (200):**
```json
{
  "success": true,
  "data": [
    { "id": "uuid", "name": "Mathematics", "code": "MATH" },
    { "id": "uuid", "name": "Science", "code": "SCI" }
  ]
}
```

---

## Attendance Endpoints

### GET /student/attendance
Get paginated attendance records.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 20, max: 100)
- `startDate` (ISO date)
- `endDate` (ISO date)
- `status` (present|absent|late|excused)

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "date": "2024-01-15",
      "status": "present",
      "checkInTime": "08:00:00",
      "checkOutTime": "15:00:00"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "totalPages": 3
    }
  }
}
```

---

### GET /student/attendance/today
Get today's attendance status.

---

### GET /student/attendance/weekly
Get current week's attendance.

---

### GET /student/attendance/monthly
Get monthly attendance with summary.

**Query Parameters:**
- `year` (number)
- `month` (number, 1-12)

---

### GET /student/attendance/streak
Get current attendance streak.

---

## Assignment Endpoints

### GET /student/assignments
Get paginated list of assignments.

**Query Parameters:**
- `page`, `limit`
- `subjectId` (uuid)
- `status` (pending|submitted|graded|overdue)
- `sortBy` (dueDate|createdAt|title)
- `sortOrder` (asc|desc)

---

### GET /student/assignments/:id
Get assignment details.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "title": "Fractions Practice",
    "description": "Complete the fractions worksheet...",
    "instructions": "Show all your work",
    "attachmentUrls": [],
    "subject": "Mathematics",
    "dueDate": "2024-01-20T23:59:59Z",
    "maxScore": 100,
    "allowLateSubmission": true,
    "submission": {
      "id": "uuid",
      "content": "My answers...",
      "submittedAt": "2024-01-19T14:30:00Z",
      "status": "submitted",
      "score": null,
      "isLate": false
    }
  }
}
```

---

### POST /student/assignments/:id/submit
Submit assignment.

**Request:**
```json
{
  "content": "My assignment answers...",
  "attachmentUrls": ["https://s3.../file1.pdf"]
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "message": "Assignment submitted successfully",
    "submission": {
      "id": "uuid",
      "submittedAt": "2024-01-19T14:30:00Z",
      "status": "submitted",
      "isLate": false
    }
  }
}
```

---

## AI Doubts Endpoints

### POST /student/doubts
Ask an AI-powered doubt.

**Rate Limit:** 20 requests per hour

**Request:**
```json
{
  "question": "How do I add fractions with different denominators?",
  "subjectId": "uuid-optional",
  "imageBase64": "base64-encoded-image-optional"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "response": "Great question! Let me help you understand...",
    "tokensUsed": 450,
    "remainingTokensToday": 9550
  }
}
```

**Note:** The AI will NEVER provide direct answers. It explains concepts and guides learning.

---

### GET /student/doubts/remaining
Get remaining AI tokens for today.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "tokensUsedToday": 2500,
    "tokensRemainingToday": 7500,
    "dailyLimit": 10000,
    "percentageUsed": 25
  }
}
```

---

### GET /student/doubts/history
Get past doubt interactions.

---

### GET /student/doubts/tips
Get tips for asking better questions.

---

## Quiz Endpoints

### GET /student/quizzes
Get available practice quizzes.

**Query Parameters:**
- `page`, `limit`
- `subjectId` (uuid)
- `status` (available|in_progress|completed)

---

### POST /student/quizzes/:id/start
Start a quiz attempt.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "quiz": {
      "id": "uuid",
      "title": "Fractions Quick Quiz",
      "subject": "Mathematics",
      "timeLimitMinutes": 15,
      "totalQuestions": 5,
      "totalPoints": 10,
      "questions": [
        {
          "id": "uuid",
          "questionType": "multiple_choice",
          "questionText": "What is 1/2 + 1/4?",
          "options": ["1/4", "2/4", "3/4", "1"],
          "points": 2
        }
      ]
    },
    "startedAt": "2024-01-15T10:00:00Z",
    "expiresAt": "2024-01-15T10:15:00Z"
  }
}
```

---

### POST /student/quizzes/:id/submit
Submit quiz answers.

**Request:**
```json
{
  "answers": [
    { "questionId": "uuid", "answer": "3/4" },
    { "questionId": "uuid", "answer": "1/4" }
  ]
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "quizId": "uuid",
    "score": 8,
    "totalPoints": 10,
    "percentage": 80,
    "passed": true,
    "timeTakenSeconds": 420,
    "feedbackMessage": "Great job! You have a strong understanding! 👏",
    "results": [
      {
        "questionId": "uuid",
        "questionText": "What is 1/2 + 1/4?",
        "yourAnswer": "3/4",
        "correctAnswer": "3/4",
        "isCorrect": true,
        "pointsEarned": 2,
        "explanation": "To add fractions..."
      }
    ]
  }
}
```

---

## Notification Endpoints

### GET /student/notifications
Get paginated notifications.

**Query Parameters:**
- `page`, `limit`
- `type` (assignment|quiz|attendance|announcement|system)
- `status` (unread|read|archived)

---

### GET /student/notifications/unread-count
Get unread notification count.

---

### POST /student/notifications/mark-read
Mark specific notifications as read.

**Request:**
```json
{
  "notificationIds": ["uuid1", "uuid2"]
}
```

---

### POST /student/notifications/mark-all-read
Mark all notifications as read.

---

### DELETE /student/notifications/:id
Archive a notification.

---

## Error Response Format

All errors follow this format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  },
  "meta": {
    "timestamp": "2024-01-15T10:00:00Z"
  }
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `UNAUTHORIZED` | 401 | Missing or invalid token |
| `TOKEN_EXPIRED` | 401 | Access token has expired |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 422 | Invalid request data |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `AI_TOKEN_LIMIT_EXCEEDED` | 429 | Daily AI token limit reached |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Rate Limits

| Endpoint | Limit | Window |
|----------|-------|--------|
| Global | 100 requests | 15 minutes |
| Login | 10 attempts | 15 minutes |
| AI Doubts | 20 requests | 1 hour |
| Quiz Submit | 10 requests | 1 minute |
| File Upload | 20 requests | 1 hour |
