package com.unisphere.identity.api;

import java.util.UUID;
import java.util.Optional;

/** Read-only identity-module contract for other business modules. */
public interface IdentityDirectory {
    boolean isActiveVerifiedProfessor(UUID userId);
    Optional<String> activeStudentDisplayName(UUID userId);
    boolean lockActiveVerifiedProfessor(UUID userId);
    boolean lockActiveVerifiedStudent(UUID userId);
}
