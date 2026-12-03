ALTER TABLE identity_users
    ADD COLUMN bio VARCHAR(1000),
    ADD COLUMN date_of_birth DATE,
    ADD COLUMN gender VARCHAR(32),
    ADD COLUMN phone_number VARCHAR(32),
    ADD COLUMN avatar_data_url TEXT;
