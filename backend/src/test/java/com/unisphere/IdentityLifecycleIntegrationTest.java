package com.unisphere;

import static com.jayway.jsonpath.JsonPath.read;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import jakarta.servlet.http.Cookie;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mail.MailSendException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import com.unisphere.identity.api.AuthController;
import com.unisphere.identity.application.IdentityEmailSender;
import com.unisphere.identity.application.IdentityRateLimiter;
import com.unisphere.identity.domain.IdentityUser;
import com.unisphere.identity.infrastructure.IdentityRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK, properties = {
        "security.jwt.secret=phase-two-integration-test-secret-at-least-32-bytes",
        "security.jwt.issuer=unisphere",
        "security.jwt.audience=unisphere-api",
        "spring.datasource.url=jdbc:h2:mem:unisphere_identity;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=none",
        "identity.cookies.secure=false",
        "identity.otp.resend-seconds=0"
})
@AutoConfigureMockMvc
class IdentityLifecycleIntegrationTest {
    private static final String PASSWORD = "Strong!Passphrase-2026";

    @Autowired MockMvc mockMvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired IdentityRepository repository;
    @Autowired tools.jackson.databind.ObjectMapper objectMapper;
    @MockitoBean IdentityEmailSender emailSender;
    @MockitoBean IdentityRateLimiter rateLimiter;

    private final AtomicReference<String> lastVerificationCode = new AtomicReference<>();
    private final AtomicReference<String> lastResetCode = new AtomicReference<>();
    private final AtomicReference<String> lastStaffInvitationCode = new AtomicReference<>();
    private Cookie lastCsrfCookie;

    @BeforeEach
    void cleanIdentityDataAndCaptureEmailCodes() {
        jdbc.update("""
                UPDATE system_runtime_settings
                SET student_registration_enabled = TRUE, maintenance_mode = FALSE,
                    maintenance_message = 'UniSphere is temporarily undergoing maintenance.',
                    updated_by = NULL
                WHERE id = 1
                """);
        jdbc.update("DELETE FROM identity_security_events");
        jdbc.update("DELETE FROM identity_refresh_sessions");
        jdbc.update("DELETE FROM identity_staff_invitation_challenges");
        jdbc.update("DELETE FROM identity_otp_challenges");
        jdbc.update("DELETE FROM identity_user_roles");
        jdbc.update("DELETE FROM identity_users");
        lastVerificationCode.set(null);
        lastResetCode.set(null);
        lastStaffInvitationCode.set(null);
        doAnswer(invocation -> { lastVerificationCode.set(invocation.getArgument(1)); return null; })
                .when(emailSender).sendVerificationCode(anyString(), anyString());
        doAnswer(invocation -> { lastResetCode.set(invocation.getArgument(1)); return null; })
                .when(emailSender).sendPasswordResetCode(anyString(), anyString());
        doAnswer(invocation -> { lastStaffInvitationCode.set(invocation.getArgument(3)); return null; })
                .when(emailSender).sendStaffInvitation(anyString(), anyString(), anyString(), anyString(),
                        anyString(), anyInt());
    }

