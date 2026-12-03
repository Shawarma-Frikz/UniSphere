CREATE TABLE academic_schedule_series (
    id UUID PRIMARY KEY,
    offering_id UUID NOT NULL REFERENCES academic_course_offerings(id),
    resource_id UUID NOT NULL REFERENCES academic_resources(id),
    professor_user_id UUID NOT NULL REFERENCES identity_users(id),
    title VARCHAR(160) NOT NULL,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    starts_at TIME NOT NULL,
    ends_at TIME NOT NULL,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_schedule_series_dates CHECK (ends_on >= starts_on),
    CONSTRAINT ck_schedule_series_time CHECK (ends_at > starts_at)
);
CREATE INDEX ix_schedule_series_offering ON academic_schedule_series(offering_id, cancelled_at);

ALTER TABLE academic_class_sessions
    ADD COLUMN schedule_series_id UUID REFERENCES academic_schedule_series(id);
CREATE INDEX ix_class_sessions_series ON academic_class_sessions(schedule_series_id, starts_at);

CREATE TABLE academic_schedule_breaks (
    id UUID PRIMARY KEY,
    semester_id UUID NOT NULL REFERENCES academic_semesters(id),
    title VARCHAR(120) NOT NULL,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    starts_at TIME NOT NULL,
    ends_at TIME NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT ck_schedule_break_dates CHECK (ends_on >= starts_on),
    CONSTRAINT ck_schedule_break_time CHECK (ends_at > starts_at)
);
CREATE INDEX ix_schedule_breaks_semester ON academic_schedule_breaks(semester_id, day_of_week);
