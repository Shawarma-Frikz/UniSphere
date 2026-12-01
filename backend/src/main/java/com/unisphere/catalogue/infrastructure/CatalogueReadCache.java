package com.unisphere.catalogue.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import io.micrometer.core.instrument.MeterRegistry;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.ObjectMapper;
import com.unisphere.catalogue.domain.CatalogueModels.Page;

/** Redis cache for public catalogue reads. PostgreSQL remains authoritative. */
@Component
public class CatalogueReadCache {
    private static final Logger log = LoggerFactory.getLogger(CatalogueReadCache.class);
    private static final String PREFIX = "unisphere:cache:";
    private static final String GENERATION_KEY = PREFIX + "catalogue:generation";
    private static final Map<String, Duration> TTL = Map.of(
            "catalogue-faculties", Duration.ofMinutes(10),
            "catalogue-departments", Duration.ofMinutes(10),
            "catalogue-years", Duration.ofMinutes(10),
            "catalogue-semesters", Duration.ofMinutes(5),
            "catalogue-courses", Duration.ofMinutes(5),
            "catalogue-offerings", Duration.ofMinutes(2));

    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final MeterRegistry meters;
    private final boolean enabled;

    public CatalogueReadCache(StringRedisTemplate redis, ObjectMapper mapper, MeterRegistry meters,
            @Value("${unisphere.cache.enabled:true}") boolean enabled) {
        this.redis = redis;
        this.mapper = mapper;
        this.meters = meters;
        this.enabled = enabled;
    }

    public <T> Page<T> page(String cacheName, String queryKey, Class<T> contentType, Supplier<Page<T>> loader) {
        JavaType pageType = mapper.getTypeFactory().constructParametricType(Page.class, contentType);
        return load(cacheName, queryKey, pageType, loader);
    }

    private <T> T load(String cacheName, String queryKey, JavaType valueType, Supplier<T> loader) {
        Duration ttl = TTL.get(cacheName);
        if (ttl == null) throw new IllegalArgumentException("Unknown catalogue cache name.");
        if (!enabled) return loader.get();

        String generation = generation();
        if (generation == null) return loader.get();
        String key = PREFIX + cacheName + ":v" + generation + ":" + digest(queryKey);
        String json;
        try {
            json = redis.opsForValue().get(key);
        } catch (RuntimeException exception) {
            cacheError(cacheName, "read");
            return loader.get();
        }
        if (json != null) {
            try {
                meters.counter("unisphere.cache.operations", "cache", cacheName, "result", "hit").increment();
                return mapper.readValue(json, valueType);
            } catch (RuntimeException exception) {
                cacheError(cacheName, "decode");
                try { redis.delete(key); } catch (RuntimeException ignored) { /* Fall back to PostgreSQL. */ }
            }
        }

        meters.counter("unisphere.cache.operations", "cache", cacheName, "result", "miss").increment();
        T value = loader.get();
        try {
            redis.opsForValue().set(key, mapper.writeValueAsString(value), ttl);
        } catch (RuntimeException exception) {
            cacheError(cacheName, "write");
        }
        return value;
    }

    /** Invalidates all public catalogue pages only after their database transaction commits. */
    public void invalidateAfterCommit() {
        if (!enabled) return;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { invalidate(); }
            });
        } else {
            invalidate();
        }
    }

    private String generation() {
        try {
            String current = redis.opsForValue().get(GENERATION_KEY);
            return current == null ? "0" : current;
        } catch (RuntimeException exception) {
            cacheError("catalogue-generation", "read");
            return null;
        }
    }

    private void invalidate() {
        try {
            redis.opsForValue().increment(GENERATION_KEY);
            meters.counter("unisphere.cache.invalidations", "cache", "public-catalogue").increment();
        } catch (RuntimeException exception) {
            cacheError("public-catalogue", "invalidate");
        }
    }

    private void cacheError(String cacheName, String operation) {
        meters.counter("unisphere.cache.operations", "cache", cacheName, "result", "error").increment();
        log.warn("Catalogue cache operation failed; using PostgreSQL where possible (cache={}, operation={}).", cacheName, operation);
    }

    private static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
