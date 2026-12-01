CREATE TABLE academic_faculties (
    id UUID PRIMARY KEY,
    code VARCHAR(24) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    description VARCHAR(1000),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE academic_departments (
    id UUID PRIMARY KEY,
    faculty_id UUID NOT NULL REFERENCES academic_faculties(id),
    code VARCHAR(24) NOT NULL,
    name VARCHAR(160) NOT NULL,
    description VARCHAR(1000),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_department_faculty_code UNIQUE (faculty_id, code)
);
CREATE INDEX ix_departments_faculty ON academic_departments(faculty_id, archived_at);

CREATE TABLE academic_years (
    id UUID PRIMARY KEY,
    name VARCHAR(32) NOT NULL UNIQUE,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_academic_year_dates CHECK (ends_on > starts_on)
);

CREATE TABLE academic_semesters (
    id UUID PRIMARY KEY,
    academic_year_id UUID NOT NULL REFERENCES academic_years(id),
    code VARCHAR(24) NOT NULL,
    name VARCHAR(100) NOT NULL,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_semester_year_code UNIQUE (academic_year_id, code),
    CONSTRAINT ck_semester_dates CHECK (ends_on > starts_on)
);
CREATE INDEX ix_semesters_year ON academic_semesters(academic_year_id, archived_at);

CREATE TABLE academic_courses (
    id UUID PRIMARY KEY,
    department_id UUID NOT NULL REFERENCES academic_departments(id),
    code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    description VARCHAR(2000),
    credits SMALLINT NOT NULL CHECK (credits BETWEEN 1 AND 30),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX ix_courses_department ON academic_courses(department_id, archived_at);

CREATE TABLE academic_course_prerequisites (
    course_id UUID NOT NULL REFERENCES academic_courses(id),
    prerequisite_course_id UUID NOT NULL REFERENCES academic_courses(id),
    PRIMARY KEY (course_id, prerequisite_course_id),
    CONSTRAINT ck_course_not_own_prerequisite CHECK (course_id <> prerequisite_course_id)
);

CREATE TABLE academic_course_offerings (
    id UUID PRIMARY KEY,
    course_id UUID NOT NULL REFERENCES academic_courses(id),
    semester_id UUID NOT NULL REFERENCES academic_semesters(id),
    section_code VARCHAR(24) NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_offering_course_semester_section UNIQUE (course_id, semester_id, section_code)
);
CREATE INDEX ix_offerings_course ON academic_course_offerings(course_id, archived_at);
CREATE INDEX ix_offerings_semester ON academic_course_offerings(semester_id, archived_at);

CREATE TABLE academic_teaching_assignments (
    id UUID PRIMARY KEY,
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    professor_user_id UUID NOT NULL REFERENCES identity_users(id),
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (offering_id, professor_user_id)
);
CREATE INDEX ix_teaching_assignments_professor ON academic_teaching_assignments(professor_user_id);

INSERT INTO identity_permissions (code, description) VALUES
    ('CATALOGUE_WRITE', 'Create and update academic catalogue records'),
    ('CATALOGUE_ARCHIVE', 'Archive academic catalogue records');
INSERT INTO identity_role_permissions (role_name, permission_code) VALUES
    ('ADMIN', 'CATALOGUE_WRITE'), ('ADMIN', 'CATALOGUE_ARCHIVE'),
    ('SUPER_ADMIN', 'CATALOGUE_WRITE'), ('SUPER_ADMIN', 'CATALOGUE_ARCHIVE');
