package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import com.unisphere.identity.infrastructure.SmtpIdentityEmailSender;

class SmtpIdentityEmailSenderTest {
    @Test
    void sendsVerificationAndResetCodesThroughConfiguredSmtpAdapter() {
        JavaMailSender mail = mock(JavaMailSender.class);
        SmtpIdentityEmailSender sender = new SmtpIdentityEmailSender(mail, "no-reply@unisphere.local");

        sender.sendVerificationCode("student@gmail.com", "123456");
        sender.sendPasswordResetCode("student@gmail.com", "654321");

        org.mockito.ArgumentCaptor<SimpleMailMessage> messages = org.mockito.ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail, org.mockito.Mockito.times(2)).send(messages.capture());
        assertEquals("no-reply@unisphere.local", messages.getAllValues().get(0).getFrom());
        assertEquals("student@gmail.com", messages.getAllValues().get(0).getTo()[0]);
        assertTrue(messages.getAllValues().get(0).getText().contains("123456"));
        assertTrue(messages.getAllValues().get(1).getText().contains("654321"));
        assertTrue(messages.getAllValues().get(1).getText().contains("expires in 5 minutes"));
    }
}
