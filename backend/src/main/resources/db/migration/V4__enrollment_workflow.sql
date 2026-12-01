ALTER TABLE academic_course_offerings
    ADD COLUMN seats_taken INTEGER NOT NULL DEFAULT 0 CHECK (seats_taken >= 0 AND seats_taken <= capacity);

CREATE TABLE academic_registration_windows (
    id UUID PRIMARY KEY,
    semester_id UUID NOT NULL UNIQUE REFERENCES academic_semesters(id),
    opens_at TIMESTAMP WITH TIME ZONE NOT NULL,
    closes_at TIMESTAMP WITH TIME ZONE NOT NULL,
    max_credits_per_student SMALLINT NOT NULL CHECK (max_credits_per_student BETWEEN 1 AND 60),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_registration_window_dates CHECK (closes_at > opens_at)
);

CREATE TABLE academic_enrollments (
    id UUID PRIMARY KEY,
    student_user_id UUID NOT NULL REFERENCES identity_users(id),
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    course_id UUID NOT NULL REFERENCES academic_courses(id),
    semester_id UUID NOT NULL REFERENCES academic_semesters(id),
    course_code VARCHAR(32) NOT NULL,
    course_title VARCHAR(200) NOT NULL,
    section_code VARCHAR(24) NOT NULL,
    semester_name VARCHAR(100) NOT NULL,
    credits SMALLINT NOT NULL CHECK (credits BETWEEN 1 AND 30),
    status VARCHAR(16) NOT NULL DEFAULT 'ENROLLED' CHECK (status IN ('ENROLLED','COMPLETED')),
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_enrollment_student_course_semester UNIQUE (student_user_id, course_id, semester_id)
);
CREATE INDEX ix_enrollment_student_semester ON academic_enrollments(student_user_id, semester_id, status);
CREATE INDEX ix_enrollment_offering_status ON academic_enrollments(offering_id, status);
CREATE INDEX ix_enrollment_course_completion ON academic_enrollments(student_user_id, course_id, status);

CREATE TABLE academic_enrollment_confirmations (
    id UUID PRIMARY KEY,
    enrollment_id UUID NOT NULL UNIQUE REFERENCES academic_enrollments(id),
    student_user_id UUID NOT NULL REFERENCES identity_users(id),
    message VARCHAR(500) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    read_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX ix_enrollment_confirmation_student ON academic_enrollment_confirmations(student_user_id, created_at DESC);

INSERT INTO identity_permissions (code, description) VALUES
    ('ENROLLMENT_WINDOW_MANAGE', 'Create and manage academic registration windows');
INSERT INTO identity_role_permissions (role_name, permission_code) VALUES
    ('ADMIN', 'ENROLLMENT_WINDOW_MANAGE'), ('SUPER_ADMIN', 'ENROLLMENT_WINDOW_MANAGE');
