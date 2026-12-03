package com.unisphere.identity.application;

public interface IdentityEmailSender {
    void sendVerificationCode(String email, String code);
    void sendPasswordResetCode(String email, String code);
    void sendStaffInvitation(String email, String displayName, String role, String code,
            String invitationUrl, int expiryMinutes);
}
