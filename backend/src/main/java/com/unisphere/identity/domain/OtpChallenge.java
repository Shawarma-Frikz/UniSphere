package com.unisphere.identity.domain;

import java.time.Instant;
import java.util.UUID;

public record OtpChallenge(UUID id, UUID userId, OtpPurpose purpose, String codeHash,
        Instant createdAt, Instant expiresAt, int attempts, Instant consumedAt) {}
