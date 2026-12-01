package com.unisphere.common.api;

/** Shared rate-limit contract for protected public and identity operations. */
public interface RequestRateLimiter {
    void check(String action, String key, int limit, long windowSeconds);
}
