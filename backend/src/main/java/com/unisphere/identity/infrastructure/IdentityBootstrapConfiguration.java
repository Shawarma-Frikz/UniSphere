package com.unisphere.identity.infrastructure;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.unisphere.identity.domain.AccountStatus;
import com.unisphere.identity.application.IdentityException;
import org.springframework.http.HttpStatus;

@Configuration
public class IdentityBootstrapConfiguration {
    @Bean
    ApplicationRunner bootstrapSuperAdmin(IdentityRepository repository, PasswordEncoder passwordEncoder, Clock clock,
            @Value("${identity.bootstrap.super-admin-email:}") String email,
            @Value("${identity.bootstrap.super-admin-password:}") String password) {
        return args -> {
            if (email.isBlank() && password.isBlank()) return;
            if (email.isBlank() || password.isBlank() || !email.contains("@") || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length < 12
                    || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
                throw new IllegalStateException("Configure both a valid bootstrap super-admin email and a 12–72 byte password, or leave both unset.");
            }
            String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
            if (repository.findByEmail(normalizedEmail).isPresent()) return;
            Instant now = clock.instant();
            UUID id = UUID.randomUUID();
            repository.insertUser(id, normalizedEmail, "System administrator", passwordEncoder.encode(password),
                    AccountStatus.ACTIVE, now, now);
            repository.assignRole(id, "SUPER_ADMIN");
            repository.recordSecurityEvent(null, id, "BOOTSTRAP_SUPER_ADMIN_CREATED", null, now);
        };
    }
}