    @Test
    void gmailRegistrationVerificationAndDuplicateRequestAreRealAndNonEnumerating() throws Exception {
        MvcResult result = mockMvc.perform(postWithCsrf("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"Idris.Test+one@gmail.com","password":"%s","displayName":"Idris Test","roles":["SUPER_ADMIN"]}
                                """.formatted(PASSWORD)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.message").value("If the account can be processed, an email will be sent shortly."))
                .andReturn();

        String code = lastVerificationCode.get();
        assertNotNull(code);
        assertTrue(code.matches("[0-9]{6}"));
        assertTrue(result.getResponse().getContentAsString().contains("If the account can be processed"));
        String storedHash = jdbc.queryForObject("SELECT code_hash FROM identity_otp_challenges", String.class);
        assertEquals(64, storedHash.length());
        assertNotEquals(code, storedHash);

        mockMvc.perform(postWithCsrf("/api/v1/auth/verify-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"idris.test+one@gmail.com\",\"code\":\"%s\"}".formatted(code)))
                .andExpect(status().isNoContent());

        IdentityUser user = repository.findByEmail("idris.test+one@gmail.com").orElseThrow();
        assertEquals("ACTIVE", user.status().name());
        assertEquals(Set.of("STUDENT"), user.roles());

        mockMvc.perform(postWithCsrf("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"idris.test+one@gmail.com\",\"password\":\"%s\",\"displayName\":\"Another Name\"}".formatted(PASSWORD)))
                .andExpect(status().isAccepted())
                .andExpect(content().string(result.getResponse().getContentAsString()));
    }

    @Test
    void wrongExpiredAndReusedCodesCannotVerifyEmail() throws Exception {
        register("verify@gmail.com", PASSWORD, "Verify User");
        String realCode = lastVerificationCode.get();
        String badBody = "{\"email\":\"verify@gmail.com\",\"code\":\"000000\"}";
        for (int attempt = 0; attempt < 5; attempt++) {
            mockMvc.perform(postWithCsrf("/api/v1/auth/verify-email").contentType(MediaType.APPLICATION_JSON).content(badBody))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_OR_EXPIRED_CODE"));
        }
        mockMvc.perform(postWithCsrf("/api/v1/auth/verify-email").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"verify@gmail.com\",\"code\":\"%s\"}".formatted(realCode)))
                .andExpect(status().isBadRequest());
        assertEquals("PENDING_VERIFICATION", repository.findByEmail("verify@gmail.com").orElseThrow().status().name());
    }

    @Test
    void loginProfileAuthorizationAndHttpOnlyRefreshCookieWorkEndToEnd() throws Exception {
        IdentityUser user = registerAndVerify("ordinary@gmail.com", PASSWORD, "Ordinary User");
        MvcResult login = login("ordinary@gmail.com", PASSWORD);
        String accessToken = read(login.getResponse().getContentAsString(), "$.accessToken");
        Cookie refreshCookie = login.getResponse().getCookie(AuthController.REFRESH_COOKIE);
        assertNotNull(refreshCookie);
        assertTrue(refreshCookie.isHttpOnly());
        assertTrue(login.getResponse().getHeader("Set-Cookie").contains("SameSite=Strict"));
        assertTrue(!login.getResponse().getContentAsString().contains(refreshCookie.getValue()));

        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(user.id().toString()))
                .andExpect(jsonPath("$.email").value("ordinary@gmail.com"))
                .andExpect(jsonPath("$.roles[0]").value("STUDENT"));

        String csrf = csrfToken();
        mockMvc.perform(put("/api/v1/users/me").cookie(csrfCookie()).header("X-XSRF-TOKEN", csrf)
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"displayName\":\"Changed Name\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Changed Name"));

        mockMvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void stateChangingAuthenticationEndpointsRequireCsrfProtection() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"nobody@gmail.com\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void refreshRotationRejectsReplayAndRevokesTheWholeFamily() throws Exception {
        registerAndVerify("rotate@gmail.com", PASSWORD, "Rotate User");
        Cookie first = login("rotate@gmail.com", PASSWORD).getResponse().getCookie(AuthController.REFRESH_COOKIE);
        assertNotNull(first);

        String csrf = csrfToken();
        MvcResult rotated = mockMvc.perform(post("/api/v1/auth/refresh").cookie(first, csrfCookie())
                        .header("X-XSRF-TOKEN", csrf))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").exists())
                .andReturn();
        Cookie second = rotated.getResponse().getCookie(AuthController.REFRESH_COOKIE);
        assertNotNull(second);
        assertTrue(!first.getValue().equals(second.getValue()));

        String csrfReplay = csrfToken();
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(first, csrfCookie()).header("X-XSRF-TOKEN", csrfReplay))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        String csrfAfterReplay = csrfToken();
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(second, csrfCookie()).header("X-XSRF-TOKEN", csrfAfterReplay))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutAndPasswordResetRevokeRefreshSessionsAndChangePassword() throws Exception {
        registerAndVerify("reset@gmail.com", PASSWORD, "Reset User");
        Cookie session = login("reset@gmail.com", PASSWORD).getResponse().getCookie(AuthController.REFRESH_COOKIE);
        String resetCode = requestReset("reset@gmail.com");

        mockMvc.perform(postWithCsrf("/api/v1/auth/password-reset/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"reset@gmail.com\",\"code\":\"%s\",\"newPassword\":\"New!StrongPassphrase-2026\"}".formatted(resetCode)))
                .andExpect(status().isNoContent());

        assertEquals(401, login("reset@gmail.com", PASSWORD).getResponse().getStatus());
        MvcResult newLogin = login("reset@gmail.com", "New!StrongPassphrase-2026");
        assertEquals(200, newLogin.getResponse().getStatus());
        Cookie newSession = newLogin.getResponse().getCookie(AuthController.REFRESH_COOKIE);
        assertNotNull(session);
        assertNotNull(newSession);
        String csrf = csrfToken();
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(session, csrfCookie()).header("X-XSRF-TOKEN", csrf))
                .andExpect(status().isUnauthorized());

        String logoutCsrf = csrfToken();
        mockMvc.perform(post("/api/v1/auth/logout").cookie(newSession, csrfCookie()).header("X-XSRF-TOKEN", logoutCsrf))
                .andExpect(status().isNoContent());
        String afterLogoutCsrf = csrfToken();
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(newSession, csrfCookie()).header("X-XSRF-TOKEN", afterLogoutCsrf))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void superAdminCanAssignRolesButCannotRemoveLastRecoveryAdmin() throws Exception {
        IdentityUser admin = registerAndVerify("admin@gmail.com", PASSWORD, "Admin User");
        IdentityUser target = registerAndVerify("target@gmail.com", PASSWORD, "Target User");
        repository.replaceUserRoles(admin.id(), Set.of("SUPER_ADMIN"));
        String adminToken = read(login("admin@gmail.com", PASSWORD).getResponse().getContentAsString(), "$.accessToken");
        String targetToken = read(login("target@gmail.com", PASSWORD).getResponse().getContentAsString(), "$.accessToken");
        String csrf = csrfToken();

        mockMvc.perform(put("/api/v1/admin/users/{id}/roles", target.id()).cookie(csrfCookie())
                        .header("X-XSRF-TOKEN", csrf).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\":[\"ADMIN\"]}"))
                .andExpect(status().isOk());
        assertEquals(Set.of("ADMIN"), repository.findById(target.id()).orElseThrow().roles());
        mockMvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/users?page=0&size=1").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content").isArray());
        mockMvc.perform(get("/api/v1/admin/users?page=0&size=101").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAGE"));

        String csrfLastAdmin = csrfToken();
        mockMvc.perform(put("/api/v1/admin/users/{id}/roles", admin.id()).cookie(csrfCookie())
                        .header("X-XSRF-TOKEN", csrfLastAdmin).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"roles\":[\"ADMIN\"]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LAST_SUPER_ADMIN"));

        String csrfPermissions = csrfToken();
        mockMvc.perform(put("/api/v1/admin/roles/ADMIN/permissions").cookie(csrfCookie())
                        .header("X-XSRF-TOKEN", csrfPermissions).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"permissions\":[]}"))
                .andExpect(status().isOk());
        assertTrue(!repository.permissionCodes(target.id()).contains("USER_READ"));
        mockMvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isForbidden());
        String csrfRestorePermission = csrfToken();
        mockMvc.perform(put("/api/v1/admin/roles/ADMIN/permissions").cookie(csrfCookie())
                        .header("X-XSRF-TOKEN", csrfRestorePermission).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"permissions\":[\"USER_READ\"]}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isOk());
        String csrfStatus = csrfToken();
        mockMvc.perform(put("/api/v1/admin/users/{id}/status", target.id()).cookie(csrfCookie())
                        .header("X-XSRF-TOKEN", csrfStatus).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"DISABLED\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/users").header("Authorization", "Bearer " + targetToken))
                .andExpect(status().isUnauthorized());
        assertEquals(401, login("target@gmail.com", PASSWORD).getResponse().getStatus());
    }

    @Test
    void passwordResetRequestsDoNotRevealWhetherAnEmailExists() throws Exception {
        registerAndVerify("known@gmail.com", PASSWORD, "Known User");
        String known = "{\"email\":\"known@gmail.com\"}";
        String unknown = "{\"email\":\"missing@gmail.com\"}";
        String knownResponse = mockMvc.perform(postWithCsrf("/api/v1/auth/password-reset/request")
                        .contentType(MediaType.APPLICATION_JSON).content(known))
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        String unknownResponse = mockMvc.perform(postWithCsrf("/api/v1/auth/password-reset/request")
                        .contentType(MediaType.APPLICATION_JSON).content(unknown))
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
        assertEquals(knownResponse, unknownResponse);
    }

    @Test
    void superAdminInvitationsActivateOnceAndStoreOnlyHashedCodes() throws Exception {
        IdentityUser admin = registerAndVerify("root@gmail.com", PASSWORD, "Root Admin");
        repository.replaceUserRoles(admin.id(), Set.of("SUPER_ADMIN"));
        String adminToken = accessToken("root@gmail.com", PASSWORD);

        MvcResult invitation = mockMvc.perform(postWithCsrf("/api/v1/admin/users/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"professor@gmail.com","displayName":"Professor User","role":"PROFESSOR"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.role").value("PROFESSOR"))
                .andReturn();

        String invitationCode = lastStaffInvitationCode.get();
        assertNotNull(invitationCode);
        assertTrue(invitationCode.matches("[0-9]{6}"));
        String storedHash = jdbc.queryForObject(
                "SELECT code_hash FROM identity_staff_invitation_challenges", String.class);
        assertEquals(64, storedHash.length());
        assertNotEquals(invitationCode, storedHash);

        String completeRequest = """
                {"email":"professor@gmail.com","code":"%s","newPassword":"%s"}
                """.formatted(invitationCode, PASSWORD);
        mockMvc.perform(postWithCsrf("/api/v1/auth/staff-invitation/complete")
                        .contentType(MediaType.APPLICATION_JSON).content(completeRequest))
                .andExpect(status().isNoContent());
        assertEquals("ACTIVE", repository.findByEmail("professor@gmail.com").orElseThrow().status().name());
        assertNotNull(repository.findByEmail("professor@gmail.com").orElseThrow().emailVerifiedAt());

        mockMvc.perform(postWithCsrf("/api/v1/auth/staff-invitation/complete")
                        .contentType(MediaType.APPLICATION_JSON).content(completeRequest))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_OR_EXPIRED_INVITATION"));
        assertEquals(200, login("professor@gmail.com", PASSWORD).getResponse().getStatus());
        assertTrue(invitation.getResponse().getHeader("Location").contains("/api/v1/admin/users/"));
    }

    @Test
    void settingsPersistAndMaintenanceAndRegistrationPoliciesAreEnforced() throws Exception {
        IdentityUser admin = registerAndVerify("root@gmail.com", PASSWORD, "Root Admin");
        repository.replaceUserRoles(admin.id(), Set.of("SUPER_ADMIN"));
        String adminToken = accessToken("root@gmail.com", PASSWORD);
        registerAndVerify("student@gmail.com", PASSWORD, "Student User");
        String studentToken = accessToken("student@gmail.com", PASSWORD);

        mockMvc.perform(get("/api/v1/admin/system-settings")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.studentRegistrationEnabled").value(true))
                .andExpect(jsonPath("$.maintenanceMode").value(false));

        mockMvc.perform(putWithCsrf("/api/v1/admin/system-settings")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"studentRegistrationEnabled":false,"maintenanceMode":false,
                                 "maintenanceMessage":"Planned maintenance."}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.studentRegistrationEnabled").value(false));
        mockMvc.perform(postWithCsrf("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"closed@gmail.com","password":"%s","displayName":"Closed Registration"}
                                """.formatted(PASSWORD)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("REGISTRATION_DISABLED"));

        mockMvc.perform(putWithCsrf("/api/v1/admin/system-settings")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"studentRegistrationEnabled":true,"maintenanceMode":true,
                                 "maintenanceMessage":"Planned maintenance."}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maintenanceMode").value(true));
        mockMvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("MAINTENANCE_MODE"));
        mockMvc.perform(get("/api/v1/admin/system-settings")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maintenanceMode").value(true));
        mockMvc.perform(get("/api/v1/system/settings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maintenanceMessage").value("Planned maintenance."));
    }

    @Test
    void failedInvitationEmailRollsBackThePendingAccount() throws Exception {
        IdentityUser admin = registerAndVerify("root@gmail.com", PASSWORD, "Root Admin");
        repository.replaceUserRoles(admin.id(), Set.of("SUPER_ADMIN"));
        String adminToken = accessToken("root@gmail.com", PASSWORD);
        doThrow(new MailSendException("SMTP unavailable")).when(emailSender)
                .sendStaffInvitation(anyString(), anyString(), anyString(), anyString(), anyString(), anyInt());

        mockMvc.perform(postWithCsrf("/api/v1/admin/users/invitations")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"failed@gmail.com","displayName":"Failed Invitation","role":"ADMIN"}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("INVITATION_EMAIL_UNAVAILABLE"));
        assertTrue(repository.findByEmail("failed@gmail.com").isEmpty());
    }

