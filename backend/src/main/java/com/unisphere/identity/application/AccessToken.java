package com.unisphere.identity.application;

public record AccessToken(String value, long expiresInSeconds) {}
