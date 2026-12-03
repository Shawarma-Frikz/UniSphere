package com.unisphere.identity.domain;

import java.time.Instant;
import java.util.UUID;

public record StaffInvitationChallenge(
        UUID id,
        UUID userId,
        String codeHash,
        Instant createdAt,
        Instant expiresAt,
        int attempts,
        Instant consumedAt) {}
