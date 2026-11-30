package com.unisphere.identity.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import com.unisphere.identity.application.IdentityException;
import com.unisphere.identity.application.IdentityRateLimiter;
import com.unisphere.identity.application.RateLimitExceededException;

@Component
public class RedisIdentityRateLimiter implements IdentityRateLimiter {
    private static final DefaultRedisScript<Long> INCREMENT = new DefaultRedisScript<>("""
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
            if count > tonumber(ARGV[1]) then return redis.call('TTL', KEYS[1]) end
            return 0
            """, Long.class);
    private final StringRedisTemplate redis;

    public RedisIdentityRateLimiter(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public void check(String action, String account, String clientIp, int accountLimit, int ipLimit, long windowSeconds) {
        checkOne(action + ":account", account, accountLimit, windowSeconds);
        checkOne(action + ":ip", clientIp == null ? "unknown" : clientIp, ipLimit, windowSeconds);
    }

    private void checkOne(String scope, String value, int limit, long windowSeconds) {
        try {
            Long retry = redis.execute(INCREMENT, List.of("identity:limit:" + digest(scope + ":" + value)),
                    Integer.toString(limit), Long.toString(windowSeconds));
            if (retry == null) throw unavailable();
            if (retry > 0) throw new RateLimitExceededException(retry);
        } catch (RateLimitExceededException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw unavailable();
        }
    }

    private static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    private static IdentityException unavailable() {
        return new IdentityException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                "RATE_LIMITER_UNAVAILABLE", "Authentication security checks are temporarily unavailable.");
    }
}
