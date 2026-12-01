package com.unisphere.communication.infrastructure;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import com.unisphere.communication.application.CommunicationService;

@Component
@ConditionalOnProperty(name="communication.email.dispatch-enabled",havingValue="true",matchIfMissing=true)
public class CommunicationEmailDispatcher {
    private final CommunicationService service;
    public CommunicationEmailDispatcher(CommunicationService service){this.service=service;}
    @Scheduled(fixedDelayString="${communication.email.dispatch-delay-ms:5000}")
    public void dispatch(){service.dispatchEmailBatch(25);}
}
