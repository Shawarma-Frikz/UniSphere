package com.unisphere.identity.domain;

import java.time.Instant;
import java.util.UUID;

public record RefreshSession(UUID id, UUID userId, UUID familyId, String tokenHash,
        Instant createdAt, Instant expiresAt, Instant revokedAt, String replacedByHash) {}
