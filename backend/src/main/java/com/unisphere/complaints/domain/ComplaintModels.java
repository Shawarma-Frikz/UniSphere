package com.unisphere.complaints.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ComplaintModels {
    private ComplaintModels() {}
    public enum Category { ACADEMIC, FACILITIES, TECHNICAL, SAFETY, OTHER }
    public enum Status { OPEN, IN_PROGRESS, WAITING_FOR_STUDENT, RESOLVED, CLOSED }
    public record Comment(UUID id,UUID authorId,String authorName,String visibility,String body,Instant createdAt) {}
    public record StatusChange(UUID id,UUID actorId,String fromStatus,String toStatus,Instant createdAt) {}
    public record Complaint(UUID id,String ticketCode,UUID ownerId,String category,String title,String description,String status,UUID assigneeId,Instant createdAt,Instant updatedAt,Instant resolvedAt) {}
    public record Detail(Complaint complaint,List<Comment> comments,List<StatusChange> history) {}
    public record Page<T>(List<T> content,int page,int size,long totalElements,int totalPages) {}
}
