package com.unisphere.audit.domain;

import java.time.Instant;
import java.util.UUID;

public record AuditEvent(UUID id, UUID actorUserId, String action, String entityType, UUID entityId,
        String safeMetadata, String requestId, Instant createdAt) {}
