package com.unisphere.identity.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import com.unisphere.identity.domain.IdentityUser;
import com.unisphere.identity.domain.OtpPurpose;
import tools.jackson.databind.ObjectMapper;

@Service
public class JwtTokenService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private final byte[] secret;
    private final String issuer;
    private final String audience;
    private final long accessTokenSeconds;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public JwtTokenService(@Value("${security.jwt.secret}") String secret,
            @Value("${security.jwt.issuer:unisphere}") String issuer,
            @Value("${security.jwt.audience:unisphere-api}") String audience,
            @Value("${security.jwt.access-token-minutes:10}") long accessTokenMinutes,
            ObjectMapper objectMapper, Clock clock) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        if (this.secret.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 UTF-8 bytes.");
        this.issuer = issuer;
        this.audience = audience;
        this.accessTokenSeconds = Math.multiplyExact(accessTokenMinutes, 60);
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    public AccessToken issue(IdentityUser user) {
        Instant now = clock.instant();
        Instant expiry = now.plusSeconds(accessTokenSeconds);
        try {
            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("iss", issuer);
            claims.put("sub", user.id().toString());
            claims.put("aud", List.of(audience));
            claims.put("iat", now.getEpochSecond());
            claims.put("exp", expiry.getEpochSecond());
            claims.put("jti", UUID.randomUUID().toString());
            claims.put("roles", user.roles().stream().sorted().toList());
            claims.put("permissions", user.permissions().stream().sorted().toList());
            String unsigned = encode(objectMapper.writeValueAsBytes(header)) + "." + encode(objectMapper.writeValueAsBytes(claims));
            return new AccessToken(unsigned + "." + URL_ENCODER.encodeToString(hmac(unsigned)), accessTokenSeconds);
        } catch (Exception exception) {
            throw new IllegalStateException("Could not issue access token", exception);
        }
    }

    public String newOpaqueRefreshToken() {
        byte[] random = new byte[64];
        RANDOM.nextBytes(random);
        return URL_ENCODER.encodeToString(random);
    }

    public String hashRefreshToken(String rawToken) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not hash refresh token", exception);
        }
    }

    public String hashOtp(UUID userId, OtpPurpose purpose, String code) {
        return HexFormat.of().formatHex(hmac("otp:v1:" + purpose.name() + ":" + userId + ":" + code));
    }

    public boolean matchesOtp(UUID userId, OtpPurpose purpose, String code, String expectedHash) {
        byte[] candidate = hashOtp(userId, purpose, code).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(candidate, expectedHash.getBytes(StandardCharsets.US_ASCII));
    }

    private byte[] hmac(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
        } catch (Exception exception) {
            throw new IllegalStateException("Could not calculate token digest", exception);
        }
    }

    private static String encode(byte[] value) { return URL_ENCODER.encodeToString(value); }
}
