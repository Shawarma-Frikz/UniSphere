package com.unisphere.audit.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.unisphere.audit.domain.AuditEvent;

@RestController
public class AuditController {
    private final JdbcTemplate jdbc;
    public AuditController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/api/v1/admin/audit-events")
    @PreAuthorize("hasAuthority('AUDIT_EVENT_READ')")
    public List<AuditEvent> search(@RequestParam(required=false) String entityType,
            @RequestParam(required=false) UUID entityId, @RequestParam(defaultValue="50") int limit) {
        int bounded = Math.max(1, Math.min(limit, 100));
        String normalized = entityType == null || entityType.isBlank() ? null : entityType.trim().toUpperCase(java.util.Locale.ROOT);
        StringBuilder sql = new StringBuilder("SELECT id,actor_user_id,action,entity_type,entity_id,safe_metadata,request_id,created_at FROM audit_events WHERE 1=1");
        java.util.ArrayList<Object> args = new java.util.ArrayList<>();
        if (normalized != null) { sql.append(" AND entity_type=?"); args.add(normalized); }
        if (entityId != null) { sql.append(" AND entity_id=?"); args.add(entityId); }
        sql.append(" ORDER BY created_at DESC,id LIMIT ?");
        args.add(bounded);
        return jdbc.query(sql.toString(),
                (rs,n)->new AuditEvent(rs.getObject("id",UUID.class),rs.getObject("actor_user_id",UUID.class),rs.getString("action"),rs.getString("entity_type"),rs.getObject("entity_id",UUID.class),rs.getString("safe_metadata"),rs.getString("request_id"),rs.getTimestamp("created_at").toInstant()),args.toArray());
    }
}
