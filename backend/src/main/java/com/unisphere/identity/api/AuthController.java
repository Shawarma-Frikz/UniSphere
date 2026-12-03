package com.unisphere.identity.api;

import java.time.Duration;
import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.unisphere.identity.application.IdentityService;
import com.unisphere.identity.application.IdentityService.TokenPair;
import com.unisphere.identity.api.IdentityDtos.CsrfResponse;
import com.unisphere.identity.api.IdentityDtos.CompleteStaffInvitationRequest;
import com.unisphere.identity.api.IdentityDtos.EmailRequest;
import com.unisphere.identity.api.IdentityDtos.LoginRequest;
import com.unisphere.identity.api.IdentityDtos.PasswordResetRequest;
import com.unisphere.identity.api.IdentityDtos.RegisterRequest;
import com.unisphere.identity.api.IdentityDtos.RegistrationAccepted;
import com.unisphere.identity.api.IdentityDtos.TokenResponse;
import com.unisphere.identity.api.IdentityDtos.VerifyEmailRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Identity", description = "Registration, verification and session lifecycle")
public class AuthController {
    public static final String REFRESH_COOKIE = "unisphere_refresh";
    private static final String GENERIC_ACCEPTED = "If the account can be processed, an email will be sent shortly.";
    private final IdentityService identityService;
    private final boolean secureCookies;
    private final long refreshDays;

    public AuthController(IdentityService identityService,
            @Value("${identity.cookies.secure:false}") boolean secureCookies,
            @Value("${security.jwt.refresh-token-days:30}") long refreshDays) {
        this.identityService = identityService;
        this.secureCookies = secureCookies;
        this.refreshDays = refreshDays;
    }

    @GetMapping("/csrf")
    @Operation(summary = "Obtain the CSRF token required for state-changing requests")
    public CsrfResponse csrf(CsrfToken csrfToken) {
        return new CsrfResponse(csrfToken.getHeaderName(), csrfToken.getParameterName(), csrfToken.getToken());
    }

    @PostMapping("/register")
    @Operation(summary = "Create a student account and send an email verification code")
    public ResponseEntity<RegistrationAccepted> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest httpRequest) {
        identityService.register(request.email(), request.password(), request.displayName(), httpRequest.getRemoteAddr());
        return ResponseEntity.accepted().body(new RegistrationAccepted(GENERIC_ACCEPTED));
    }

    @PostMapping("/verify-email")
    @Operation(summary = "Verify an email address with its single-use code")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest request, HttpServletRequest httpRequest) {
        identityService.verifyEmail(request.email(), request.code(), httpRequest.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/verification/resend")
    @Operation(summary = "Resend an email verification code without revealing account existence")
    public ResponseEntity<RegistrationAccepted> resendVerification(@Valid @RequestBody EmailRequest request, HttpServletRequest httpRequest) {
        identityService.resendVerification(request.email(), httpRequest.getRemoteAddr());
        return ResponseEntity.accepted().body(new RegistrationAccepted(GENERIC_ACCEPTED));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate an active, verified account")
    public TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest, HttpServletResponse response) {
        TokenPair pair = identityService.login(request.email(), request.password(), httpRequest.getRemoteAddr(), httpRequest.getHeader("User-Agent"));
        setRefreshCookie(response, pair.refreshToken());
        return tokenResponse(pair);
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate the opaque refresh session and issue a new access token")
    public TokenResponse refresh(@CookieValue(value = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletRequest httpRequest, HttpServletResponse response) {
        TokenPair pair = identityService.rotateRefreshToken(refreshToken, httpRequest.getRemoteAddr(), httpRequest.getHeader("User-Agent"));
        setRefreshCookie(response, pair.refreshToken());
        return tokenResponse(pair);
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke the refresh-token family and clear the session cookie")
    public ResponseEntity<Void> logout(@CookieValue(value = REFRESH_COOKIE, required = false) String refreshToken,
            HttpServletResponse response) {
        identityService.logout(refreshToken);
        clearRefreshCookie(response);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/password-reset/request")
    @Operation(summary = "Request a password reset code without revealing account existence")
    public ResponseEntity<RegistrationAccepted> requestPasswordReset(@Valid @RequestBody EmailRequest request,
            HttpServletRequest httpRequest) {
        identityService.requestPasswordReset(request.email(), httpRequest.getRemoteAddr());
        return ResponseEntity.accepted().body(new RegistrationAccepted(GENERIC_ACCEPTED));
    }

    @PostMapping("/password-reset/confirm")
    @Operation(summary = "Set a new password with a valid single-use reset code")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody PasswordResetRequest request,
            HttpServletRequest httpRequest, HttpServletResponse response) {
        identityService.resetPassword(request.email(), request.code(), request.newPassword(), httpRequest.getRemoteAddr());
        clearRefreshCookie(response);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/staff-invitation/complete")
    @Operation(summary = "Accept a staff invitation and set the account password")
    public ResponseEntity<Void> completeStaffInvitation(
            @Valid @RequestBody CompleteStaffInvitationRequest request, HttpServletRequest httpRequest) {
        identityService.completeStaffInvitation(request.email(), request.code(),
                request.newPassword(), httpRequest.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }

    private TokenResponse tokenResponse(TokenPair pair) {
        return new TokenResponse(pair.accessToken().value(), "Bearer", pair.accessToken().expiresInSeconds(),
                IdentityController.toResponse(pair.user()));
    }

    private void setRefreshCookie(HttpServletResponse response, String token) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE, token).httpOnly(true).secure(secureCookies)
                .sameSite("Strict").path("/api/v1/auth").maxAge(Duration.ofDays(refreshDays)).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private void clearRefreshCookie(HttpServletResponse response) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE, "").httpOnly(true).secure(secureCookies)
                .sameSite("Strict").path("/api/v1/auth").maxAge(Duration.ZERO).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
