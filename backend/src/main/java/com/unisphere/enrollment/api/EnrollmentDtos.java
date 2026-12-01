package com.unisphere.enrollment.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import com.unisphere.enrollment.domain.EnrollmentModels.*;

public final class EnrollmentDtos {
    private EnrollmentDtos() {}
    public record EnrollRequest(@NotNull UUID offeringId) {}
    public record WindowRequest(@NotNull UUID semesterId, @NotNull Instant opensAt, @NotNull Instant closesAt,
            @Min(1) @Max(60) int maxCreditsPerStudent) {}
    public record EligibleOffering(UUID id, UUID courseId, String courseCode, String courseTitle, int credits,
            UUID semesterId, String semesterName, String sectionCode, int capacity, int seatsTaken) {}
    public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
    public record EnrollmentResponse(UUID id, UUID offeringId, UUID courseId, UUID semesterId, String courseCode,
            String courseTitle, String sectionCode, String semesterName, int credits, String status, Instant enrolledAt) {
        public static EnrollmentResponse from(Enrollment e) { return new EnrollmentResponse(e.id(),e.offeringId(),e.courseId(),e.semesterId(),e.courseCode(),e.courseTitle(),e.sectionCode(),e.semesterName(),e.credits(),e.status(),e.enrolledAt()); }
    }
    public record WindowResponse(UUID id, UUID semesterId, Instant opensAt, Instant closesAt, int maxCreditsPerStudent, Instant cancelledAt) {
        public static WindowResponse from(Window w) { return new WindowResponse(w.id(),w.semesterId(),w.opensAt(),w.closesAt(),w.maxCredits(),w.cancelledAt()); }
    }
    public record ConfirmationResponse(UUID id, UUID enrollmentId, String message, Instant createdAt, Instant readAt) {
        public static ConfirmationResponse from(Confirmation c) { return new ConfirmationResponse(c.id(),c.enrollmentId(),c.message(),c.createdAt(),c.readAt()); }
    }
}
