package com.unisphere.identity.api;

import java.util.List;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import com.unisphere.identity.api.IdentityDtos.AccountStatusRequest;
import com.unisphere.identity.api.IdentityDtos.StaffInvitationRequest;
import com.unisphere.identity.api.IdentityDtos.StaffInvitationResponse;
import com.unisphere.identity.api.IdentityDtos.CurrentUserResponse;
import com.unisphere.identity.api.IdentityDtos.PermissionsRequest;
import com.unisphere.identity.api.IdentityDtos.PageResponse;
import com.unisphere.identity.api.IdentityDtos.RolesRequest;
import com.unisphere.identity.api.IdentityDtos.SecurityEventResponse;
import com.unisphere.identity.application.IdentityService;
import com.unisphere.identity.domain.SecurityEvent;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Identity administration", description = "Permission-protected user, role and security event administration")
public class AdminIdentityController {
    private final IdentityService identityService;

    public AdminIdentityController(IdentityService identityService) { this.identityService = identityService; }

    @GetMapping("/users")
    @PreAuthorize("hasAuthority('USER_READ')")
    @Operation(summary = "List user account summaries")
    public PageResponse<CurrentUserResponse> users(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        IdentityService.UserPage result = identityService.listUsers(page, size);
        return new PageResponse<>(result.content().stream().map(IdentityController::toResponse).toList(),
                result.page(), result.size(), result.totalElements(), result.totalPages());
    }

    @PostMapping("/users/invitations")
    @PreAuthorize("hasRole('SUPER_ADMIN') and hasAuthority('USER_CREATE')")
    @Operation(summary = "Create a pending staff account and email a one-time setup invitation")
    public ResponseEntity<StaffInvitationResponse> inviteStaff(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody StaffInvitationRequest request, HttpServletRequest httpRequest) {
        var user = identityService.inviteStaff(UUID.fromString(jwt.getSubject()), request.email(),
                request.displayName(), request.role(), httpRequest.getRemoteAddr());
        String role = request.role().trim().toUpperCase(java.util.Locale.ROOT);
        StaffInvitationResponse response = new StaffInvitationResponse(
                user.id(), user.email(), user.displayName(), role, user.status());
        var location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/v1/admin/users/{userId}").buildAndExpand(user.id()).toUri();
        return ResponseEntity.created(location).body(response);
    }

    @PostMapping("/users/{userId}/invitation/resend")
    @PreAuthorize("hasRole('SUPER_ADMIN') and hasAuthority('USER_CREATE')")
    @Operation(summary = "Resend a pending staff account invitation")
    public ResponseEntity<Void> resendStaffInvitation(@AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID userId, HttpServletRequest httpRequest) {
        identityService.resendStaffInvitation(UUID.fromString(jwt.getSubject()), userId,
                httpRequest.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/users/{userId}/status")
    @PreAuthorize("hasAuthority('ACCOUNT_STATUS_UPDATE')")
    @Operation(summary = "Change a user's account status")
    public void updateStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID userId,
            @Valid @RequestBody AccountStatusRequest request) {
        identityService.updateAccountStatus(UUID.fromString(jwt.getSubject()), userId, request.status());
    }

    @PutMapping("/users/{userId}/roles")
    @PreAuthorize("hasAuthority('USER_ROLE_ASSIGN')")
    @Operation(summary = "Replace a user's role assignments")
    public void assignRoles(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID userId,
            @Valid @RequestBody RolesRequest request) {
        identityService.replaceUserRoles(UUID.fromString(jwt.getSubject()), userId, request.roles());
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('ROLE_PERMISSION_ASSIGN')")
    @Operation(summary = "List available roles")
    public List<String> roles() { return identityService.roles(); }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('ROLE_PERMISSION_ASSIGN')")
    @Operation(summary = "List available permissions")
    public List<String> permissions() { return identityService.permissions(); }

    @GetMapping("/roles/{roleName}/permissions")
    @PreAuthorize("hasAuthority('ROLE_PERMISSION_ASSIGN')")
    @Operation(summary = "List permissions currently assigned to a role")
    public List<String> rolePermissions(@PathVariable String roleName) {
        return identityService.rolePermissions(roleName);
    }

    @PutMapping("/roles/{roleName}/permissions")
    @PreAuthorize("hasAuthority('ROLE_PERMISSION_ASSIGN')")
    @Operation(summary = "Replace permissions assigned to a role")
    public void assignPermissions(@AuthenticationPrincipal Jwt jwt, @PathVariable String roleName,
            @Valid @RequestBody PermissionsRequest request) {
        identityService.replaceRolePermissions(UUID.fromString(jwt.getSubject()), roleName, request.permissions());
    }

    @GetMapping("/security-events")
    @PreAuthorize("hasAuthority('SECURITY_EVENT_READ')")
    @Operation(summary = "List recent security events without authentication secrets")
    public List<SecurityEventResponse> securityEvents(@RequestParam(defaultValue = "25") int limit) {
        return identityService.securityEvents(limit).stream().map(AdminIdentityController::toResponse).toList();
    }

    private static SecurityEventResponse toResponse(SecurityEvent event) {
        return new SecurityEventResponse(event.id(), event.actorUserId(), event.targetUserId(), event.eventType(),
                event.safeMetadata(), event.createdAt());
    }
}
