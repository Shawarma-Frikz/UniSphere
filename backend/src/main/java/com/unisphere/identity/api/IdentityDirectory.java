package com.unisphere.identity.api;

import java.util.UUID;

/** Read-only identity-module contract for other business modules. */
public interface IdentityDirectory {
    boolean isActiveVerifiedProfessor(UUID userId);
}
