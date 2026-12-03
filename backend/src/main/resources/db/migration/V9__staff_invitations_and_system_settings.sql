CREATE TABLE identity_staff_invitation_challenges (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
    code_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    consumed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX ix_identity_staff_invitation_active
    ON identity_staff_invitation_challenges(user_id, created_at DESC);

CREATE TABLE system_runtime_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    student_registration_enabled BOOLEAN NOT NULL,
    maintenance_mode BOOLEAN NOT NULL,
    maintenance_message VARCHAR(500) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_by UUID REFERENCES identity_users(id)
);

INSERT INTO system_runtime_settings (
    id, student_registration_enabled, maintenance_mode, maintenance_message, updated_at
) VALUES (
    1, TRUE, FALSE, 'UniSphere is temporarily undergoing maintenance. Please try again soon.', CURRENT_TIMESTAMP
);

INSERT INTO identity_permissions (code, description) VALUES
    ('USER_CREATE', 'Create and invite staff accounts'),
    ('SYSTEM_CONFIGURATION_MANAGE', 'Read and update runtime system configuration');

INSERT INTO identity_role_permissions (role_name, permission_code) VALUES
    ('SUPER_ADMIN', 'USER_CREATE'),
    ('SUPER_ADMIN', 'SYSTEM_CONFIGURATION_MANAGE');
