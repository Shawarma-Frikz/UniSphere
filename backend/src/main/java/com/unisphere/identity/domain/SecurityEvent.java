package com.unisphere.identity.domain;

import java.time.Instant;
import java.util.UUID;

public record SecurityEvent(UUID id, UUID actorUserId, UUID targetUserId, String eventType,
        String safeMetadata, Instant createdAt) {}
