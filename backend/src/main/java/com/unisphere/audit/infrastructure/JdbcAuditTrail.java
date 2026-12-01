package com.unisphere.audit.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.unisphere.common.api.AuditTrail;

@Component
public class JdbcAuditTrail implements AuditTrail {
    private final JdbcTemplate jdbc;
    public JdbcAuditTrail(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override public void record(UUID actorId, String action, String entityType, UUID entityId, String safeMetadata) {
        jdbc.update("INSERT INTO audit_events(id,actor_user_id,action,entity_type,entity_id,safe_metadata,request_id,created_at) VALUES(?,?,?,?,?,?,?,?)",
                UUID.randomUUID(), actorId, action, entityType, entityId, safe(safeMetadata, 1000), safe(MDC.get("requestId"),64), Timestamp.from(Instant.now()));
    }

    private static String safe(String value, int max) { return value == null ? null : value.substring(0, Math.min(value.length(), max)); }
}
