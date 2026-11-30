package com.unisphere.identity.infrastructure;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import com.unisphere.identity.application.IdentityEmailSender;

@Component
public class SmtpIdentityEmailSender implements IdentityEmailSender {
    private final JavaMailSender mailSender;
    private final String from;

    public SmtpIdentityEmailSender(JavaMailSender mailSender, @Value("${identity.email.from}") String from) {
        this.mailSender = mailSender;
        this.from = from;
    }

    @Override
    public void sendVerificationCode(String email, String code) {
        send(email, "UniSphere email verification", "Your verification code is " + code
                + ". It expires in 5 minutes. If you did not request this, ignore this message.");
    }

    @Override
    public void sendPasswordResetCode(String email, String code) {
        send(email, "UniSphere password reset", "Your password reset code is " + code
                + ". It expires in 5 minutes. If you did not request this, ignore this message.");
    }

    private void send(String email, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
    }
}
