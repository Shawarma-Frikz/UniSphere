CREATE TABLE academic_complaints (
    id UUID PRIMARY KEY,
    ticket_code VARCHAR(24) NOT NULL UNIQUE,
    owner_user_id UUID NOT NULL REFERENCES identity_users(id),
    assigned_to_user_id UUID REFERENCES identity_users(id),
    category VARCHAR(32) NOT NULL CHECK (category IN ('ACADEMIC','FACILITIES','TECHNICAL','SAFETY','OTHER')),
    title VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('OPEN','IN_PROGRESS','WAITING_FOR_STUDENT','RESOLVED','CLOSED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    resolved_at TIMESTAMP WITH TIME ZONE,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX ix_complaints_owner ON academic_complaints(owner_user_id, created_at DESC);
CREATE INDEX ix_complaints_queue ON academic_complaints(status, updated_at DESC);
CREATE INDEX ix_complaints_assignee ON academic_complaints(assigned_to_user_id, status, updated_at DESC);

CREATE TABLE academic_complaint_comments (
    id UUID PRIMARY KEY,
    complaint_id UUID NOT NULL REFERENCES academic_complaints(id),
    author_user_id UUID NOT NULL REFERENCES identity_users(id),
    visibility VARCHAR(12) NOT NULL CHECK (visibility IN ('PUBLIC','INTERNAL')),
    body TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_complaint_comments_ticket ON academic_complaint_comments(complaint_id, created_at, id);

CREATE TABLE academic_complaint_status_history (
    id UUID PRIMARY KEY,
    complaint_id UUID NOT NULL REFERENCES academic_complaints(id),
    actor_user_id UUID NOT NULL REFERENCES identity_users(id),
    from_status VARCHAR(24),
    to_status VARCHAR(24) NOT NULL CHECK (to_status IN ('OPEN','IN_PROGRESS','WAITING_FOR_STUDENT','RESOLVED','CLOSED')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_complaint_status_ticket ON academic_complaint_status_history(complaint_id, created_at, id);

CREATE TABLE communication_announcements (
    id UUID PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    status VARCHAR(12) NOT NULL CHECK (status IN ('PUBLISHED','ARCHIVED')),
    published_by_user_id UUID NOT NULL REFERENCES identity_users(id),
    published_at TIMESTAMP WITH TIME ZONE NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE communication_announcement_audiences (
    announcement_id UUID NOT NULL REFERENCES communication_announcements(id),
    role_name VARCHAR(48) NOT NULL REFERENCES identity_roles(name),
    PRIMARY KEY (announcement_id, role_name)
);
CREATE INDEX ix_announcements_published ON communication_announcements(status, published_at DESC);

CREATE TABLE communication_notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES identity_users(id),
    category VARCHAR(32) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message VARCHAR(1000) NOT NULL,
    entity_type VARCHAR(32),
    entity_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    read_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX ix_notifications_user_unread ON communication_notifications(user_id, read_at, created_at DESC);

CREATE TABLE communication_notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES identity_users(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE communication_email_outbox (
    id UUID PRIMARY KEY,
    recipient_email VARCHAR(320) NOT NULL,
    subject VARCHAR(180) NOT NULL,
    body TEXT NOT NULL,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENT','FAILED')),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL,
    last_error_code VARCHAR(48),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX ix_email_outbox_dispatch ON communication_email_outbox(status, next_attempt_at, created_at);

CREATE TABLE audit_events (
    id UUID PRIMARY KEY,
    actor_user_id UUID REFERENCES identity_users(id) ON DELETE SET NULL,
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(32) NOT NULL,
    entity_id UUID,
    safe_metadata VARCHAR(1000),
    request_id VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_audit_events_entity ON audit_events(entity_type, entity_id, created_at DESC);
CREATE INDEX ix_audit_events_actor ON audit_events(actor_user_id, created_at DESC);

INSERT INTO identity_permissions (code,description) VALUES
    ('COMPLAINT_PROCESS','Assign and process campus complaints'),
    ('ANNOUNCEMENT_MANAGE','Publish and archive campus announcements'),
    ('AUDIT_EVENT_READ','Search safe audit events');
INSERT INTO identity_role_permissions (role_name,permission_code) VALUES
    ('ADMIN','COMPLAINT_PROCESS'),('ADMIN','ANNOUNCEMENT_MANAGE'),
    ('SUPER_ADMIN','COMPLAINT_PROCESS'),('SUPER_ADMIN','ANNOUNCEMENT_MANAGE'),('SUPER_ADMIN','AUDIT_EVENT_READ');
