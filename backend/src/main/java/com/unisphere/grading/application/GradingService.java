package com.unisphere.grading.application;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingDetails;
import com.unisphere.common.api.AuditTrail;
import com.unisphere.grading.api.GradingDtos.*;
import com.unisphere.grading.domain.GradingModels.*;
import com.unisphere.grading.infrastructure.GradingRepository;

@Service
public class GradingService {
    private static final BigDecimal PASSING_THRESHOLD = new BigDecimal("10.00");
    private static final BigDecimal MAX_SCORE = new BigDecimal("20.00");
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final GradingRepository repository;
    private final CatalogueTeachingDirectory teaching;
    private final EnrollmentCatalogueDirectory offerings;
    private final AuditTrail audit;
    private final Clock clock;

    public GradingService(
            GradingRepository repository,
            CatalogueTeachingDirectory teaching,
            EnrollmentCatalogueDirectory offerings,
            AuditTrail audit,
            Clock clock) {
        this.repository = repository;
        this.teaching = teaching;
        this.offerings = offerings;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public OfferingGradebookResponse offeringGradebook(UUID offeringId, UUID actorId, boolean canOverride) {
        OfferingDetails offering = requireAuthorizedOffering(offeringId, actorId, canOverride);
        List<Assessment> assessments = repository.assessmentsForOffering(offeringId);
        List<OfferingEnrollmentRow> enrollments = repository.offeringEnrollments(offeringId);
        List<AssessmentScore> allScores = repository.scoresForOffering(offeringId);
        List<CourseGrade> allGrades = repository.gradesForOffering(offeringId);

        Map<UUID, Map<UUID, BigDecimal>> scoresByEnrollment = new HashMap<>();
        for (AssessmentScore s : allScores) {
            scoresByEnrollment
                    .computeIfAbsent(s.enrollmentId(), k -> new HashMap<>())
                    .put(s.assessmentId(), s.score());
        }

        Map<UUID, CourseGrade> gradeByEnrollment = new HashMap<>();
        for (CourseGrade g : allGrades) {
            gradeByEnrollment.put(g.enrollmentId(), g);
        }

        int totalWeight = assessments.stream().mapToInt(Assessment::weightPercent).sum();
        List<AssessmentResponse> assessmentResponses = assessments.stream()
                .map(a -> new AssessmentResponse(a.id(), a.offeringId(), a.title(), a.weightPercent(), a.position()))
                .toList();

        List<ProfessorStudentGradeRow> rows = new ArrayList<>();
        for (OfferingEnrollmentRow enr : enrollments) {
            Map<UUID, BigDecimal> enrScores = scoresByEnrollment.getOrDefault(enr.enrollmentId(), Map.of());
            CourseGrade existing = gradeByEnrollment.get(enr.enrollmentId());
            List<StudentAssessmentScoreResponse> studentScores = assessments.stream()
                    .map(a -> new StudentAssessmentScoreResponse(
                            a.id(),
                            a.title(),
                            a.weightPercent(),
                            enrScores.get(a.id())))
                    .toList();
            BigDecimal computed = existing != null && existing.finalScore() != null
                    ? existing.finalScore()
                    : computeWeightedScore(assessments, enrScores);
            Boolean passed = computed != null ? computed.compareTo(PASSING_THRESHOLD) >= 0 : null;
            rows.add(new ProfessorStudentGradeRow(
                    enr.enrollmentId(),
                    enr.studentUserId(),
                    enr.studentDisplayName(),
                    enr.enrollmentStatus(),
                    existing != null ? existing.status() : "UNGRADED",
                    computed,
                    passed,
                    existing != null ? existing.note() : null,
                    existing != null ? existing.publishedAt() : null,
                    existing != null ? existing.updatedAt() : null,
                    studentScores));
        }

        return new OfferingGradebookResponse(
                offering.id(),
                offering.courseCode(),
                offering.courseTitle(),
                offering.sectionCode(),
                offering.semesterName(),
                totalWeight,
                assessmentResponses,
                rows);
    }

    @Transactional
    public OfferingGradebookResponse saveAssessments(UUID offeringId, UUID actorId, boolean canOverride, SaveAssessmentsRequest request) {
        requireAuthorizedOffering(offeringId, actorId, canOverride);
        if (!canOverride && repository.hasPublishedGradesForOffering(offeringId)) {
            throw error(HttpStatus.CONFLICT, "GRADE_LOCKED", "Assessment weights cannot be changed after grades have been published.");
        }

        Set<String> seenTitles = new HashSet<>();
        int totalWeight = 0;
        List<UUID> keepIds = new ArrayList<>();
        List<AssessmentItemRequest> items = request.assessments();
        for (AssessmentItemRequest item : items) {
            String title = item.title().trim();
            if (!seenTitles.add(title.toLowerCase(Locale.ROOT))) {
                throw error(HttpStatus.BAD_REQUEST, "DUPLICATE_ASSESSMENT_TITLE", "Each assessment in an offering must have a unique title.");
            }
            totalWeight += item.weightPercent();
        }
        if (totalWeight > 100) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, "INVALID_ASSESSMENT_WEIGHTS", "Total assessment weights cannot exceed 100%.");
        }

