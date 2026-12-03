package com.unisphere.communication.domain;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public final class CommunicationModels {
    private CommunicationModels() {}
    public record Notification(UUID id,String category,String title,String message,String entityType,UUID entityId,Instant createdAt,Instant readAt) {}
    public record Preference(boolean inAppEnabled,boolean emailEnabled,Instant updatedAt) {}
    public record Announcement(UUID id,String title,String body,Set<String> audienceRoles,UUID publisherId,Instant publishedAt,UUID offeringId) {}
    public record CourseMaterial(UUID id,UUID offeringId,String title,String description,String originalFilename,String contentType,long sizeBytes,UUID uploaderId,Instant createdAt,String storageKey) {}
    public record Page<T>(List<T> content,int page,int size,long totalElements,int totalPages) {}
    public record OutgoingEmail(UUID id,String recipient,String subject,String body,int attempts) {}
}
