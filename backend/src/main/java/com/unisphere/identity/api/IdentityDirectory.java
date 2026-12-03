package com.unisphere.identity.api;

import java.util.UUID;
import java.util.Optional;
import java.util.List;
import java.util.Set;

/** Read-only identity-module contract for other business modules. */
public interface IdentityDirectory {
    record UserContact(UUID id, String email, String displayName, Set<String> roles) {}
    boolean isActiveVerifiedProfessor(UUID userId);
    Optional<String> activeStudentDisplayName(UUID userId);
    boolean lockActiveVerifiedProfessor(UUID userId);
    boolean lockActiveVerifiedStudent(UUID userId);
    Optional<UserContact> activeVerifiedContact(UUID userId);
    List<UserContact> activeVerifiedUsersWithAnyRole(Set<String> roles);
    List<UserContact> activeVerifiedUsersWithAnyRoleAndPermission(Set<String> roles, String permissionCode);
    boolean isActiveVerifiedAdmin(UUID userId);
}
