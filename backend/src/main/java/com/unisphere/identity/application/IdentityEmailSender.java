package com.unisphere.identity.application;

public interface IdentityEmailSender {
    void sendVerificationCode(String email, String code);
    void sendPasswordResetCode(String email, String code);
}
