package com.unisphere.security;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.core.convert.converter.Converter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import com.unisphere.common.api.RequestIdFilter;
import com.unisphere.identity.api.IdentityAuthorizationProvider;
import com.unisphere.identity.api.IdentityAuthorizationProvider.AuthorizationSnapshot;
import com.unisphere.system.application.SystemSettingsService;
import com.unisphere.system.infrastructure.SystemSettingsRepository.RuntimeSettings;
import tools.jackson.databind.ObjectMapper;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfiguration {
    @Bean
    SecurityFilterChain apiSecurityFilterChain(HttpSecurity http,
            @Qualifier("corsConfigurationSource") CorsConfigurationSource cors,
            JwtDecoder jwtDecoder, ObjectMapper objectMapper, IdentityAuthorizationProvider authorizationProvider,
            SystemSettingsService systemSettingsService,
            @Value("${identity.cookies.secure:false}") boolean secureCookies) throws Exception {
        RequestIdFilter requestIdFilter = new RequestIdFilter();
        CookieCsrfTokenRepository csrfTokens = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfTokens.setCookieCustomizer(cookie -> cookie.httpOnly(false).sameSite("Strict")
                .secure(secureCookies).path("/"));
        http
            .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens)
                    .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
            .cors(corsConfigurer -> corsConfigurer.configurationSource(cors))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/v1", "/api/v1/auth/register", "/api/v1/auth/verify-email",
                        "/api/v1/auth/verification/resend", "/api/v1/auth/login",
                        "/api/v1/auth/password-reset/request", "/api/v1/auth/password-reset/confirm",
                        "/api/v1/auth/staff-invitation/complete", "/api/v1/auth/csrf",
                        "/api/v1/auth/refresh", "/api/v1/auth/logout", "/api/v1/system/settings",
                        "/actuator/health", "/actuator/health/**",
                        "/v3/api-docs", "/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**").permitAll()
                .requestMatchers("/actuator/metrics", "/actuator/metrics/**").hasRole("SUPER_ADMIN")
                .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/v1/catalogue/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/catalogue/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/v1/catalogue/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/v1/catalogue/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())
            .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> jwt.decoder(jwtDecoder)
                    .jwtAuthenticationConverter(jwtAuthenticationConverter(authorizationProvider)))
                .authenticationEntryPoint((request, response, exception) -> writeProblem(
                        objectMapper, request, response, HttpStatus.UNAUTHORIZED, "Unauthorized",
                        "AUTHENTICATION_REQUIRED", "Valid bearer authentication is required.")))
            .exceptionHandling(errors -> errors.accessDeniedHandler((request, response, exception) ->
                    writeProblem(objectMapper, request, response, HttpStatus.FORBIDDEN, "Forbidden",
                            "ACCESS_DENIED", "You do not have permission to perform this action.")))
            .addFilterBefore(requestIdFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(new MaintenanceModeFilter(systemSettingsService, objectMapper),
                    BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${security.jwt.secret}") String secret,
            @Value("${security.jwt.issuer:unisphere}") String issuer,
            @Value("${security.jwt.audience:unisphere-api}") String audience) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET must contain at least 32 UTF-8 bytes.");
        }
        SecretKeySpec key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        OAuth2TokenValidator<Jwt> audienceValidator = token -> token.getAudience().contains(audience)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Invalid token audience", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), audienceValidator));
        return decoder;
    }

    private static Converter<Jwt, JwtAuthenticationToken> jwtAuthenticationConverter(
            IdentityAuthorizationProvider authorizationProvider) {
        return jwt -> {
            UUID userId;
            try {
                userId = UUID.fromString(jwt.getSubject());
            } catch (RuntimeException exception) {
                throw new BadCredentialsException("Invalid account identity in access token.", exception);
            }
            AuthorizationSnapshot authorization = authorizationProvider.findActiveAuthorization(userId)
                    .orElseThrow(() -> new BadCredentialsException("Account is not active."));
            List<GrantedAuthority> authorities = new ArrayList<>();
            for (String role : authorization.roles()) authorities.add(new SimpleGrantedAuthority("ROLE_" + role));
            for (String permission : authorization.permissions()) authorities.add(new SimpleGrantedAuthority(permission));
            return new JwtAuthenticationToken(jwt, authorities, userId.toString());
        };
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${security.cors.allowed-origins}") String allowedOrigins) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.stream(allowedOrigins.split(","))
                .map(String::trim).filter(origin -> !origin.isEmpty()).toList());
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setExposedHeaders(Arrays.asList("X-Request-ID", "WWW-Authenticate"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type", "Accept", "X-Request-ID", "X-XSRF-TOKEN"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    private static void writeProblem(ObjectMapper mapper, jakarta.servlet.http.HttpServletRequest request,
            jakarta.servlet.http.HttpServletResponse response, HttpStatus status, String title,
            String code, String detail) throws java.io.IOException {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setInstance(java.net.URI.create(request.getRequestURI()));
        problem.setProperty("code", code);
        problem.setProperty("timestamp", java.time.Instant.now().toString());
        Object requestId = request.getAttribute(RequestIdFilter.HEADER);
        problem.setProperty("requestId", requestId == null ? "unavailable" : requestId.toString());
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        mapper.writeValue(response.getOutputStream(), problem);
    }

    private static final class MaintenanceModeFilter extends OncePerRequestFilter {
        private final SystemSettingsService systemSettingsService;
        private final ObjectMapper objectMapper;

        private MaintenanceModeFilter(SystemSettingsService systemSettingsService, ObjectMapper objectMapper) {
            this.systemSettingsService = systemSettingsService;
            this.objectMapper = objectMapper;
        }

        @Override
        protected void doFilterInternal(jakarta.servlet.http.HttpServletRequest request,
                jakarta.servlet.http.HttpServletResponse response,
                jakarta.servlet.FilterChain filterChain) throws java.io.IOException, jakarta.servlet.ServletException {
            RuntimeSettings settings = systemSettingsService.getRuntimeSettings();
            if (!settings.maintenanceMode() || isAlwaysAvailable(request) || isSuperAdmin()) {
                filterChain.doFilter(request, response);
                return;
            }
            writeProblem(objectMapper, request, response, HttpStatus.SERVICE_UNAVAILABLE,
                    "Service unavailable", "MAINTENANCE_MODE", settings.maintenanceMessage());
        }

        private static boolean isAlwaysAvailable(jakarta.servlet.http.HttpServletRequest request) {
            String path = request.getRequestURI().substring(request.getContextPath().length());
            return "OPTIONS".equalsIgnoreCase(request.getMethod())
                    || path.equals("/api/v1")
                    || path.equals("/api/v1/system/settings")
                    || path.startsWith("/api/v1/auth/")
                    || ("GET".equalsIgnoreCase(request.getMethod()) && path.startsWith("/api/v1/catalogue/"))
                    || path.equals("/actuator/health")
                    || path.startsWith("/actuator/health/");
        }

        private static boolean isSuperAdmin() {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            return authentication != null && authentication.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .anyMatch("ROLE_SUPER_ADMIN"::equals);
        }
    }
}
