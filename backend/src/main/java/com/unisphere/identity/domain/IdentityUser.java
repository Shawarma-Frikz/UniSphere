package com.unisphere.identity.domain;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record IdentityUser(
        UUID id,
        String email,
        String displayName,
        String passwordHash,
        AccountStatus status,
        Instant emailVerifiedAt,
        Instant createdAt,
        Instant updatedAt,
        Set<String> roles,
        Set<String> permissions) {
    public IdentityUser {
        roles = Set.copyOf(roles);
        permissions = Set.copyOf(permissions);
    }
}
