package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

import java.util.Properties;
import jakarta.mail.BodyPart;
import jakarta.mail.Message;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;
import com.unisphere.identity.infrastructure.SmtpIdentityEmailSender;

class SmtpIdentityEmailSenderTest {
    @Test
    void sendsBrandedVerificationAndResetEmailsWithPlainTextAlternatives() throws Exception {
        JavaMailSender mail = mock(JavaMailSender.class);
        when(mail.createMimeMessage()).thenAnswer(invocation ->
                new MimeMessage(Session.getInstance(new Properties())));
        SmtpIdentityEmailSender sender = new SmtpIdentityEmailSender(mail, "no-reply@unisphere.local");

        sender.sendVerificationCode("student@gmail.com", "123456");
        sender.sendPasswordResetCode("student@gmail.com", "654321");

        org.mockito.ArgumentCaptor<MimeMessage> messages =
                org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(mail, org.mockito.Mockito.times(2)).send(messages.capture());
        MimeMessage verification = messages.getAllValues().get(0);
        MimeMessage reset = messages.getAllValues().get(1);
        verification.saveChanges();
        reset.saveChanges();

        assertEquals("no-reply@unisphere.local", verification.getFrom()[0].toString());
        assertEquals("student@gmail.com", verification.getRecipients(Message.RecipientType.TO)[0].toString());
        assertTrue(bodyOfType(verification, "text/plain").contains("123456"));
        assertTrue(bodyOfType(verification, "text/html").contains("#f3f0e7"));
        assertTrue(bodyOfType(verification, "text/html").contains("UniSphere"));
        assertTrue(bodyOfType(reset, "text/plain").contains("654321"));
        assertTrue(bodyOfType(reset, "text/plain").contains("expires in 5 minutes"));
        assertTrue(bodyOfType(reset, "text/html").contains("Reset your password"));
    }

    @Test
    void escapesStaffInvitationContentAndIncludesSetupLinkAndCode() throws Exception {
        JavaMailSender mail = mock(JavaMailSender.class);
        when(mail.createMimeMessage()).thenAnswer(invocation ->
                new MimeMessage(Session.getInstance(new Properties())));
        SmtpIdentityEmailSender sender = new SmtpIdentityEmailSender(mail, "no-reply@unisphere.local");

        sender.sendStaffInvitation("person@example.com", "<script>Alex</script>", "PROFESSOR",
                "123456", "https://portal.example/accept?email=person%40example.com&source=invite", 5);

        org.mockito.ArgumentCaptor<MimeMessage> message =
                org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(mail).send(message.capture());
        MimeMessage sent = message.getValue();
        sent.saveChanges();
        String html = bodyOfType(sent, "text/html");
        String plain = bodyOfType(sent, "text/plain");

        assertTrue(html.contains("&lt;script&gt;Alex&lt;/script&gt;"));
        assertFalse(html.contains("<script>Alex</script>"));
        assertTrue(html.contains("Instructor"));
        assertTrue(html.contains("https://portal.example/accept?email=person%40example.com&amp;source=invite"));
        assertTrue(plain.contains("123456"));
        assertTrue(plain.contains("expires in 5 minutes"));
    }

    private static String bodyOfType(jakarta.mail.Part part, String mimeType) throws Exception {
        if (part.isMimeType(mimeType)) {
            Object content = part.getContent();
            if (content instanceof String text) return text;
        }
        Object content = part.getContent();
        if (content instanceof Multipart multipart) {
            for (int index = 0; index < multipart.getCount(); index++) {
                BodyPart bodyPart = multipart.getBodyPart(index);
                String found = bodyOfType(bodyPart, mimeType);
                if (!found.isEmpty()) return found;
            }
        }
        return "";
    }
}
