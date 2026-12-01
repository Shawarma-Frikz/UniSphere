package com.unisphere.identity.application;

public interface IdentityRateLimiter extends com.unisphere.common.api.RequestRateLimiter {
    void check(String action, String normalizedAccount, String clientIp, int accountLimit, int ipLimit, long windowSeconds);
}
