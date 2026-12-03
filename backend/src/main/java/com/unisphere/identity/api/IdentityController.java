package com.unisphere.identity.api;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.unisphere.identity.application.IdentityService;
import com.unisphere.identity.api.IdentityDtos.CurrentUserResponse;
import com.unisphere.identity.api.IdentityDtos.UpdateProfileRequest;
import com.unisphere.identity.domain.IdentityUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/users/me")
@Tag(name = "Users", description = "Current account profile")
public class IdentityController {
    private final IdentityService identityService;

    public IdentityController(IdentityService identityService) { this.identityService = identityService; }

    @GetMapping
    @Operation(summary = "Get the authenticated user's own profile")
    public CurrentUserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return toResponse(identityService.currentUser(UUID.fromString(jwt.getSubject())));
    }

    @PutMapping
    @Operation(summary = "Update the authenticated user's profile")
    public CurrentUserResponse update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody UpdateProfileRequest request) {
        return toResponse(identityService.updateProfile(UUID.fromString(jwt.getSubject()),
                request.displayName(), request.bio(), request.dateOfBirth(),
                request.gender(), request.phoneNumber(), request.avatarDataUrl()));
    }

    static CurrentUserResponse toResponse(IdentityUser user) {
        return new CurrentUserResponse(user.id(), user.email(), user.displayName(), user.status(),
                user.emailVerifiedAt(), user.roles().stream().sorted().toList(), user.permissions().stream().sorted().toList(),
                user.bio(), user.dateOfBirth(), user.gender(), user.phoneNumber(), user.avatarDataUrl());
    }
}
