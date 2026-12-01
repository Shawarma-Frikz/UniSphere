package com.unisphere.common.api;

import java.util.UUID;

/** Narrow contract for recording safe, business-relevant audit events. */
public interface AuditTrail {
    void record(UUID actorId, String action, String entityType, UUID entityId, String safeMetadata);
}
