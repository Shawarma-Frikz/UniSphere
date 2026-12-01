package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.doThrow;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import com.unisphere.identity.application.IdentityException;
import com.unisphere.identity.infrastructure.RedisIdentityRateLimiter;

class RedisIdentityRateLimiterTest {
    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void failsClosedWithSafeServiceUnavailableWhenRedisIsDown() {
        StringRedisTemplate redis = org.mockito.Mockito.mock(StringRedisTemplate.class);
        SimpleMeterRegistry meters = new SimpleMeterRegistry();
        RedisIdentityRateLimiter limiter = new RedisIdentityRateLimiter(redis, meters);
        doThrow(new RedisConnectionFailureException("private connection details"))
                .when(redis).execute(any(org.springframework.data.redis.core.script.RedisScript.class),
                        anyList(), any(), any());

        IdentityException exception = assertThrows(IdentityException.class,
                () -> limiter.check("login", "hashed-key", 8, 900));

        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, exception.status());
        assertEquals("RATE_LIMITER_UNAVAILABLE", exception.code());
        assertEquals(1.0, meters.get("unisphere.rate_limit.dependency_errors").counter().count());
    }
}
