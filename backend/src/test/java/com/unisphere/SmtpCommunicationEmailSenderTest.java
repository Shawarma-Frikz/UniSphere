package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Properties;
import jakarta.mail.BodyPart;
import jakarta.mail.Message;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;
import com.unisphere.communication.infrastructure.SmtpCommunicationEmailSender;

class SmtpCommunicationEmailSenderTest {
    @Test
    void sendsBrandedNoticeWithEscapedContentAndPlainTextAlternative() throws Exception {
        JavaMailSender mail = mock(JavaMailSender.class);
        when(mail.createMimeMessage()).thenAnswer(invocation ->
                new MimeMessage(Session.getInstance(new Properties())));
        SmtpCommunicationEmailSender sender = new SmtpCommunicationEmailSender(mail, "no-reply@unisphere.local");

        sender.send("student@example.com", "Campus update <today>", "Library hours changed.\nCheck the <catalogue>.");

        org.mockito.ArgumentCaptor<MimeMessage> message =
                org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(mail).send(message.capture());
        MimeMessage sent = message.getValue();
        sent.saveChanges();
        String html = bodyOfType(sent, "text/html");
        String plain = bodyOfType(sent, "text/plain");

        assertEquals("Campus update <today>", sent.getSubject());
        assertEquals("student@example.com", sent.getRecipients(Message.RecipientType.TO)[0].toString());
        assertTrue(plain.contains("Library hours changed."));
        assertTrue(html.contains("Campus update &lt;today&gt;"));
        assertTrue(html.contains("Library hours changed.<br>Check the &lt;catalogue&gt;."));
        assertFalse(html.contains("<catalogue>"));
        assertTrue(html.contains("#176b68"));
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
