package com.unisphere.grading.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class GradingDtos {
    private GradingDtos() {}

    public record AssessmentItemRequest(
            UUID id,
            @NotBlank @Size(max = 120) String title,
            @Min(1) @Max(100) int weightPercent
    ) {}

    public record SaveAssessmentsRequest(
            @NotEmpty @Size(max = 20) List<@Valid AssessmentItemRequest> assessments
    ) {}

    public record AssessmentScoreInput(
            @NotNull UUID assessmentId,
            @NotNull @DecimalMin("0.00") @DecimalMax("20.00") @Digits(integer = 2, fraction = 2) BigDecimal score
    ) {}

    public record StudentGradeDraftInput(
            @NotNull UUID enrollmentId,
            @NotNull List<@Valid AssessmentScoreInput> scores,
            @Size(max = 500) String note
    ) {}

    public record SaveGradesRequest(
            @NotEmpty @Size(max = 500) List<@Valid StudentGradeDraftInput> grades
    ) {}

    public record PublishGradesRequest(
            List<@NotNull UUID> enrollmentIds
    ) {}

    public record AssessmentResponse(
            UUID id,
            UUID offeringId,
            String title,
            int weightPercent,
            int position
    ) {}

    public record StudentAssessmentScoreResponse(
            UUID assessmentId,
            String title,
            int weightPercent,
            BigDecimal score
    ) {}

    public record ProfessorStudentGradeRow(
            UUID enrollmentId,
            UUID studentUserId,
            String studentDisplayName,
            String enrollmentStatus,
            String gradeStatus,
            BigDecimal finalScore,
            Boolean passed,
            String note,
            Instant publishedAt,
            Instant updatedAt,
            List<StudentAssessmentScoreResponse> scores
    ) {}

    public record OfferingGradebookResponse(
            UUID offeringId,
            String courseCode,
            String courseTitle,
            String sectionCode,
            String semesterName,
            int totalWeightPercent,
            List<AssessmentResponse> assessments,
            List<ProfessorStudentGradeRow> students
    ) {}

    public record StudentCourseGradeResponse(
            UUID enrollmentId,
            UUID offeringId,
            String courseCode,
            String courseTitle,
            String sectionCode,
            String semesterId,
            String semesterName,
            int credits,
            String enrollmentStatus,
            String gradeStatus,
            BigDecimal finalScore,
            Boolean passed,
            String note,
            Instant publishedAt,
            List<StudentAssessmentScoreResponse> assessments
    ) {}

    public record TranscriptTermSummary(
            UUID semesterId,
            String semesterName,
            int totalCredits,
            int gradedCredits,
            int earnedCredits,
            BigDecimal termAverage,
            List<StudentCourseGradeResponse> courses
    ) {}

    public record StudentTranscriptResponse(
            int totalEnrolledCredits,
            int totalGradedCredits,
            int totalEarnedCredits,
            BigDecimal cumulativeAverage,
            List<TranscriptTermSummary> terms
    ) {}
}
