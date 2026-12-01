package com.unisphere.enrollment.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class EnrollmentModels {
    private EnrollmentModels() {}
    public record Window(UUID id, UUID semesterId, Instant opensAt, Instant closesAt, int maxCredits, Instant cancelledAt) {}
    public record Enrollment(UUID id, UUID offeringId, UUID courseId, UUID semesterId, String courseCode,
            String courseTitle, String sectionCode, String semesterName, int credits, String status, Instant enrolledAt) {}
    public record Confirmation(UUID id, UUID enrollmentId, String message, Instant createdAt, Instant readAt) {}
    public record Page<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
}