        List<Assessment> existing = repository.assessmentsForOffering(offeringId);
        Set<UUID> existingIds = new HashSet<>();
        for (Assessment a : existing) {
            existingIds.add(a.id());
        }

        Instant now = clock.instant();
        List<UUID> assignedIds = new ArrayList<>();
        for (AssessmentItemRequest item : items) {
            UUID id = item.id() != null && existingIds.contains(item.id()) ? item.id() : UUID.randomUUID();
            assignedIds.add(id);
            keepIds.add(id);
        }

        try {
            repository.deleteAssessmentsNotIn(offeringId, keepIds);
            for (int i = 0; i < items.size(); i++) {
                AssessmentItemRequest item = items.get(i);
                repository.upsertAssessment(assignedIds.get(i), offeringId, item.title().trim(), item.weightPercent(), i, actorId, now);
            }
        } catch (DataIntegrityViolationException ex) {
            throw error(HttpStatus.CONFLICT, "ASSESSMENT_CONFLICT", "Assessment configuration conflicts with existing records.");
        }

        recomputeDraftCourseGrades(offeringId, actorId, now);
        return offeringGradebook(offeringId, actorId, canOverride);
    }

    @Transactional
    public OfferingGradebookResponse saveDraftGrades(UUID offeringId, UUID actorId, boolean canOverride, SaveGradesRequest request) {
        requireAuthorizedOffering(offeringId, actorId, canOverride);
        List<Assessment> assessments = repository.assessmentsForOffering(offeringId);
        if (assessments.isEmpty()) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, "NO_ASSESSMENTS_CONFIGURED", "Configure at least one assessment before entering grades.");
        }
        Map<UUID, Assessment> assessmentMap = new HashMap<>();
        for (Assessment a : assessments) {
            assessmentMap.put(a.id(), a);
        }

        Map<UUID, OfferingEnrollmentRow> enrollmentMap = new HashMap<>();
        for (OfferingEnrollmentRow row : repository.offeringEnrollments(offeringId)) {
            enrollmentMap.put(row.enrollmentId(), row);
        }
        Map<UUID, CourseGrade> existingGrades = new HashMap<>();
        for (CourseGrade g : repository.gradesForOffering(offeringId)) {
            existingGrades.put(g.enrollmentId(), g);
        }
        Map<UUID, Map<UUID, BigDecimal>> existingScores = new HashMap<>();
        for (AssessmentScore s : repository.scoresForOffering(offeringId)) {
            existingScores.computeIfAbsent(s.enrollmentId(), k -> new HashMap<>()).put(s.assessmentId(), s.score());
        }

        Instant now = clock.instant();
        for (StudentGradeDraftInput input : request.grades()) {
            OfferingEnrollmentRow enrollment = enrollmentMap.get(input.enrollmentId());
            if (enrollment == null) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, "ENROLLMENT_NOT_IN_OFFERING", "Grades can only be entered for students enrolled in this offering.");
            }
            CourseGrade current = existingGrades.get(input.enrollmentId());
            if (current != null && "PUBLISHED".equals(current.status()) && !canOverride) {
                throw error(HttpStatus.CONFLICT, "GRADE_LOCKED", "Published grades are locked. Ask an administrator to unlock the grade before editing.");
            }

            Map<UUID, BigDecimal> mergedScores = new HashMap<>(existingScores.getOrDefault(input.enrollmentId(), Map.of()));
            for (AssessmentScoreInput scoreInput : input.scores()) {
                if (!assessmentMap.containsKey(scoreInput.assessmentId())) {
                    throw error(HttpStatus.UNPROCESSABLE_CONTENT, "ASSESSMENT_NOT_IN_OFFERING", "Score references an assessment that does not belong to this offering.");
                }
                BigDecimal normalized = normalizeScore(scoreInput.score());
                repository.upsertAssessmentScore(UUID.randomUUID(), scoreInput.assessmentId(), input.enrollmentId(), normalized, actorId, now);
                mergedScores.put(scoreInput.assessmentId(), normalized);
            }

            BigDecimal finalScore = computeWeightedScore(assessments, mergedScores);
            Boolean passed = finalScore != null ? finalScore.compareTo(PASSING_THRESHOLD) >= 0 : null;
            String note = clean(input.note());
            repository.saveDraftCourseGrade(
                    UUID.randomUUID(),
                    input.enrollmentId(),
                    offeringId,
                    enrollment.studentUserId(),
                    finalScore,
                    passed,
                    note,
                    actorId,
                    now);
        }

        return offeringGradebook(offeringId, actorId, canOverride);
    }

    @Transactional
    public OfferingGradebookResponse publishGrades(UUID offeringId, UUID actorId, boolean canOverride, PublishGradesRequest request) {
        requireAuthorizedOffering(offeringId, actorId, canOverride);
        List<Assessment> assessments = repository.assessmentsForOffering(offeringId);
        int totalWeight = assessments.stream().mapToInt(Assessment::weightPercent).sum();
        if (assessments.isEmpty() || totalWeight != 100) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, "INVALID_ASSESSMENT_WEIGHTS", "Assessment weights must total 100% before grades can be published.");
        }

        Map<UUID, OfferingEnrollmentRow> enrollmentMap = new HashMap<>();
        for (OfferingEnrollmentRow row : repository.offeringEnrollments(offeringId)) {
            enrollmentMap.put(row.enrollmentId(), row);
        }
        Map<UUID, CourseGrade> existingGrades = new HashMap<>();
        for (CourseGrade g : repository.gradesForOffering(offeringId)) {
            existingGrades.put(g.enrollmentId(), g);
        }
        Map<UUID, Map<UUID, BigDecimal>> scoresByEnrollment = new HashMap<>();
        for (AssessmentScore s : repository.scoresForOffering(offeringId)) {
            scoresByEnrollment.computeIfAbsent(s.enrollmentId(), k -> new HashMap<>()).put(s.assessmentId(), s.score());
        }

        List<UUID> targets;
        if (request != null && request.enrollmentIds() != null && !request.enrollmentIds().isEmpty()) {
            targets = request.enrollmentIds();
        } else {
            targets = new ArrayList<>();
            for (OfferingEnrollmentRow row : enrollmentMap.values()) {
                CourseGrade existing = existingGrades.get(row.enrollmentId());
                if (existing != null && "PUBLISHED".equals(existing.status())) {
                    continue;
                }
                Map<UUID, BigDecimal> enrScores = scoresByEnrollment.getOrDefault(row.enrollmentId(), Map.of());
                if (hasAllAssessmentScores(assessments, enrScores)) {
                    targets.add(row.enrollmentId());
                }
            }
            if (targets.isEmpty()) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, "NO_COMPLETE_GRADES_TO_PUBLISH", "Enter scores for all assessments for at least one un-published student before publishing.");
            }
        }

        Instant now = clock.instant();
        for (UUID enrollmentId : targets) {
            OfferingEnrollmentRow enrollment = enrollmentMap.get(enrollmentId);
            if (enrollment == null) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, "ENROLLMENT_NOT_IN_OFFERING", "Cannot publish grade for a student not enrolled in this offering.");
            }
            Map<UUID, BigDecimal> enrScores = scoresByEnrollment.getOrDefault(enrollmentId, Map.of());
            if (!hasAllAssessmentScores(assessments, enrScores)) {
                throw error(HttpStatus.UNPROCESSABLE_CONTENT, "INCOMPLETE_ASSESSMENT_SCORES", "All assessments must be scored before publishing a student's final grade.");
            }
            BigDecimal finalScore = computeWeightedScore(assessments, enrScores);
            boolean passed = finalScore.compareTo(PASSING_THRESHOLD) >= 0;
            CourseGrade existing = existingGrades.get(enrollmentId);
            String note = existing != null ? existing.note() : null;
            repository.publishCourseGrade(UUID.randomUUID(), enrollmentId, offeringId, enrollment.studentUserId(), finalScore, passed, note, actorId, now);
        }

        audit.record(actorId, "GRADE_PUBLISHED", "COURSE_OFFERING", offeringId, "publishedCount=" + targets.size());
        return offeringGradebook(offeringId, actorId, canOverride);
    }

    @Transactional
    public OfferingGradebookResponse unlockGrade(UUID offeringId, UUID enrollmentId, UUID adminId) {
        OfferingDetails offering = offerings.findOffering(offeringId);
        if (offering == null || !teaching.isActiveOffering(offeringId)) {
            throw error(HttpStatus.NOT_FOUND, "OFFERING_NOT_FOUND", "The course offering was not found.");
        }
        CourseGrade grade = repository.gradeForEnrollment(enrollmentId);
        if (grade == null || !grade.offeringId().equals(offeringId)) {
            throw error(HttpStatus.NOT_FOUND, "GRADE_NOT_FOUND", "No grade record was found for that enrollment.");
        }
        if (!"PUBLISHED".equals(grade.status())) {
            throw error(HttpStatus.CONFLICT, "GRADE_NOT_PUBLISHED", "Only published grades can be unlocked.");
        }
        repository.unlockCourseGrade(enrollmentId, adminId, clock.instant());
        audit.record(adminId, "GRADE_UNLOCKED", "COURSE_GRADE", grade.id(), "offeringId=" + offeringId);
        return offeringGradebook(offeringId, adminId, true);
    }

    @Transactional(readOnly = true)
    public StudentTranscriptResponse studentTranscript(UUID studentUserId) {
        List<StudentEnrollmentRow> enrollments = repository.studentEnrollments(studentUserId);
        List<CourseGrade> publishedGrades = repository.publishedGradesForStudent(studentUserId);
        List<AssessmentScore> publishedScores = repository.scoresForStudentPublished(studentUserId);

        Map<UUID, CourseGrade> gradeByEnrollment = new HashMap<>();
        for (CourseGrade g : publishedGrades) {
            gradeByEnrollment.put(g.enrollmentId(), g);
        }

        Map<UUID, Map<UUID, BigDecimal>> scoresByEnrollment = new HashMap<>();
        for (AssessmentScore s : publishedScores) {
            scoresByEnrollment.computeIfAbsent(s.enrollmentId(), k -> new HashMap<>()).put(s.assessmentId(), s.score());
        }

        Map<UUID, List<Assessment>> assessmentsByOffering = new HashMap<>();
        Map<UUID, List<StudentCourseGradeResponse>> coursesBySemester = new LinkedHashMap<>();
        Map<UUID, String> semesterNames = new LinkedHashMap<>();

        int totalEnrolledCredits = 0;
        int totalGradedCredits = 0;
        int totalEarnedCredits = 0;
        BigDecimal totalWeightedPoints = BigDecimal.ZERO;

        for (StudentEnrollmentRow enr : enrollments) {
            totalEnrolledCredits += enr.credits();
            semesterNames.putIfAbsent(enr.semesterId(), enr.semesterName());

            CourseGrade grade = gradeByEnrollment.get(enr.enrollmentId());
            boolean isPublished = grade != null && "PUBLISHED".equals(grade.status()) && grade.finalScore() != null;

            List<StudentAssessmentScoreResponse> assessmentBreakdown = List.of();
            if (isPublished) {
                List<Assessment> offeringAssessments = assessmentsByOffering.computeIfAbsent(
                        enr.offeringId(), repository::assessmentsForOffering);
                Map<UUID, BigDecimal> enrScores = scoresByEnrollment.getOrDefault(enr.enrollmentId(), Map.of());
                assessmentBreakdown = offeringAssessments.stream()
                        .map(a -> new StudentAssessmentScoreResponse(
                                a.id(),
                                a.title(),
                                a.weightPercent(),
                                enrScores.get(a.id())))
                        .toList();

                totalGradedCredits += enr.credits();
                if (Boolean.TRUE.equals(grade.passed())) {
                    totalEarnedCredits += enr.credits();
                }
                totalWeightedPoints = totalWeightedPoints.add(
                        grade.finalScore().multiply(BigDecimal.valueOf(enr.credits())));
            }

            StudentCourseGradeResponse courseDto = new StudentCourseGradeResponse(
                    enr.enrollmentId(),
                    enr.offeringId(),
                    enr.courseCode(),
                    enr.courseTitle(),
                    enr.sectionCode(),
                    enr.semesterId().toString(),
                    enr.semesterName(),
                    enr.credits(),
                    enr.enrollmentStatus(),
                    isPublished ? "PUBLISHED" : "PENDING",
                    isPublished ? grade.finalScore() : null,
                    isPublished ? grade.passed() : null,
                    isPublished ? grade.note() : null,
                    isPublished ? grade.publishedAt() : null,
                    assessmentBreakdown);

            coursesBySemester.computeIfAbsent(enr.semesterId(), k -> new ArrayList<>()).add(courseDto);
        }

        List<TranscriptTermSummary> terms = new ArrayList<>();
        for (Map.Entry<UUID, List<StudentCourseGradeResponse>> entry : coursesBySemester.entrySet()) {
            UUID semesterId = entry.getKey();
            List<StudentCourseGradeResponse> courses = entry.getValue();
            int termTotalCredits = 0;
            int termGradedCredits = 0;
            int termEarnedCredits = 0;
            BigDecimal termWeightedPoints = BigDecimal.ZERO;
            for (StudentCourseGradeResponse c : courses) {
                termTotalCredits += c.credits();
                if ("PUBLISHED".equals(c.gradeStatus()) && c.finalScore() != null) {
                    termGradedCredits += c.credits();
                    if (Boolean.TRUE.equals(c.passed())) {
                        termEarnedCredits += c.credits();
                    }
                    termWeightedPoints = termWeightedPoints.add(
                            c.finalScore().multiply(BigDecimal.valueOf(c.credits())));
                }
            }
            BigDecimal termAverage = termGradedCredits > 0
                    ? termWeightedPoints.divide(BigDecimal.valueOf(termGradedCredits), 2, RoundingMode.HALF_UP)
                    : null;
            terms.add(new TranscriptTermSummary(
                    semesterId,
                    semesterNames.get(semesterId),
                    termTotalCredits,
                    termGradedCredits,
                    termEarnedCredits,
                    termAverage,
                    courses));
        }

        BigDecimal cumulativeAverage = totalGradedCredits > 0
                ? totalWeightedPoints.divide(BigDecimal.valueOf(totalGradedCredits), 2, RoundingMode.HALF_UP)
                : null;

        return new StudentTranscriptResponse(
                totalEnrolledCredits,
                totalGradedCredits,
                totalEarnedCredits,
                cumulativeAverage,
                terms);
    }

    private OfferingDetails requireAuthorizedOffering(UUID offeringId, UUID actorId, boolean canOverride) {
        OfferingDetails offering = offerings.findOffering(offeringId);
        if (offering == null || !teaching.isActiveOffering(offeringId)) {
            throw error(HttpStatus.NOT_FOUND, "OFFERING_NOT_FOUND", "The course offering was not found.");
        }
        if (!canOverride && !teaching.isAssignedProfessor(offeringId, actorId)) {
            throw error(HttpStatus.FORBIDDEN, "PROFESSOR_NOT_ASSIGNED", "You are not assigned to this course offering.");
        }
        return offering;
    }

    private void recomputeDraftCourseGrades(UUID offeringId, UUID actorId, Instant now) {
        List<Assessment> assessments = repository.assessmentsForOffering(offeringId);
        Map<UUID, Map<UUID, BigDecimal>> scoresByEnrollment = new HashMap<>();
        for (AssessmentScore s : repository.scoresForOffering(offeringId)) {
            scoresByEnrollment.computeIfAbsent(s.enrollmentId(), k -> new HashMap<>()).put(s.assessmentId(), s.score());
        }
        for (CourseGrade g : repository.gradesForOffering(offeringId)) {
            if ("PUBLISHED".equals(g.status())) {
                continue;
            }
            Map<UUID, BigDecimal> enrScores = scoresByEnrollment.getOrDefault(g.enrollmentId(), Map.of());
            BigDecimal finalScore = computeWeightedScore(assessments, enrScores);
            Boolean passed = finalScore != null ? finalScore.compareTo(PASSING_THRESHOLD) >= 0 : null;
            repository.saveDraftCourseGrade(
                    g.id(), g.enrollmentId(), offeringId, g.studentUserId(), finalScore, passed, g.note(), actorId, now);
        }
    }

    private static boolean hasAllAssessmentScores(List<Assessment> assessments, Map<UUID, BigDecimal> scores) {
        if (assessments.isEmpty()) {
            return false;
        }
        for (Assessment a : assessments) {
            if (!scores.containsKey(a.id())) {
                return false;
            }
        }
        return true;
    }

    private static BigDecimal computeWeightedScore(List<Assessment> assessments, Map<UUID, BigDecimal> scores) {
        if (assessments.isEmpty()) {
            return null;
        }
        int totalWeight = assessments.stream().mapToInt(Assessment::weightPercent).sum();
        if (totalWeight != 100 || !hasAllAssessmentScores(assessments, scores)) {
            return null;
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (Assessment a : assessments) {
            BigDecimal score = scores.get(a.id());
            sum = sum.add(score.multiply(BigDecimal.valueOf(a.weightPercent())));
        }
        return sum.divide(HUNDRED, 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal normalizeScore(BigDecimal score) {
        if (score == null || score.compareTo(BigDecimal.ZERO) < 0 || score.compareTo(MAX_SCORE) > 0) {
            throw error(HttpStatus.UNPROCESSABLE_CONTENT, "INVALID_SCORE_RANGE", "Scores must be between 0.00 and 20.00.");
        }
        return score.setScale(2, RoundingMode.HALF_UP);
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static GradingException error(HttpStatus status, String code, String detail) {
        return new GradingException(status, code, detail);
    }
}
