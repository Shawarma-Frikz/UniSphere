package com.unisphere.identity.application;

public interface IdentityRateLimiter {
    void check(String action, String normalizedAccount, String clientIp, int accountLimit, int ipLimit, long windowSeconds);
}
