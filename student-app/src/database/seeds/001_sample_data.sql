-- =====================================================
-- SAMPLE DATA FOR DEVELOPMENT/TESTING
-- DO NOT RUN IN PRODUCTION
-- =====================================================

-- Sample School
INSERT INTO schools (id, name, code, address, city, state, zip_code, phone, email, timezone, is_active, settings)
VALUES (
    'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    'Lincoln Middle School',
    'LINCOLN2024',
    '123 Education Ave',
    'Springfield',
    'IL',
    '62701',
    '217-555-0100',
    'admin@lincolnms.edu',
    'America/Chicago',
    true,
    '{
        "aiEnabled": true,
        "maxAiTokensPerDay": 10000,
        "allowLateSubmissions": true,
        "gradingScale": "standard"
    }'::jsonb
);

-- Sample Subjects
INSERT INTO subjects (id, school_id, name, code, description, grade_level, is_active) VALUES
('b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Mathematics', 'MATH', 'Core mathematics curriculum', 'all', true),
('b2eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Science', 'SCI', 'General science curriculum', 'all', true),
('b3eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'English Language Arts', 'ELA', 'Reading and writing', 'all', true),
('b4eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Social Studies', 'SS', 'History and civics', 'all', true),
('b5eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Computer Science', 'CS', 'Programming and digital literacy', 'all', true);

-- Sample Students (passwords are 'student123' hashed with bcrypt)
INSERT INTO students (id, school_id, student_id, first_name, last_name, grade, section, roll_number, parent_email, parent_name, account_status)
VALUES
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'STU001', 'Emma', 'Johnson', '6', 'A', '101', 'parent.johnson@email.com', 'Mary Johnson', 'active'),
('c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'STU002', 'Liam', 'Williams', '6', 'A', '102', 'parent.williams@email.com', 'John Williams', 'active'),
('c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'STU003', 'Olivia', 'Brown', '7', 'B', '201', 'parent.brown@email.com', 'Sarah Brown', 'active'),
('c4eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'STU004', 'Noah', 'Davis', '7', 'B', '202', 'parent.davis@email.com', 'Michael Davis', 'active'),
('c5eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'STU005', 'Ava', 'Miller', '8', 'A', '301', 'parent.miller@email.com', 'Jennifer Miller', 'active');

-- Student Auth (password: 'student123')
-- Hash: $2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK
INSERT INTO student_auth (student_id, password_hash)
VALUES
('c1eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK'),
('c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK'),
('c3eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK'),
('c4eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK'),
('c5eebc99-9c0b-4ef8-bb6d-6bb9bd380a33', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.GJU6Z6Y.KxN.HK');

-- Sample Attendance Records (last 7 days)
INSERT INTO attendance (student_id, school_id, date, status, source, check_in_time, check_out_time)
SELECT
    s.id,
    s.school_id,
    d::date,
    CASE
        WHEN random() > 0.15 THEN 'present'
        WHEN random() > 0.5 THEN 'late'
        ELSE 'absent'
    END,
    'teacher',
    '08:00:00'::time,
    '15:00:00'::time
FROM students s
CROSS JOIN generate_series(CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE - INTERVAL '1 day', INTERVAL '1 day') d
WHERE EXTRACT(DOW FROM d) NOT IN (0, 6); -- Exclude weekends

-- Sample Assignment
INSERT INTO assignments (id, school_id, subject_id, teacher_id, title, description, instructions, grade, section, due_date, max_score, status)
VALUES
('d1eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a55', 'Fractions Practice', 'Complete the fractions worksheet covering addition and subtraction of fractions with unlike denominators.', 'Show all your work. Circle your final answers.', '6', 'A', CURRENT_DATE + INTERVAL '7 days', 100, 'published'),
('d2eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b2eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a55', 'Plant Cell Diagram', 'Draw and label a plant cell with all major organelles.', 'Use colored pencils. Include at least 10 organelles.', '7', 'B', CURRENT_DATE + INTERVAL '5 days', 50, 'published'),
('d3eebc99-9c0b-4ef8-bb6d-6bb9bd380a44', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b3eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a55', 'Book Report: To Kill a Mockingbird', 'Write a 500-word book report analyzing the main themes.', 'Focus on themes of justice, morality, and growing up.', '8', 'A', CURRENT_DATE + INTERVAL '14 days', 100, 'published');

-- Sample Quiz
INSERT INTO quizzes (id, school_id, subject_id, teacher_id, title, description, grade, time_limit_minutes, total_questions, total_points, passing_score, status)
VALUES
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22', 'e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a55', 'Fractions Quick Quiz', 'Test your understanding of fractions', '6', 15, 5, 10, 6, 'active');

-- Quiz Questions
INSERT INTO quiz_questions (quiz_id, question_type, question_text, options, correct_answer, explanation, points, order_index) VALUES
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'multiple_choice', 'What is 1/2 + 1/4?', '["1/4", "2/4", "3/4", "1"]', '3/4', 'To add fractions, find a common denominator. 1/2 = 2/4, so 2/4 + 1/4 = 3/4', 2, 1),
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'multiple_choice', 'What is 3/4 - 1/2?', '["1/8", "1/4", "1/2", "2/4"]', '1/4', '3/4 - 2/4 = 1/4', 2, 2),
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'true_false', '1/3 is greater than 1/2', '["True", "False"]', 'False', '1/3 ≈ 0.333 while 1/2 = 0.5, so 1/3 is less than 1/2', 2, 3),
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'multiple_choice', 'Simplify 4/8', '["1/4", "1/2", "2/4", "4/8"]', '1/2', '4/8 can be simplified by dividing both numerator and denominator by 4', 2, 4),
('e1eebc99-9c0b-4ef8-bb6d-6bb9bd380a66', 'fill_blank', 'The fraction 2/5 as a decimal is _____', NULL, '0.4', '2 ÷ 5 = 0.4', 2, 5);

-- Sample Notifications
INSERT INTO notifications (school_id, student_id, type, title, message, reference_id, reference_type, status)
SELECT
    'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    s.id,
    'assignment',
    'New Assignment: Fractions Practice',
    'A new math assignment has been posted. Due in 7 days.',
    'd1eebc99-9c0b-4ef8-bb6d-6bb9bd380a44',
    'assignment',
    'unread'
FROM students s
WHERE s.grade = '6' AND s.section = 'A';

-- =====================================================
-- END OF SAMPLE DATA
-- =====================================================
