package com.unisphere.communication.infrastructure;

import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import com.unisphere.common.email.EmailTemplateRenderer;
import com.unisphere.communication.application.CommunicationEmailSender;

@Component
public class SmtpCommunicationEmailSender implements CommunicationEmailSender {
    private final JavaMailSender mail;
    private final String from;

    public SmtpCommunicationEmailSender(JavaMailSender mail,
            @Value("${identity.email.from}") String from) {
        this.mail = mail;
        this.from = from;
    }

    @Override
    public void send(String recipient, String subject, String body) {
        var content = EmailTemplateRenderer.notification(subject, body);
        try {
            var message = mail.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(recipient);
            helper.setSubject(subject);
            helper.setText(content.plainText(), content.html());
            mail.send(message);
        } catch (jakarta.mail.MessagingException exception) {
            throw new IllegalStateException("Could not compose UniSphere communication email.", exception);
        }
    }
}
