package com.unisphere.identity.infrastructure;

import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import com.unisphere.common.email.EmailTemplateRenderer;
import com.unisphere.common.email.EmailTemplateRenderer.RenderedEmail;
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
        send(email, "UniSphere email verification",
                EmailTemplateRenderer.verificationCode(code, 5));
    }

    @Override
    public void sendPasswordResetCode(String email, String code) {
        send(email, "UniSphere password reset",
                EmailTemplateRenderer.passwordResetCode(code, 5));
    }

    @Override
    public void sendStaffInvitation(String email, String displayName, String role, String code,
            String invitationUrl, int expiryMinutes) {
        send(email, "Your UniSphere staff account invitation",
                EmailTemplateRenderer.staffInvitation(
                        displayName, role, code, invitationUrl, expiryMinutes));
    }

    private void send(String email, String subject, RenderedEmail content) {
        try {
            var message = mailSender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject(subject);
            helper.setText(content.plainText(), content.html());
            mailSender.send(message);
        } catch (jakarta.mail.MessagingException exception) {
            throw new IllegalStateException("Could not compose UniSphere identity email.", exception);
        }
    }
}
