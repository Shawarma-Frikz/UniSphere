CREATE TABLE academic_assessments (
    id UUID PRIMARY KEY,
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    title VARCHAR(120) NOT NULL,
    weight_percent SMALLINT NOT NULL CHECK (weight_percent BETWEEN 1 AND 100),
    position SMALLINT NOT NULL DEFAULT 0,
    created_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_assessment_offering_title UNIQUE (offering_id, title)
);
CREATE INDEX ix_assessment_offering_pos ON academic_assessments(offering_id, position, created_at);

CREATE TABLE academic_assessment_scores (
    id UUID PRIMARY KEY,
    assessment_id UUID NOT NULL REFERENCES academic_assessments(id) ON DELETE CASCADE,
    enrollment_id UUID NOT NULL REFERENCES academic_enrollments(id),
    score NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 20),
    entered_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_score_assessment_enrollment UNIQUE (assessment_id, enrollment_id)
);
CREATE INDEX ix_score_enrollment ON academic_assessment_scores(enrollment_id);

CREATE TABLE academic_course_grades (
    id UUID PRIMARY KEY,
    enrollment_id UUID NOT NULL UNIQUE REFERENCES academic_enrollments(id),
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    student_user_id UUID NOT NULL REFERENCES identity_users(id),
    final_score NUMERIC(5,2) CHECK (final_score >= 0 AND final_score <= 20),
    passed BOOLEAN,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED')),
    note VARCHAR(500),
    updated_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    published_by_user_id UUID REFERENCES identity_users(id),
    published_at TIMESTAMP WITH TIME ZONE,
    unlocked_by_user_id UUID REFERENCES identity_users(id),
    unlocked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX ix_course_grade_offering ON academic_course_grades(offering_id, status);
CREATE INDEX ix_course_grade_student ON academic_course_grades(student_user_id, status);

INSERT INTO identity_permissions (code, description) VALUES
    ('GRADE_MANAGE', 'Unlock or override published course grades');
INSERT INTO identity_role_permissions (role_name, permission_code) VALUES
    ('ADMIN', 'GRADE_MANAGE'), ('SUPER_ADMIN', 'GRADE_MANAGE');
