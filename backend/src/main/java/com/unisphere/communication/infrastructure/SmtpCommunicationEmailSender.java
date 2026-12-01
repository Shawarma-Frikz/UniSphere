package com.unisphere.communication.infrastructure;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import com.unisphere.communication.application.CommunicationEmailSender;

@Component
public class SmtpCommunicationEmailSender implements CommunicationEmailSender {
    private final JavaMailSender mail;
    private final String from;
    public SmtpCommunicationEmailSender(JavaMailSender mail, @Value("${identity.email.from}") String from) { this.mail=mail;this.from=from; }
    @Override public void send(String recipient,String subject,String body){SimpleMailMessage message=new SimpleMailMessage();message.setFrom(from);message.setTo(recipient);message.setSubject(subject);message.setText(body);mail.send(message);}
}
