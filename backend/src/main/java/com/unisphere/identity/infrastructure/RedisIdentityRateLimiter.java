package com.unisphere.identity.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;
import com.unisphere.identity.application.IdentityException;
import com.unisphere.identity.application.IdentityRateLimiter;
import com.unisphere.identity.application.RateLimitExceededException;

@Component
public class RedisIdentityRateLimiter implements IdentityRateLimiter {
    private static final Logger log = LoggerFactory.getLogger(RedisIdentityRateLimiter.class);
    private static final DefaultRedisScript<Long> SLIDING_WINDOW = new DefaultRedisScript<>("""
            local time = redis.call('TIME')
            local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
            local window = tonumber(ARGV[1])
            local member = ARGV[2]
            local retryAfter = 0
            for i = 1, #KEYS do
              local limit = tonumber(ARGV[2 + i])
              redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', now - window)
              local count = redis.call('ZCARD', KEYS[i])
              if count >= limit then
                local oldest = redis.call('ZRANGE', KEYS[i], 0, 0, 'WITHSCORES')
                local retry = math.ceil((tonumber(oldest[2]) + window - now) / 1000)
                if retry > retryAfter then retryAfter = retry end
              end
            end
            if retryAfter > 0 then return retryAfter end
            for i = 1, #KEYS do
              redis.call('ZADD', KEYS[i], now, member)
              redis.call('PEXPIRE', KEYS[i], window)
            end
            return 0
            """, Long.class);
    private final StringRedisTemplate redis;
    private final MeterRegistry meterRegistry;

    public RedisIdentityRateLimiter(StringRedisTemplate redis, MeterRegistry meterRegistry) {
        this.redis = redis;
        this.meterRegistry = meterRegistry;
    }

    @Override
    public void check(String action, String key, int limit, long windowSeconds) {
        checkWindows(List.of(action), List.of(key), List.of(limit), windowSeconds);
    }

    @Override
    public void check(String action, String account, String clientIp, int accountLimit, int ipLimit, long windowSeconds) {
        checkWindows(List.of(action + ":account", action + ":ip"),
                List.of(account, clientIp == null ? "unknown" : clientIp),
                List.of(accountLimit, ipLimit), windowSeconds);
    }

    private void checkWindows(List<String> scopes, List<String> values, List<Integer> limits, long windowSeconds) {
        if (scopes.size() != values.size() || scopes.size() != limits.size()
                || limits.stream().anyMatch(limit -> limit == null || limit < 1) || windowSeconds < 1) {
            throw new IllegalArgumentException("Rate-limit scopes, limits, and window must be valid.");
        }
        List<String> keys = new java.util.ArrayList<>(scopes.size());
        for (int index = 0; index < scopes.size(); index++) {
            keys.add("unisphere:rate-limit:sliding-window:v1:" + digest(scopes.get(index) + ":" + values.get(index)));
        }
        try {
            long windowMillis = Math.multiplyExact(windowSeconds, 1000L);
            Object[] arguments = new Object[2 + limits.size()];
            arguments[0] = Long.toString(windowMillis);
            arguments[1] = UUID.randomUUID().toString();
            for (int index = 0; index < limits.size(); index++) {
                arguments[2 + index] = limits.get(index).toString();
            }
            Long retry = redis.execute(SLIDING_WINDOW, keys, arguments);
            if (retry == null) throw unavailable();
            String result = retry > 0 ? "rejected" : "allowed";
            for (String scope : scopes) {
                meterRegistry.counter("unisphere.rate_limit.checks", "action", scope, "result", result).increment();
            }
            if (retry > 0) throw new RateLimitExceededException(retry);
        } catch (RateLimitExceededException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            meterRegistry.counter("unisphere.rate_limit.dependency_errors").increment();
            log.warn("Redis rate limiter is unavailable; rejecting protected request (action={}).", scopes.getFirst());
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
                "RATE_LIMITER_UNAVAILABLE", "This request cannot be completed while rate limiting is unavailable.");
    }
}
