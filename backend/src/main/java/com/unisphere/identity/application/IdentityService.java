package com.unisphere.identity.application;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.unisphere.identity.domain.AccountStatus;
import com.unisphere.identity.domain.IdentityUser;
import com.unisphere.identity.domain.OtpChallenge;
import com.unisphere.identity.domain.OtpPurpose;
import com.unisphere.identity.domain.RefreshSession;
import com.unisphere.identity.domain.SecurityEvent;
import com.unisphere.identity.domain.StaffInvitationChallenge;
import com.unisphere.identity.infrastructure.IdentityRepository;
import com.unisphere.system.application.SystemSettingsService;
import org.springframework.web.util.UriComponentsBuilder;

@Service
public class IdentityService {
    private static final String INVALID_OTP = "The code is invalid, expired, or already used.";
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long RATE_WINDOW_SECONDS = 900;
    private static final Logger LOGGER = LoggerFactory.getLogger(IdentityService.class);

    private final IdentityRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService tokenService;
    private final IdentityEmailSender emailSender;
    private final IdentityRateLimiter rateLimiter;
    private final SystemSettingsService systemSettingsService;
    private final Clock clock;
    private final int otpExpiryMinutes;
    private final int otpResendSeconds;
    private final int otpMaxAttempts;
    private final long refreshTokenDays;
    private final String frontendUrl;
    private final String dummyPasswordHash;

    public IdentityService(IdentityRepository repository, PasswordEncoder passwordEncoder,
            JwtTokenService tokenService, IdentityEmailSender emailSender, IdentityRateLimiter rateLimiter,
            SystemSettingsService systemSettingsService, Clock clock,
            @Value("${identity.otp.expiry-minutes:5}") int otpExpiryMinutes,
            @Value("${identity.otp.resend-seconds:60}") int otpResendSeconds,
            @Value("${identity.otp.max-attempts:5}") int otpMaxAttempts,
            @Value("${security.jwt.refresh-token-days:30}") long refreshTokenDays,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.emailSender = emailSender;
        this.rateLimiter = rateLimiter;
        this.systemSettingsService = systemSettingsService;
        this.clock = clock;
        this.otpExpiryMinutes = otpExpiryMinutes;
        this.otpResendSeconds = otpResendSeconds;
        this.otpMaxAttempts = otpMaxAttempts;
        this.refreshTokenDays = refreshTokenDays;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.dummyPasswordHash = passwordEncoder.encode("login-placeholder-" + UUID.randomUUID());
    }

    @Transactional
    public void register(String emailInput, String password, String displayName, String clientIp) {
        requireStudentRegistrationAvailable();
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        validatePassword(password);
        rateLimiter.check("register", email, clientIp, 3, 30, RATE_WINDOW_SECONDS);
        if (repository.findByEmail(email).isPresent()) return;

        Instant now = clock.instant();
        UUID userId = UUID.randomUUID();
        repository.insertUser(userId, email, displayName.trim(), passwordEncoder.encode(password),
                AccountStatus.PENDING_VERIFICATION, null, now);
        repository.assignRole(userId, "STUDENT");
        repository.recordSecurityEvent(null, userId, "REGISTRATION_STARTED", null, now);
        issueOtp(userId, email, OtpPurpose.EMAIL_VERIFICATION);
    }

    @Transactional
    public IdentityUser inviteStaff(UUID actorId, String emailInput, String displayNameInput,
            String roleInput, String clientIp) {
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        String displayName = displayNameInput == null ? "" : displayNameInput.trim();
        if (displayName.length() < 2 || displayName.length() > 160) {
            throw badRequest("INVALID_DISPLAY_NAME", "Display name must contain 2 to 160 characters.");
        }
        String role = roleInput == null ? "" : roleInput.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("ADMIN", "PROFESSOR").contains(role)) {
            throw badRequest("INVALID_STAFF_ROLE", "Staff invitations may only create ADMIN or PROFESSOR accounts.");
        }
        rateLimiter.check("staff-invitation-send", email, clientIp, 3, 10, RATE_WINDOW_SECONDS);
        if (repository.findByEmail(email).isPresent()) {
            throw conflict("EMAIL_ALREADY_REGISTERED", "An account already exists for this email address.");
        }

