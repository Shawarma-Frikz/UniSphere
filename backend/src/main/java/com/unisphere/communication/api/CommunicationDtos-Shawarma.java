package com.unisphere.communication.api;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import com.unisphere.communication.domain.CommunicationModels.*;

public final class CommunicationDtos {
    private CommunicationDtos() {}
    public record NotificationResponse(UUID id,String category,String title,String message,String entityType,UUID entityId,Instant createdAt,Instant readAt) { public static NotificationResponse from(Notification n){return new NotificationResponse(n.id(),n.category(),n.title(),n.message(),n.entityType(),n.entityId(),n.createdAt(),n.readAt());} }
    public record PreferenceRequest(boolean inAppEnabled,boolean emailEnabled) {}
    public record PreferenceResponse(boolean inAppEnabled,boolean emailEnabled,Instant updatedAt) { public static PreferenceResponse from(Preference p){return new PreferenceResponse(p.inAppEnabled(),p.emailEnabled(),p.updatedAt());} }
    public record AnnouncementRequest(@NotBlank @Size(max=180) String title,@NotBlank @Size(max=5000) String body,@NotEmpty Set<@NotBlank @Size(max=48) String> audienceRoles,boolean sendEmail) {}
    public record CourseAnnouncementRequest(@NotBlank @Size(max=180) String title,@NotBlank @Size(max=5000) String body,boolean sendEmail) {}
    public record AnnouncementResponse(UUID id,String title,String body,Set<String> audienceRoles,UUID publisherId,Instant publishedAt,UUID offeringId) { public static AnnouncementResponse from(Announcement a){return new AnnouncementResponse(a.id(),a.title(),a.body(),a.audienceRoles(),a.publisherId(),a.publishedAt(),a.offeringId());} }
    public record CourseMaterialResponse(UUID id,UUID offeringId,String title,String description,String originalFilename,String contentType,long sizeBytes,UUID uploaderId,Instant createdAt) { public static CourseMaterialResponse from(CourseMaterial m){return new CourseMaterialResponse(m.id(),m.offeringId(),m.title(),m.description(),m.originalFilename(),m.contentType(),m.sizeBytes(),m.uploaderId(),m.createdAt());} }
    public record PageResponse<T>(List<T> content,int page,int size,long totalElements,int totalPages) {}
}
