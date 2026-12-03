package com.unisphere.identity.infrastructure;

import java.util.UUID;
import org.springframework.stereotype.Component;
import com.unisphere.identity.api.IdentityDirectory;
import com.unisphere.identity.domain.AccountStatus;

@Component
public class DatabaseIdentityDirectory implements IdentityDirectory {
    private final IdentityRepository repository;
    public DatabaseIdentityDirectory(IdentityRepository repository){this.repository=repository;}

    @Override public boolean isActiveVerifiedProfessor(UUID userId){
        return repository.findById(userId)
                .filter(user -> user.status()==AccountStatus.ACTIVE && user.emailVerifiedAt()!=null)
                .filter(user -> user.roles().contains("PROFESSOR"))
                .isPresent();
    }

    @Override public java.util.Optional<String> activeStudentDisplayName(UUID userId){
        return repository.findById(userId)
                .filter(user -> user.status()==AccountStatus.ACTIVE && user.emailVerifiedAt()!=null)
                .filter(user -> user.roles().contains("STUDENT"))
                .map(com.unisphere.identity.domain.IdentityUser::displayName);
    }

    @Override public boolean lockActiveVerifiedProfessor(UUID userId){return repository.lockActiveVerifiedRole(userId,"PROFESSOR");}
    @Override public boolean lockActiveVerifiedStudent(UUID userId){return repository.lockActiveVerifiedRole(userId,"STUDENT");}
    @Override public java.util.Optional<IdentityDirectory.UserContact> activeVerifiedContact(UUID userId){
        java.util.List<IdentityDirectory.UserContact> contacts=repository.activeContacts(userId);
        if(contacts.isEmpty())return java.util.Optional.empty();
        IdentityDirectory.UserContact first=contacts.get(0);
        return java.util.Optional.of(new IdentityDirectory.UserContact(first.id(),first.email(),first.displayName(),contacts.stream().map(IdentityDirectory.UserContact::roles).flatMap(java.util.Set::stream).collect(java.util.stream.Collectors.toSet())));
    }
    @Override public java.util.List<IdentityDirectory.UserContact> activeVerifiedUsersWithAnyRole(java.util.Set<String> roles){return repository.activeContacts(roles);}
    @Override public java.util.List<IdentityDirectory.UserContact> activeVerifiedUsersWithAnyRoleAndPermission(
            java.util.Set<String> roles, String permissionCode) {
        return repository.activeContactsWithRolePermission(roles, permissionCode);
    }
    @Override public boolean isActiveVerifiedAdmin(UUID userId){return repository.isActiveVerifiedAdmin(userId);}
}