        Instant now = clock.instant();
        UUID userId = UUID.randomUUID();
        String unusablePassword = "invitation-placeholder-" + UUID.randomUUID();
        try {
            repository.insertUser(userId, email, displayName, passwordEncoder.encode(unusablePassword),
                    AccountStatus.PENDING_VERIFICATION, null, now);
        } catch (DuplicateKeyException exception) {
            throw conflict("EMAIL_ALREADY_REGISTERED", "An account already exists for this email address.");
        }
        repository.assignRole(userId, role);
        IdentityUser invitedUser = repository.findById(userId).orElseThrow(IdentityService::notFound);
        issueStaffInvitation(invitedUser);
        repository.recordSecurityEvent(actorId, userId, "STAFF_INVITATION_SENT", "role=" + role, now);
        return invitedUser;
    }

    @Transactional
    public void resendStaffInvitation(UUID actorId, UUID targetId, String clientIp) {
        IdentityUser target = repository.findById(targetId).orElseThrow(IdentityService::notFound);
        if (target.status() != AccountStatus.PENDING_VERIFICATION || target.emailVerifiedAt() != null
                || !isStaffAccount(target)) {
            throw notFound();
        }
        rateLimiter.check("staff-invitation-send", target.email(), clientIp, 3, 10, RATE_WINDOW_SECONDS);
        issueStaffInvitation(target);
        repository.recordSecurityEvent(actorId, targetId, "STAFF_INVITATION_RESENT",
                "roles=" + String.join(",", target.roles().stream().sorted().toList()), clock.instant());
    }

    @Transactional(noRollbackFor = IdentityException.class)
    public void completeStaffInvitation(String emailInput, String code, String newPassword, String clientIp) {
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        validatePassword(newPassword);
        rateLimiter.check("staff-invitation-complete", email, clientIp, 10, 300, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        StaffInvitationChallenge challenge = user == null ? null
                : repository.latestStaffInvitationForUpdate(user.id()).orElse(null);
        validateStaffInvitation(user, challenge, code);

        Instant now = clock.instant();
        String passwordHash = passwordEncoder.encode(newPassword);
        if (repository.completeStaffInvitation(user.id(), passwordHash, now) != 1) {
            throw badRequest("INVALID_OR_EXPIRED_INVITATION", INVALID_OTP);
        }
        repository.consumeStaffInvitation(challenge.id(), now);
        repository.recordSecurityEvent(null, user.id(), "STAFF_INVITATION_ACCEPTED",
                "roles=" + String.join(",", user.roles().stream().sorted().toList()), now);
    }

    @Transactional
    public void resendVerification(String emailInput, String clientIp) {
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        rateLimiter.check("verification-resend", email, clientIp, 3, 60, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        if (user == null || user.status() != AccountStatus.PENDING_VERIFICATION) return;
        if (!cooldownElapsed(user.id(), OtpPurpose.EMAIL_VERIFICATION)) return;
        issueOtp(user.id(), email, OtpPurpose.EMAIL_VERIFICATION);
    }

    @Transactional(noRollbackFor = IdentityException.class)
    public void verifyEmail(String emailInput, String code, String clientIp) {
        String email = normalizeEmail(emailInput);
        rateLimiter.check("verification-confirm", email, clientIp, 10, 300, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        OtpChallenge challenge = user == null ? null : repository.latestOtpForUpdate(user.id(), OtpPurpose.EMAIL_VERIFICATION).orElse(null);
        validateOtp(user, challenge, OtpPurpose.EMAIL_VERIFICATION, code);
        Instant now = clock.instant();
        repository.consumeOtp(challenge.id(), now);
        if (repository.markEmailVerified(user.id(), now) != 1) throw badRequest("INVALID_OR_EXPIRED_CODE", INVALID_OTP);
        repository.recordSecurityEvent(null, user.id(), "EMAIL_VERIFIED", null, now);
    }

    @Transactional(noRollbackFor = IdentityException.class)
    public TokenPair login(String emailInput, String password, String clientIp, String userAgent) {
        String email = normalizeEmail(emailInput);
        rateLimiter.check("login", email, clientIp, 8, 600, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        boolean passwordMatches = passwordEncoder.matches(password, user == null ? dummyPasswordHash : user.passwordHash());
        if (user == null || !passwordMatches || user.status() != AccountStatus.ACTIVE || user.emailVerifiedAt() == null) {
            repository.recordSecurityEvent(null, user == null ? null : user.id(), "LOGIN_FAILED", null, clock.instant());
            throw unauthorized();
        }
        Instant now = clock.instant();
        repository.recordSecurityEvent(user.id(), user.id(), "LOGIN_SUCCEEDED", null, now);
        return createSession(user, UUID.randomUUID(), clientIp, userAgent, now);
    }

    @Transactional(noRollbackFor = IdentityException.class)
    public TokenPair rotateRefreshToken(String rawToken, String clientIp, String userAgent) {
        if (rawToken == null || rawToken.length() < 32 || rawToken.length() > 256) throw unauthorized();
        Instant now = clock.instant();
        RefreshSession old = repository.findRefreshForUpdate(tokenService.hashRefreshToken(rawToken)).orElse(null);
        if (old == null) throw unauthorized();
        if (old.revokedAt() != null) {
            repository.revokeRefreshFamily(old.familyId(), now);
            repository.recordSecurityEvent(null, old.userId(), "REFRESH_REUSE_DETECTED", null, now);
            throw unauthorized();
        }
        if (!old.expiresAt().isAfter(now)) {
            repository.revokeRefreshFamily(old.familyId(), now);
            throw unauthorized();
        }
        IdentityUser user = repository.findById(old.userId()).orElse(null);
        if (user == null || user.status() != AccountStatus.ACTIVE || user.emailVerifiedAt() == null) {
            repository.revokeRefreshFamily(old.familyId(), now);
            throw unauthorized();
        }
        String nextRaw = tokenService.newOpaqueRefreshToken();
        String nextHash = tokenService.hashRefreshToken(nextRaw);
        repository.rotateRefreshSession(old.id(), now, nextHash);
        TokenPair pair = createSession(user, old.familyId(), clientIp, userAgent, now, nextRaw);
        repository.recordSecurityEvent(user.id(), user.id(), "REFRESH_ROTATED", null, now);
        return pair;
    }

    @Transactional
    public void logout(String rawToken) {
        if (rawToken == null || rawToken.length() < 32 || rawToken.length() > 256) return;
        RefreshSession session = repository.findRefreshForUpdate(tokenService.hashRefreshToken(rawToken)).orElse(null);
        if (session != null) {
            Instant now = clock.instant();
            repository.revokeRefreshFamily(session.familyId(), now);
            repository.recordSecurityEvent(session.userId(), session.userId(), "LOGOUT", null, now);
        }
    }

    @Transactional
    public void requestPasswordReset(String emailInput, String clientIp) {
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        rateLimiter.check("password-reset-request", email, clientIp, 3, 60, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        if (user == null || user.status() != AccountStatus.ACTIVE || user.emailVerifiedAt() == null) return;
        if (!cooldownElapsed(user.id(), OtpPurpose.PASSWORD_RESET)) return;
        issueOtp(user.id(), email, OtpPurpose.PASSWORD_RESET);
    }

    @Transactional(noRollbackFor = IdentityException.class)
    public void resetPassword(String emailInput, String code, String newPassword, String clientIp) {
        String email = normalizeEmail(emailInput);
        checkEmail(email);
        validatePassword(newPassword);
        rateLimiter.check("password-reset-confirm", email, clientIp, 10, 300, RATE_WINDOW_SECONDS);
        IdentityUser user = repository.findByEmail(email).orElse(null);
        OtpChallenge challenge = user == null ? null : repository.latestOtpForUpdate(user.id(), OtpPurpose.PASSWORD_RESET).orElse(null);
        validateOtp(user, challenge, OtpPurpose.PASSWORD_RESET, code);
        Instant now = clock.instant();
        repository.consumeOtp(challenge.id(), now);
        repository.updatePassword(user.id(), passwordEncoder.encode(newPassword), now);
        repository.revokeUserRefreshSessions(user.id(), now);
        repository.recordSecurityEvent(user.id(), user.id(), "PASSWORD_RESET", null, now);
    }

    @Transactional(readOnly = true)
    public IdentityUser currentUser(UUID userId) {
        IdentityUser user = repository.findById(userId).orElseThrow(IdentityService::unauthorized);
        if (user.status() != AccountStatus.ACTIVE) throw unauthorized();
        return user;
    }

    @Transactional
    public IdentityUser updateProfile(UUID userId, String displayName, String bio, java.time.LocalDate dateOfBirth,
            String gender, String phoneNumber, String avatarDataUrl) {
        currentUser(userId);
        String cleanBio = bio == null || bio.isBlank() ? null : bio.trim();
        String cleanGender = gender == null || gender.isBlank() ? null : gender.trim().toUpperCase(Locale.ROOT);
        if (cleanGender != null && !Set.of("FEMALE", "MALE", "NON_BINARY", "OTHER", "PREFER_NOT_TO_SAY").contains(cleanGender)) {
            throw badRequest("INVALID_GENDER", "Choose a supported gender option.");
        }
        if (dateOfBirth != null && dateOfBirth.isAfter(java.time.LocalDate.now(clock))) {
            throw badRequest("INVALID_BIRTHDAY", "Birthday cannot be in the future.");
        }
        String cleanPhone = phoneNumber == null || phoneNumber.isBlank() ? null : phoneNumber.trim();
        String cleanAvatar = avatarDataUrl == null || avatarDataUrl.isBlank() ? null : avatarDataUrl.trim();
        if (cleanAvatar != null && !(cleanAvatar.startsWith("data:image/png;base64,")
                || cleanAvatar.startsWith("data:image/jpeg;base64,")
                || cleanAvatar.startsWith("data:image/webp;base64,"))) {
            throw badRequest("INVALID_AVATAR", "Profile picture must be a PNG, JPEG, or WebP image.");
        }
        repository.updateProfile(userId, displayName.trim(), cleanBio, dateOfBirth, cleanGender, cleanPhone,
                cleanAvatar, clock.instant());
        return repository.findById(userId).orElseThrow(IdentityService::unauthorized);
    }

    @Transactional(readOnly = true)
    public UserPage listUsers(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw badRequest("INVALID_PAGE", "Page must be zero or greater and size must be between 1 and 100.");
        }
        long total = repository.countUsers();
        long offset = (long) page * size;
        int totalPages = (int) Math.min(Integer.MAX_VALUE, (total + size - 1) / size);
        return new UserPage(repository.findUsers(size, offset), page, size, total, totalPages);
    }

    @Transactional
    public void updateAccountStatus(UUID actorId, UUID targetId, AccountStatus status) {
        if (status == AccountStatus.PENDING_VERIFICATION) {
            throw badRequest("INVALID_ACCOUNT_STATUS", "An account cannot be manually returned to pending verification.");
        }
        IdentityUser target = repository.findById(targetId).orElseThrow(IdentityService::notFound);
        if (status == AccountStatus.ACTIVE && target.emailVerifiedAt() == null) {
            throw conflict("EMAIL_NOT_VERIFIED", "An account must verify its email before it can be activated.");
        }
        if (target.roles().contains("SUPER_ADMIN") && status != AccountStatus.ACTIVE) {
            repository.lockActiveSuperAdminAccounts();
            if (repository.countOtherActiveSuperAdmins(targetId) == 0) {
                throw conflict("LAST_SUPER_ADMIN", "The last active super administrator cannot be disabled.");
            }
        }
        Instant now = clock.instant();
        repository.updateStatus(targetId, status, now);
        if (status != AccountStatus.ACTIVE) repository.revokeUserRefreshSessions(targetId, now);
        repository.recordSecurityEvent(actorId, targetId, "ACCOUNT_STATUS_CHANGED", "status=" + status.name(), now);
    }

    @Transactional
    public void replaceUserRoles(UUID actorId, UUID targetId, Set<String> roleNames) {
        IdentityUser target = repository.findById(targetId).orElseThrow(IdentityService::notFound);
        Set<String> normalized = roleNames.stream().map(name -> name.trim().toUpperCase(Locale.ROOT)).collect(java.util.stream.Collectors.toUnmodifiableSet());
        if (normalized.isEmpty() || normalized.stream().anyMatch(role -> !repository.roleExists(role))) {
            throw badRequest("INVALID_ROLE", "The requested role set is empty or includes an unknown role.");
        }
        if (target.roles().contains("SUPER_ADMIN") && !normalized.contains("SUPER_ADMIN")
                && target.status() == AccountStatus.ACTIVE) {
            repository.lockActiveSuperAdminAccounts();
            if (repository.countOtherActiveSuperAdmins(targetId) == 0) {
                throw conflict("LAST_SUPER_ADMIN", "The last active super administrator cannot be removed.");
            }
        }
        Instant now = clock.instant();
        repository.replaceUserRoles(targetId, normalized);
        repository.revokeUserRefreshSessions(targetId, now);
        repository.recordSecurityEvent(actorId, targetId, "USER_ROLES_CHANGED", "roles=" + String.join(",", normalized.stream().sorted().toList()), now);
    }

    @Transactional
    public void replaceRolePermissions(UUID actorId, String roleName, Set<String> permissionCodes) {
        String role = roleName.trim().toUpperCase(Locale.ROOT);
        if (!repository.roleExists(role)) throw notFound();
        Set<String> normalized = permissionCodes.stream().map(code -> code.trim().toUpperCase(Locale.ROOT)).collect(java.util.stream.Collectors.toUnmodifiableSet());
        if (normalized.stream().anyMatch(code -> !repository.permissionExists(code))) {
            throw badRequest("INVALID_PERMISSION", "The requested permission set contains an unknown permission.");
        }
        Set<String> requiredSuperAdminPermissions = Set.of(
                "USER_ROLE_ASSIGN", "ROLE_PERMISSION_ASSIGN", "USER_CREATE", "SYSTEM_CONFIGURATION_MANAGE");
        if (role.equals("SUPER_ADMIN") && !normalized.containsAll(requiredSuperAdminPermissions)) {
            throw conflict("SUPER_ADMIN_RECOVERY_PERMISSION_REQUIRED",
                    "Super administrators must retain user, role, and system-configuration management permissions.");
        }
        repository.replaceRolePermissions(role, normalized);
        repository.recordSecurityEvent(actorId, null, "ROLE_PERMISSIONS_CHANGED", "role=" + role, clock.instant());
    }

    @Transactional(readOnly = true)
    public java.util.List<String> roles() { return repository.allRoles(); }

    @Transactional(readOnly = true)
    public java.util.List<String> permissions() { return repository.allPermissions(); }

    @Transactional(readOnly = true)
    public java.util.List<String> rolePermissions(String roleName) {
        String role = roleName.trim().toUpperCase(Locale.ROOT);
        if (!repository.roleExists(role)) throw notFound();
        return repository.rolePermissions(role);
    }

    @Transactional(readOnly = true)
    public java.util.List<SecurityEvent> securityEvents(int limit) {
        return repository.latestSecurityEvents(Math.max(1, Math.min(limit, 100)));
    }

    private void issueOtp(UUID userId, String email, OtpPurpose purpose) {
        Instant now = clock.instant();
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        repository.invalidateOtps(userId, purpose, now);
        repository.createOtp(UUID.randomUUID(), userId, purpose, tokenService.hashOtp(userId, purpose, code),
                now, now.plus(Duration.ofMinutes(otpExpiryMinutes)));
        try {
            if (purpose == OtpPurpose.EMAIL_VERIFICATION) emailSender.sendVerificationCode(email, code);
            else emailSender.sendPasswordResetCode(email, code);
        } catch (MailException exception) {
            repository.recordSecurityEvent(null, userId, "EMAIL_DELIVERY_FAILED", "purpose=" + purpose.name(), now);
        }
    }

    private void issueStaffInvitation(IdentityUser user) {
        Instant now = clock.instant();
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        repository.invalidateStaffInvitations(user.id(), now);
        repository.createStaffInvitation(UUID.randomUUID(), user.id(),
                tokenService.hashOtp(user.id(), OtpPurpose.STAFF_INVITATION, code),
                now, now.plus(Duration.ofMinutes(otpExpiryMinutes)));
        String invitationUrl = UriComponentsBuilder.fromUriString(frontendUrl)
                .path("/accept-invitation")
                .queryParam("email", user.email())
                .build()
                .encode()
                .toUriString();
        String role = user.roles().stream().filter(roleName -> Set.of("ADMIN", "PROFESSOR").contains(roleName))
                .sorted().findFirst().orElseThrow(IdentityService::notFound);
        try {
            emailSender.sendStaffInvitation(user.email(), user.displayName(), role, code,
                    invitationUrl, otpExpiryMinutes);
        } catch (MailException exception) {
            LOGGER.warn("Staff invitation email delivery failed for account {}", user.id(), exception);
            throw new IdentityException(HttpStatus.SERVICE_UNAVAILABLE, "INVITATION_EMAIL_UNAVAILABLE",
                    "The invitation email could not be delivered. The account was not created; try again shortly.");
        }
    }

    private void validateStaffInvitation(IdentityUser user, StaffInvitationChallenge challenge, String code) {
        Instant now = clock.instant();
        if (user == null || user.status() != AccountStatus.PENDING_VERIFICATION
                || user.emailVerifiedAt() != null || !isStaffAccount(user)
                || challenge == null || !user.id().equals(challenge.userId())
                || challenge.consumedAt() != null || challenge.attempts() >= otpMaxAttempts
                || !challenge.expiresAt().isAfter(now)) {
            throw badRequest("INVALID_OR_EXPIRED_INVITATION", INVALID_OTP);
        }
        if (!tokenService.matchesOtp(user.id(), OtpPurpose.STAFF_INVITATION, code, challenge.codeHash())) {
            repository.incrementStaffInvitationAttempts(challenge.id());
            if (challenge.attempts() + 1 >= otpMaxAttempts) {
                repository.consumeStaffInvitation(challenge.id(), now);
            }
            throw badRequest("INVALID_OR_EXPIRED_INVITATION", INVALID_OTP);
        }
    }

    private void requireStudentRegistrationAvailable() {
        var settings = systemSettingsService.getRuntimeSettings();
        if (settings.maintenanceMode()) {
            throw new IdentityException(HttpStatus.SERVICE_UNAVAILABLE, "MAINTENANCE_MODE",
                    settings.maintenanceMessage());
        }
        if (!settings.studentRegistrationEnabled()) {
            throw new IdentityException(HttpStatus.SERVICE_UNAVAILABLE, "REGISTRATION_DISABLED",
                    "New student registration is currently disabled by the university.");
        }
    }

    private static boolean isStaffAccount(IdentityUser user) {
        return user.roles().stream().anyMatch(role -> Set.of("ADMIN", "PROFESSOR").contains(role));
    }

    private boolean cooldownElapsed(UUID userId, OtpPurpose purpose) {
        return repository.lastOtpCreatedAt(userId, purpose)
                .map(last -> !last.plusSeconds(otpResendSeconds).isAfter(clock.instant())).orElse(true);
    }

    private void validateOtp(IdentityUser user, OtpChallenge challenge, OtpPurpose purpose, String code) {
        Instant now = clock.instant();
        if (user == null || challenge == null || !user.id().equals(challenge.userId()) || challenge.purpose() != purpose
                || challenge.consumedAt() != null || challenge.attempts() >= otpMaxAttempts || !challenge.expiresAt().isAfter(now)) {
            throw badRequest("INVALID_OR_EXPIRED_CODE", INVALID_OTP);
        }
        if (!tokenService.matchesOtp(user.id(), purpose, code, challenge.codeHash())) {
            repository.incrementOtpAttempts(challenge.id());
            if (challenge.attempts() + 1 >= otpMaxAttempts) repository.consumeOtp(challenge.id(), now);
            throw badRequest("INVALID_OR_EXPIRED_CODE", INVALID_OTP);
        }
    }

    private TokenPair createSession(IdentityUser user, UUID familyId, String clientIp, String userAgent, Instant now) {
        return createSession(user, familyId, clientIp, userAgent, now, tokenService.newOpaqueRefreshToken());
    }

    private TokenPair createSession(IdentityUser user, UUID familyId, String clientIp, String userAgent,
            Instant now, String rawRefreshToken) {
        String refreshHash = tokenService.hashRefreshToken(rawRefreshToken);
        Instant expiresAt = now.plus(Duration.ofDays(refreshTokenDays));
        repository.insertRefreshSession(new RefreshSession(UUID.randomUUID(), user.id(), familyId, refreshHash,
                now, expiresAt, null, null), userAgent, clientIp);
        return new TokenPair(tokenService.issue(user), rawRefreshToken, user);
    }

    private static void checkEmail(String email) {
        if (email.length() > 320 || !EMAIL.matcher(email).matches()) {
            throw badRequest("INVALID_EMAIL", "Enter a valid email address.");
        }
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static void validatePassword(String password) {
        int bytes = password == null ? 0 : password.getBytes(StandardCharsets.UTF_8).length;
        if (bytes < 12 || bytes > 72) throw badRequest("INVALID_PASSWORD", "Password must contain 12 to 72 UTF-8 bytes.");
    }

    private static IdentityException unauthorized() {
        return new IdentityException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "The credentials or session are invalid.");
    }

    private static IdentityException badRequest(String code, String detail) {
        return new IdentityException(HttpStatus.BAD_REQUEST, code, detail);
    }

    private static IdentityException notFound() {
        return new IdentityException(HttpStatus.NOT_FOUND, "RESOURCE_NOT_FOUND", "The requested account or role was not found.");
    }

    private static IdentityException conflict(String code, String detail) {
        return new IdentityException(HttpStatus.CONFLICT, code, detail);
    }

    public record TokenPair(AccessToken accessToken, String refreshToken, IdentityUser user) {}
    public record UserPage(java.util.List<IdentityUser> content, int page, int size, long totalElements, int totalPages) {}
}
