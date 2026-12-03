package com.unisphere;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.mockito.Mockito.when;

import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.security.test.context.support.WithMockUser;
import com.unisphere.common.api.ApiExceptionHandler;
import com.unisphere.common.api.FoundationController;
import com.unisphere.security.SecurityConfiguration;
import com.unisphere.identity.api.IdentityAuthorizationProvider;
import com.unisphere.system.application.SystemSettingsService;
import com.unisphere.system.infrastructure.SystemSettingsRepository.RuntimeSettings;

@WebMvcTest({FoundationController.class, SecurityTestController.class})
@Import({SecurityConfiguration.class, ApiExceptionHandler.class})
class FoundationControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private IdentityAuthorizationProvider identityAuthorizationProvider;

    @MockitoBean
    private SystemSettingsService systemSettingsService;

    @BeforeEach
    void disableMaintenanceForFoundationTests() {
        when(systemSettingsService.getRuntimeSettings()).thenReturn(
                new RuntimeSettings(true, false, "Planned maintenance.", Instant.now()));
    }

    @Test
    void rootReportsFoundationReady() throws Exception {
        mockMvc.perform(get("/api/v1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.application").value("UniSphere"))
                .andExpect(jsonPath("$.status").value("ready"))
                .andExpect(header().exists("X-Request-ID"));
    }

    @Test
    void protectedEndpointReturnsProblemDetailsForAnonymousRequest() throws Exception {
        mockMvc.perform(get("/api/v1/test/protected").header("X-Request-ID", "test-request-1"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.requestId").value("test-request-1"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void authenticatedWrongRoleReturnsProblemDetails() throws Exception {
        mockMvc.perform(get("/api/v1/admin/test"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void validationFailureUsesProblemDetailsAndFieldErrors() throws Exception {
        mockMvc.perform(post("/api/v1/test/validated").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
    }

    @Test
    @WithMockUser
    void unexpectedFailureReturnsSafeProblemDetails() throws Exception {
        mockMvc.perform(get("/api/v1/test/failure"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("database password"))));
    }

    @Test
    @WithMockUser
    void unknownApiPathReturnsProblemDetails() throws Exception {
        mockMvc.perform(get("/api/v1/does-not-exist"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"))
                .andExpect(jsonPath("$.requestId").exists());
    }

    @Test
    void corsPreflightAllowsConfiguredFrontendAndRequestIdHeader() throws Exception {
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options("/api/v1/test/protected")
                .header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "x-request-id"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    }
}
