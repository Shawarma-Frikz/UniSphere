package com.unisphere.identity.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import com.unisphere.identity.application.RateLimitExceededException;

/** Runs against the Redis service started by the local Compose stack. */
@EnabledIfSystemProperty(named = "unisphere.redis.integration", matches = "true")
class RedisIdentityRateLimiterRedisIntegrationTest {
    private LettuceConnectionFactory connectionFactory;
    private StringRedisTemplate redis;
    private RedisIdentityRateLimiter limiter;

    @BeforeEach
    void connectToRedis() {
        String host = System.getenv().getOrDefault("REDIS_HOST", "localhost");
        int port = Integer.parseInt(System.getenv().getOrDefault("REDIS_PORT", "6379"));
        connectionFactory = new LettuceConnectionFactory(host, port);
        connectionFactory.afterPropertiesSet();
        connectionFactory.start();
        redis = new StringRedisTemplate(connectionFactory);
        redis.afterPropertiesSet();
        assertEquals("PONG", redis.execute((RedisCallback<String>) connection -> connection.ping()),
                "Start the Redis service in infrastructure/docker-compose.yml before this integration test.");
        limiter = new RedisIdentityRateLimiter(redis, new SimpleMeterRegistry());
    }

    @AfterEach
    void closeRedisConnection() {
        if (connectionFactory != null) connectionFactory.destroy();
    }

    @Test
    void keepsTheSlidingWindowAcrossTheFormerFixedWindowBoundary() throws InterruptedException {
        String action = "integration-sliding-" + UUID.randomUUID();
        String account = "account-" + UUID.randomUUID();
        String clientIp = "ip-" + UUID.randomUUID();

        limiter.check(action, account, clientIp, 2, 20, 5);
        Thread.sleep(3_200);
        limiter.check(action, account, clientIp, 2, 20, 5);
        Thread.sleep(2_100);
        limiter.check(action, account, clientIp, 2, 20, 5);

        RateLimitExceededException rejected = assertThrows(RateLimitExceededException.class,
                () -> limiter.check(action, account, clientIp, 2, 20, 5));
        assertTrue(rejected.retryAfterSeconds() > 0 && rejected.retryAfterSeconds() <= 5);
    }

    @Test
    void appliesLimitsAtomicallyForConcurrentRequests() throws Exception {
        String action = "integration-concurrent-" + UUID.randomUUID();
        String account = "account-" + UUID.randomUUID();
        String clientIp = "ip-" + UUID.randomUUID();
        int requestCount = 32;
        int limit = 5;
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(16);
        try {
            List<Future<Boolean>> attempts = new ArrayList<>();
            for (int index = 0; index < requestCount; index++) {
                attempts.add(executor.submit(() -> {
                    start.await();
                    try {
                        limiter.check(action, account, clientIp, limit, requestCount * 2, 60);
                        return true;
                    } catch (RateLimitExceededException expected) {
                        assertTrue(expected.retryAfterSeconds() > 0);
                        return false;
                    }
                }));
            }

            start.countDown();
            int allowed = 0;
            for (Future<Boolean> attempt : attempts) {
                if (attempt.get()) allowed++;
            }
            assertEquals(limit, allowed);
        } finally {
            executor.shutdownNow();
        }
    }
}
