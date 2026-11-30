package com.unisphere.identity.infrastructure;

import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import com.unisphere.identity.api.IdentityAuthorizationProvider;
import com.unisphere.identity.api.IdentityAuthorizationProvider.AuthorizationSnapshot;
import com.unisphere.identity.domain.AccountStatus;

@Component
public class DatabaseIdentityAuthorizationProvider implements IdentityAuthorizationProvider {
    private final IdentityRepository repository;

    public DatabaseIdentityAuthorizationProvider(IdentityRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<AuthorizationSnapshot> findActiveAuthorization(UUID userId) {
        return repository.findById(userId)
                .filter(user -> user.status() == AccountStatus.ACTIVE && user.emailVerifiedAt() != null)
                .map(user -> new AuthorizationSnapshot(user.roles(), user.permissions()));
    }
}
