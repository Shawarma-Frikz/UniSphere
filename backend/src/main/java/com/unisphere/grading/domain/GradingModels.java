package com.unisphere.grading.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class GradingModels {
    private GradingModels() {}

    public record Assessment(
            UUID id,
            UUID offeringId,
            String title,
            int weightPercent,
            int position,
            Instant updatedAt
    ) {}

    public record AssessmentScore(
            UUID id,
            UUID assessmentId,
            UUID enrollmentId,
            BigDecimal score,
            Instant updatedAt
    ) {}

    public record CourseGrade(
            UUID id,
            UUID enrollmentId,
            UUID offeringId,
            UUID studentUserId,
            BigDecimal finalScore,
            Boolean passed,
            String status,
            String note,
            UUID updatedByUserId,
            UUID publishedByUserId,
            Instant publishedAt,
            UUID unlockedByUserId,
            Instant unlockedAt,
            Instant updatedAt
    ) {}

    public record OfferingEnrollmentRow(
            UUID enrollmentId,
            UUID studentUserId,
            String studentDisplayName,
            String enrollmentStatus
    ) {}

    public record StudentEnrollmentRow(
            UUID enrollmentId,
            UUID offeringId,
            UUID courseId,
            UUID semesterId,
            String courseCode,
            String courseTitle,
            String sectionCode,
            String semesterName,
            int credits,
            String enrollmentStatus,
            Instant enrolledAt
    ) {}
}