    private IdentityUser registerAndVerify(String email, String password, String name) throws Exception {
        register(email, password, name);
        String code = lastVerificationCode.get();
        mockMvc.perform(postWithCsrf("/api/v1/auth/verify-email").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"code\":\"%s\"}".formatted(email, code)))
                .andExpect(status().isNoContent());
        return repository.findByEmail(email).orElseThrow();
    }

    private void register(String email, String password, String name) throws Exception {
        mockMvc.perform(postWithCsrf("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\",\"displayName\":\"%s\"}".formatted(email, password, name)))
                .andExpect(status().isAccepted());
    }

    private MvcResult login(String email, String password) throws Exception {
        return mockMvc.perform(postWithCsrf("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password)))
                .andReturn();
    }

    private String accessToken(String email, String password) throws Exception {
        MvcResult result = login(email, password);
        assertEquals(200, result.getResponse().getStatus());
        return read(result.getResponse().getContentAsString(), "$.accessToken");
    }

    private String requestReset(String email) throws Exception {
        mockMvc.perform(postWithCsrf("/api/v1/auth/password-reset/request").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"%s\"}".formatted(email)))
                .andExpect(status().isAccepted());
        assertNotNull(lastResetCode.get());
        return lastResetCode.get();
    }

    private MockHttpServletRequestBuilder postWithCsrf(String path) throws Exception {
        String token = csrfToken();
        return post(path).cookie(csrfCookie()).header("X-XSRF-TOKEN", token);
    }

    private MockHttpServletRequestBuilder putWithCsrf(String path) throws Exception {
        String token = csrfToken();
        return put(path).cookie(csrfCookie()).header("X-XSRF-TOKEN", token);
    }

    private Cookie csrfCookie() {
        return lastCsrfCookie;
    }

    private String csrfToken() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn();
        String body = result.getResponse().getContentAsString();
        lastCsrfCookie = result.getResponse().getCookie("XSRF-TOKEN");
        assertNotNull(lastCsrfCookie);
        return objectMapper.readTree(body).get("token").asString();
    }
}
