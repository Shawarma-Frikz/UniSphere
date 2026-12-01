CREATE TABLE academic_resources (
    id UUID PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('ROOM','LAB','EQUIPMENT')),
    location VARCHAR(240),
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    status VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','MAINTENANCE','RETIRED')),
    description VARCHAR(1000),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX ix_resources_kind_status ON academic_resources(kind,status,archived_at);

CREATE TABLE academic_class_sessions (
    id UUID PRIMARY KEY,
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    resource_id UUID NOT NULL REFERENCES academic_resources(id),
    professor_user_id UUID NOT NULL REFERENCES identity_users(id),
    course_code VARCHAR(32) NOT NULL,
    course_title VARCHAR(200) NOT NULL,
    section_code VARCHAR(24) NOT NULL,
    title VARCHAR(160) NOT NULL,
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_class_session_time CHECK (ends_at > starts_at)
);
CREATE INDEX ix_class_session_resource_time ON academic_class_sessions(resource_id,cancelled_at,starts_at,ends_at);
CREATE INDEX ix_class_session_professor_time ON academic_class_sessions(professor_user_id,cancelled_at,starts_at,ends_at);
CREATE INDEX ix_class_session_offering_time ON academic_class_sessions(offering_id,cancelled_at,starts_at);

CREATE TABLE academic_attendance_records (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES academic_class_sessions(id),
    student_user_id UUID NOT NULL REFERENCES identity_users(id),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PRESENT','ABSENT','LATE','EXCUSED')),
    note VARCHAR(500),
    recorded_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_attendance_session_student UNIQUE (session_id,student_user_id)
);
CREATE INDEX ix_attendance_student_time ON academic_attendance_records(student_user_id,recorded_at DESC);

CREATE TABLE academic_reservations (
    id UUID PRIMARY KEY,
    resource_id UUID NOT NULL REFERENCES academic_resources(id),
    requester_user_id UUID NOT NULL REFERENCES identity_users(id),
    purpose VARCHAR(500) NOT NULL,
    starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
    reviewed_by_user_id UUID REFERENCES identity_users(id),
    review_note VARCHAR(500),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_reservation_time CHECK (ends_at > starts_at)
);
CREATE INDEX ix_reservations_resource_time ON academic_reservations(resource_id,starts_at,ends_at,status);
CREATE INDEX ix_reservations_requester_time ON academic_reservations(requester_user_id,created_at DESC);

INSERT INTO identity_permissions (code,description) VALUES
    ('RESOURCE_MANAGE','Create and maintain rooms, labs and equipment'),
    ('SCHEDULE_MANAGE','Create and cancel class sessions'),
    ('RESERVATION_REVIEW','Review and decide resource reservations');
INSERT INTO identity_role_permissions (role_name,permission_code) VALUES
    ('ADMIN','RESOURCE_MANAGE'),('ADMIN','SCHEDULE_MANAGE'),('ADMIN','RESERVATION_REVIEW'),
    ('SUPER_ADMIN','RESOURCE_MANAGE'),('SUPER_ADMIN','SCHEDULE_MANAGE'),('SUPER_ADMIN','RESERVATION_REVIEW');
