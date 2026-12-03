package com.unisphere.system.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SystemSettingsRepository {
    private final JdbcTemplate jdbc;

    public SystemSettingsRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public RuntimeSettings get() {
        return jdbc.queryForObject("""
                SELECT student_registration_enabled, maintenance_mode, maintenance_message, updated_at
                FROM system_runtime_settings WHERE id = 1
                """, (rs, rowNum) -> new RuntimeSettings(
                rs.getBoolean("student_registration_enabled"),
                rs.getBoolean("maintenance_mode"),
                rs.getString("maintenance_message"),
                rs.getTimestamp("updated_at").toInstant()));
    }

    public void update(boolean studentRegistrationEnabled, boolean maintenanceMode,
            String maintenanceMessage, UUID updatedBy, Instant updatedAt) {
        int updated = jdbc.update("""
                UPDATE system_runtime_settings
                SET student_registration_enabled = ?, maintenance_mode = ?,
                    maintenance_message = ?, updated_by = ?, updated_at = ?
                WHERE id = 1
                """, studentRegistrationEnabled, maintenanceMode, maintenanceMessage,
                updatedBy, Timestamp.from(updatedAt));
        if (updated != 1) {
            throw new IllegalStateException("The system runtime settings row is missing.");
        }
    }

    public record RuntimeSettings(boolean studentRegistrationEnabled, boolean maintenanceMode,
            String maintenanceMessage, Instant updatedAt) {}
}
