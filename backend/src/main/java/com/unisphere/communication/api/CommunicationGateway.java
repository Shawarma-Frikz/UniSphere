package com.unisphere.communication.api;

import java.util.UUID;

/** Public API used by other modules to notify one user. */
public interface CommunicationGateway {
    void notifyUser(UUID userId, String category, String title, String message, String entityType, UUID entityId, boolean email);
}
