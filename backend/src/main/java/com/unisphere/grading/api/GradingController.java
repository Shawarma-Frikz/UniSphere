package com.unisphere.grading.api;

import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import com.unisphere.grading.api.GradingDtos.*;
import com.unisphere.grading.application.GradingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Grading & Transcripts", description = "Weighted assessments, professor grade entry/publishing, admin unlock, and student transcripts")
public class GradingController {
    private final GradingService service;

    public GradingController(GradingService service) {
        this.service = service;
    }

    private static UUID userId(Authentication auth) {
        return UUID.fromString(auth.getName());
    }

    private static boolean canOverride(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("GRADE_MANAGE"));
    }

    @GetMapping("/api/v1/grades/me")
    @PreAuthorize("hasRole('STUDENT')")
    @Operation(summary = "View the authenticated student's published grades and transcript summary")
    public StudentTranscriptResponse myGrades(Authentication auth) {
        return service.studentTranscript(userId(auth));
    }

    @GetMapping("/api/v1/professor/offerings/{offeringId}/grades")
    @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('GRADE_MANAGE'))")
    @Operation(summary = "View assessments, roster, and gradebook for an assigned course offering")
    public OfferingGradebookResponse offeringGradebook(Authentication auth, @PathVariable UUID offeringId) {
        return service.offeringGradebook(offeringId, userId(auth), canOverride(auth));
    }

    @PutMapping("/api/v1/professor/offerings/{offeringId}/assessments")
    @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('GRADE_MANAGE'))")
    @Operation(summary = "Configure weighted assessments for an assigned course offering")
    public OfferingGradebookResponse saveAssessments(
            Authentication auth,
            @PathVariable UUID offeringId,
            @Valid @RequestBody SaveAssessmentsRequest request) {
        return service.saveAssessments(offeringId, userId(auth), canOverride(auth), request);
    }

    @PutMapping("/api/v1/professor/offerings/{offeringId}/grades")
    @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('GRADE_MANAGE'))")
    @Operation(summary = "Save draft assessment scores and notes for enrolled students")
    public OfferingGradebookResponse saveDraftGrades(
            Authentication auth,
            @PathVariable UUID offeringId,
            @Valid @RequestBody SaveGradesRequest request) {
        return service.saveDraftGrades(offeringId, userId(auth), canOverride(auth), request);
    }

    @PostMapping("/api/v1/professor/offerings/{offeringId}/grades/publish")
    @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('GRADE_MANAGE'))")
    @Operation(summary = "Publish finalized grades for enrolled students (locks against professor edits)")
    public OfferingGradebookResponse publishGrades(
            Authentication auth,
            @PathVariable UUID offeringId,
            @RequestBody(required = false) @Valid PublishGradesRequest request) {
        return service.publishGrades(offeringId, userId(auth), canOverride(auth), request);
    }

    @PostMapping("/api/v1/admin/offerings/{offeringId}/enrollments/{enrollmentId}/grade-unlock")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('GRADE_MANAGE')")
    @Operation(summary = "Unlock a published grade back to draft for authorized correction")
    public OfferingGradebookResponse unlockGrade(
            Authentication auth,
            @PathVariable UUID offeringId,
            @PathVariable UUID enrollmentId) {
        return service.unlockGrade(offeringId, enrollmentId, userId(auth));
    }
}
