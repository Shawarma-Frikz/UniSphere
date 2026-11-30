CREATE TABLE identity_users (
    id UUID PRIMARY KEY,
    email VARCHAR(320) NOT NULL UNIQUE,
    display_name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'LOCKED', 'DISABLED')),
    email_verified_at TIMESTAMP WITH TIME ZONE,
    password_changed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE identity_roles (
    name VARCHAR(48) PRIMARY KEY,
    description VARCHAR(240) NOT NULL
);

CREATE TABLE identity_permissions (
    code VARCHAR(64) PRIMARY KEY,
    description VARCHAR(240) NOT NULL
);

CREATE TABLE identity_user_roles (
    user_id UUID NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    role_name VARCHAR(48) NOT NULL REFERENCES identity_roles(name),
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (user_id, role_name)
);

CREATE TABLE identity_role_permissions (
    role_name VARCHAR(48) NOT NULL REFERENCES identity_roles(name) ON DELETE CASCADE,
    permission_code VARCHAR(64) NOT NULL REFERENCES identity_permissions(code) ON DELETE CASCADE,
    PRIMARY KEY (role_name, permission_code)
);

CREATE TABLE identity_otp_challenges (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    purpose VARCHAR(32) NOT NULL CHECK (purpose IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET')),
    code_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    consumed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX ix_identity_otp_active ON identity_otp_challenges(user_id, purpose, created_at DESC);

CREATE TABLE identity_refresh_sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    family_id UUID NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked_at TIMESTAMP WITH TIME ZONE,
    replaced_by_hash VARCHAR(64),
    user_agent VARCHAR(500),
    client_ip VARCHAR(64)
);

CREATE INDEX ix_identity_refresh_family ON identity_refresh_sessions(family_id);
CREATE INDEX ix_identity_refresh_user ON identity_refresh_sessions(user_id, revoked_at);

CREATE TABLE identity_security_events (
    id UUID PRIMARY KEY,
    actor_user_id UUID REFERENCES identity_users(id) ON DELETE SET NULL,
    target_user_id UUID REFERENCES identity_users(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    safe_metadata VARCHAR(1000),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX ix_identity_security_events_user ON identity_security_events(target_user_id, created_at DESC);

INSERT INTO identity_roles (name, description) VALUES
    ('STUDENT', 'Student account'),
    ('PROFESSOR', 'Professor account'),
    ('ADMIN', 'University administrator'),
    ('SUPER_ADMIN', 'System administrator');

INSERT INTO identity_permissions (code, description) VALUES
    ('USER_READ', 'View user accounts'),
    ('ACCOUNT_STATUS_UPDATE', 'Change account status'),
    ('USER_ROLE_ASSIGN', 'Assign or remove user roles'),
    ('ROLE_PERMISSION_ASSIGN', 'Assign permissions to roles'),
    ('SECURITY_EVENT_READ', 'View security events');

INSERT INTO identity_role_permissions (role_name, permission_code) VALUES
    ('ADMIN', 'USER_READ'),
    ('ADMIN', 'ACCOUNT_STATUS_UPDATE'),
    ('SUPER_ADMIN', 'USER_READ'),
    ('SUPER_ADMIN', 'ACCOUNT_STATUS_UPDATE'),
    ('SUPER_ADMIN', 'USER_ROLE_ASSIGN'),
    ('SUPER_ADMIN', 'ROLE_PERMISSION_ASSIGN'),
    ('SUPER_ADMIN', 'SECURITY_EVENT_READ');
