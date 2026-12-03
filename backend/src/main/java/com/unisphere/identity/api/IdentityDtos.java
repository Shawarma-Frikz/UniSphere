package com.unisphere.identity.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import com.unisphere.identity.domain.AccountStatus;

public final class IdentityDtos {
    private IdentityDtos() {}

    public record RegisterRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Size(min = 12, max = 72) String password,
            @NotBlank @Size(min = 2, max = 160) String displayName) {}

    public record EmailRequest(@NotBlank @Email @Size(max = 320) String email) {}

    public record VerifyEmailRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Pattern(regexp = "[0-9]{6}") String code) {}

    public record LoginRequest(@NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Size(max = 72) String password) {}

    public record PasswordResetRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Pattern(regexp = "[0-9]{6}") String code,
            @NotBlank @Size(min = 12, max = 72) String newPassword) {}

    public record CompleteStaffInvitationRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Pattern(regexp = "[0-9]{6}") String code,
            @NotBlank @Size(min = 12, max = 72) String newPassword) {}

    public record StaffInvitationRequest(
            @NotBlank @Email @Size(max = 320) String email,
            @NotBlank @Size(min = 2, max = 160) String displayName,
            @NotBlank @Size(max = 48) String role) {}

    public record StaffInvitationResponse(
            UUID userId, String email, String displayName, String role, AccountStatus status) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(min = 2, max = 160) String displayName,
            @Size(max = 1000) String bio,
            @PastOrPresent LocalDate dateOfBirth,
            @Size(max = 32) String gender,
            @Pattern(regexp = "^$|^[+0-9()\\s-]{5,32}$") @Size(max = 32) String phoneNumber,
            @Size(max = 750000) String avatarDataUrl) {}

    public record RolesRequest(@NotEmpty @Size(max = 4) Set<@NotBlank @Size(max = 48) String> roles) {}

    public record PermissionsRequest(@NotNull Set<@NotBlank @Size(max = 64) String> permissions) {}

    public record AccountStatusRequest(@NotNull AccountStatus status) {}

    public record RegistrationAccepted(String message) {}

    public record CurrentUserResponse(UUID id, String email, String displayName, AccountStatus status,
            Instant emailVerifiedAt, List<String> roles, List<String> permissions,
            String bio, LocalDate dateOfBirth, String gender, String phoneNumber, String avatarDataUrl) {}

    public record TokenResponse(String accessToken, String tokenType, long expiresIn, CurrentUserResponse user) {}

    public record CsrfResponse(String headerName, String parameterName, String token) {}

    public record SecurityEventResponse(UUID id, UUID actorUserId, UUID targetUserId, String eventType,
            String safeMetadata, Instant createdAt) {}

    public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
}
