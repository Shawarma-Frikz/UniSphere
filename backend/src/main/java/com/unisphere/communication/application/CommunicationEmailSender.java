package com.unisphere.communication.application;

public interface CommunicationEmailSender {
    void send(String recipient, String subject, String body);
}
