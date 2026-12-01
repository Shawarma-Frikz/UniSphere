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
}
