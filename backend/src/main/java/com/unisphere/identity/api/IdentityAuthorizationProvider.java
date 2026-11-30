package com.unisphere.identity.api;

import java.util.Set;
import java.util.UUID;
import java.util.Optional;

/** Public identity-module contract for resolving current authorization data. */
public interface IdentityAuthorizationProvider {
    Optional<AuthorizationSnapshot> findActiveAuthorization(UUID userId);

    record AuthorizationSnapshot(Set<String> roles, Set<String> permissions) {
        public AuthorizationSnapshot {
            roles = Set.copyOf(roles);
            permissions = Set.copyOf(permissions);
        }
    }
}
