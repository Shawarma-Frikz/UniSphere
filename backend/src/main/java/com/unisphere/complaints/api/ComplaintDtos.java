package com.unisphere.complaints.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.unisphere.complaints.domain.ComplaintModels.*;

public final class ComplaintDtos {
    private ComplaintDtos() {}
    public record CreateRequest(@NotNull Category category,@NotBlank @Size(max=160) String title,@NotBlank @Size(max=10000) String description) {}
    public record CommentRequest(@NotBlank @Size(max=5000) String body,boolean internalNote) {}
    public record StatusRequest(@NotNull Status status) {}
    public record AssignmentRequest(UUID assigneeUserId) {}
    public record CommentResponse(UUID id,UUID authorId,String authorName,String visibility,String body,Instant createdAt) {public static CommentResponse from(Comment c){return new CommentResponse(c.id(),c.authorId(),c.authorName(),c.visibility(),c.body(),c.createdAt());}}
    public record StatusChangeResponse(UUID id,UUID actorId,String fromStatus,String toStatus,Instant createdAt) {public static StatusChangeResponse from(StatusChange h){return new StatusChangeResponse(h.id(),h.actorId(),h.fromStatus(),h.toStatus(),h.createdAt());}}
    public record ComplaintResponse(UUID id,String ticketCode,UUID ownerId,String category,String title,String description,String status,UUID assigneeId,Instant createdAt,Instant updatedAt,Instant resolvedAt) {public static ComplaintResponse from(Complaint c){return new ComplaintResponse(c.id(),c.ticketCode(),c.ownerId(),c.category(),c.title(),c.description(),c.status(),c.assigneeId(),c.createdAt(),c.updatedAt(),c.resolvedAt());}}
    public record DetailResponse(ComplaintResponse complaint,List<CommentResponse> comments,List<StatusChangeResponse> history) {public static DetailResponse from(Detail d){return new DetailResponse(ComplaintResponse.from(d.complaint()),d.comments().stream().map(CommentResponse::from).toList(),d.history().stream().map(StatusChangeResponse::from).toList());}}
    public record PageResponse<T>(List<T> content,int page,int size,long totalElements,int totalPages) {}
}
