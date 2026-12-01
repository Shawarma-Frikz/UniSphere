package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.quality.Strictness;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import tools.jackson.databind.json.JsonMapper;
import com.unisphere.catalogue.domain.CatalogueModels.Faculty;
import com.unisphere.catalogue.domain.CatalogueModels.Page;
import com.unisphere.catalogue.infrastructure.CatalogueReadCache;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CatalogueReadCacheTest {
    private static final String GENERATION_KEY = "unisphere:cache:catalogue:generation";

    @Mock StringRedisTemplate redis;
    @Mock ValueOperations<String, String> values;

    private final Map<String, String> cacheData = new HashMap<>();
    private final AtomicLong generation = new AtomicLong();
    private SimpleMeterRegistry meters;
    private CatalogueReadCache cache;

    @BeforeEach
    void setUp() {
        meters = new SimpleMeterRegistry();
        cache = new CatalogueReadCache(redis, JsonMapper.builder().findAndAddModules().build(), meters, true);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenAnswer(invocation -> {
            String key = invocation.getArgument(0);
            return key.equals(GENERATION_KEY) ? Long.toString(generation.get()) : cacheData.get(key);
        });
        doAnswer(invocation -> {
            cacheData.put(invocation.getArgument(0), invocation.getArgument(1));
            return null;
        }).when(values).set(anyString(), anyString(), any(Duration.class));
        when(values.increment(GENERATION_KEY)).thenAnswer(invocation -> generation.incrementAndGet());
    }

    @Test
    void servesCachedPageAndInvalidatesAfterWrites() {
        AtomicInteger databaseReads = new AtomicInteger();
        Page<Faculty> first = cache.page("catalogue-faculties", "q=4:Math", Faculty.class,
                () -> page(databaseReads.incrementAndGet()));
        Page<Faculty> cached = cache.page("catalogue-faculties", "q=4:Math", Faculty.class,
                () -> page(databaseReads.incrementAndGet()));

        assertEquals(first, cached);
        assertEquals(1, databaseReads.get());
        assertEquals(1.0, meters.get("unisphere.cache.operations").tag("cache", "catalogue-faculties")
                .tag("result", "hit").counter().count());

        TransactionSynchronizationManager.initSynchronization();
        try {
            cache.invalidateAfterCommit();
            assertEquals(0L, generation.get());
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
        Page<Faculty> reloaded = cache.page("catalogue-faculties", "q=4:Math", Faculty.class,
                () -> page(databaseReads.incrementAndGet()));

        assertEquals(2, databaseReads.get());
        assertEquals("Faculty 2", reloaded.content().getFirst().name());
        assertEquals(1.0, meters.get("unisphere.cache.invalidations").counter().count());
    }

    @Test
    void fallsBackToDatabaseWhenRedisIsUnavailable() {
        when(redis.opsForValue()).thenThrow(new RedisConnectionFailureException("offline"));
        AtomicInteger databaseReads = new AtomicInteger();

        Page<Faculty> result = cache.page("catalogue-faculties", "all", Faculty.class,
                () -> page(databaseReads.incrementAndGet()));

        assertEquals("Faculty 1", result.content().getFirst().name());
        assertEquals(1, databaseReads.get());
        assertEquals(1.0, meters.get("unisphere.cache.operations").tag("cache", "catalogue-generation")
                .tag("result", "error").counter().count());
    }

    private static Page<Faculty> page(int generation) {
        Faculty faculty = new Faculty(UUID.fromString("00000000-0000-0000-0000-000000000001"),
                "MATH", "Faculty " + generation, null, null);
        return new Page<>(java.util.List.of(faculty), 0, 20, 1, 1);
    }
}
