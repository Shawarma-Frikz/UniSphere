ALTER TABLE communication_announcements
    ADD COLUMN offering_id UUID REFERENCES academic_course_offerings(id);

ALTER TABLE communication_notifications
    ALTER COLUMN message TYPE VARCHAR(5000);

CREATE INDEX ix_announcements_offering
    ON communication_announcements(offering_id, status, published_at DESC);

CREATE TABLE communication_course_materials (
    id UUID PRIMARY KEY,
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    title VARCHAR(180) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(160) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    storage_key VARCHAR(64) NOT NULL UNIQUE,
    uploaded_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX ix_course_materials_offering
    ON communication_course_materials(offering_id, archived_at, created_at DESC);
