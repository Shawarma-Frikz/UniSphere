package com.unisphere.grading.infrastructure;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import com.unisphere.grading.domain.GradingModels.*;

@Repository
public class GradingRepository {
    private final JdbcTemplate jdbc;

    public GradingRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Assessment> assessmentsForOffering(UUID offeringId) {
        return jdbc.query(
                "SELECT id, offering_id, title, weight_percent, position, updated_at FROM academic_assessments WHERE offering_id = ? ORDER BY position, created_at, id",
                assessmentMapper(),
                offeringId);
    }

    public boolean hasPublishedGradesForOffering(UUID offeringId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM academic_course_grades WHERE offering_id = ? AND status = 'PUBLISHED')",
                Boolean.class,
                offeringId));
    }

    public void deleteAssessmentsNotIn(UUID offeringId, List<UUID> keepIds) {
        if (keepIds.isEmpty()) {
            jdbc.update("DELETE FROM academic_assessments WHERE offering_id = ?", offeringId);
            return;
        }
        String placeholders = String.join(",", java.util.Collections.nCopies(keepIds.size(), "?"));
        Object[] args = new Object[keepIds.size() + 1];
        args[0] = offeringId;
        for (int i = 0; i < keepIds.size(); i++) {
            args[i + 1] = keepIds.get(i);
        }
        jdbc.update("DELETE FROM academic_assessments WHERE offering_id = ? AND id NOT IN (" + placeholders + ")", args);
    }

    public void upsertAssessment(UUID id, UUID offeringId, String title, int weightPercent, int position, UUID actorId, Instant now) {
        int updated = jdbc.update(
                "UPDATE academic_assessments SET title = ?, weight_percent = ?, position = ?, updated_at = ?, version = version + 1 WHERE id = ? AND offering_id = ?",
                title, weightPercent, position, Timestamp.from(now), id, offeringId);
        if (updated == 0) {
            jdbc.update(
                    "INSERT INTO academic_assessments(id, offering_id, title, weight_percent, position, created_by_user_id, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)",
                    id, offeringId, title, weightPercent, position, actorId, Timestamp.from(now), Timestamp.from(now));
        }
    }

    public List<OfferingEnrollmentRow> offeringEnrollments(UUID offeringId) {
        return jdbc.query(
                "SELECT e.id, e.student_user_id, u.display_name, e.status FROM academic_enrollments e JOIN identity_users u ON u.id = e.student_user_id WHERE e.offering_id = ? ORDER BY u.display_name, e.id",
                (r, n) -> new OfferingEnrollmentRow(
                        r.getObject("id", UUID.class),
                        r.getObject("student_user_id", UUID.class),
                        r.getString("display_name"),
                        r.getString("status")),
                offeringId);
    }

    public List<StudentEnrollmentRow> studentEnrollments(UUID studentUserId) {
        return jdbc.query(
                "SELECT id, offering_id, course_id, semester_id, course_code, course_title, section_code, semester_name, credits, status, enrolled_at FROM academic_enrollments WHERE student_user_id = ? ORDER BY enrolled_at DESC, id",
                (r, n) -> new StudentEnrollmentRow(
                        r.getObject("id", UUID.class),
                        r.getObject("offering_id", UUID.class),
                        r.getObject("course_id", UUID.class),
                        r.getObject("semester_id", UUID.class),
                        r.getString("course_code"),
                        r.getString("course_title"),
                        r.getString("section_code"),
                        r.getString("semester_name"),
                        r.getInt("credits"),
                        r.getString("status"),
                        instant(r.getTimestamp("enrolled_at"))),
                studentUserId);
    }

    public List<AssessmentScore> scoresForOffering(UUID offeringId) {
        return jdbc.query(
                "SELECT s.id, s.assessment_id, s.enrollment_id, s.score, s.updated_at FROM academic_assessment_scores s JOIN academic_assessments a ON a.id = s.assessment_id WHERE a.offering_id = ?",
                scoreMapper(),
                offeringId);
    }

    public List<AssessmentScore> scoresForStudentPublished(UUID studentUserId) {
        return jdbc.query(
                "SELECT s.id, s.assessment_id, s.enrollment_id, s.score, s.updated_at FROM academic_assessment_scores s JOIN academic_course_grades g ON g.enrollment_id = s.enrollment_id WHERE g.student_user_id = ? AND g.status = 'PUBLISHED'",
                scoreMapper(),
                studentUserId);
    }

    public void upsertAssessmentScore(UUID id, UUID assessmentId, UUID enrollmentId, BigDecimal score, UUID actorId, Instant now) {
        int updated = jdbc.update(
                "UPDATE academic_assessment_scores SET score = ?, entered_by_user_id = ?, updated_at = ?, version = version + 1 WHERE assessment_id = ? AND enrollment_id = ?",
                score, actorId, Timestamp.from(now), assessmentId, enrollmentId);
        if (updated == 0) {
            jdbc.update(
                    "INSERT INTO academic_assessment_scores(id, assessment_id, enrollment_id, score, entered_by_user_id, created_at, updated_at) VALUES(?,?,?,?,?,?,?)",
                    id, assessmentId, enrollmentId, score, actorId, Timestamp.from(now), Timestamp.from(now));
        }
    }

    public List<CourseGrade> gradesForOffering(UUID offeringId) {
        return jdbc.query(
                "SELECT * FROM academic_course_grades WHERE offering_id = ?",
                gradeMapper(),
                offeringId);
    }

    public CourseGrade gradeForEnrollment(UUID enrollmentId) {
        return jdbc.query(
                "SELECT * FROM academic_course_grades WHERE enrollment_id = ?",
                gradeMapper(),
                enrollmentId).stream().findFirst().orElse(null);
    }

    public List<CourseGrade> publishedGradesForStudent(UUID studentUserId) {
        return jdbc.query(
                "SELECT * FROM academic_course_grades WHERE student_user_id = ? AND status = 'PUBLISHED'",
                gradeMapper(),
                studentUserId);
    }

    public void saveDraftCourseGrade(UUID id, UUID enrollmentId, UUID offeringId, UUID studentUserId, BigDecimal finalScore, Boolean passed, String note, UUID actorId, Instant now) {
        int updated = jdbc.update(
                "UPDATE academic_course_grades SET final_score = ?, passed = ?, note = ?, updated_by_user_id = ?, updated_at = ?, version = version + 1 WHERE enrollment_id = ?",
                finalScore, passed, note, actorId, Timestamp.from(now), enrollmentId);
        if (updated == 0) {
            jdbc.update(
                    "INSERT INTO academic_course_grades(id, enrollment_id, offering_id, student_user_id, final_score, passed, status, note, updated_by_user_id, created_at, updated_at) VALUES(?,?,?,?,?,?,'DRAFT',?,?,?,?)",
                    id, enrollmentId, offeringId, studentUserId, finalScore, passed, note, actorId, Timestamp.from(now), Timestamp.from(now));
        }
    }

    public void publishCourseGrade(UUID id, UUID enrollmentId, UUID offeringId, UUID studentUserId, BigDecimal finalScore, boolean passed, String note, UUID actorId, Instant now) {
        int updated = jdbc.update(
                "UPDATE academic_course_grades SET final_score = ?, passed = ?, status = 'PUBLISHED', note = ?, updated_by_user_id = ?, published_by_user_id = ?, published_at = ?, updated_at = ?, version = version + 1 WHERE enrollment_id = ?",
                finalScore, passed, note, actorId, actorId, Timestamp.from(now), Timestamp.from(now), enrollmentId);
        if (updated == 0) {
            jdbc.update(
                    "INSERT INTO academic_course_grades(id, enrollment_id, offering_id, student_user_id, final_score, passed, status, note, updated_by_user_id, published_by_user_id, published_at, created_at, updated_at) VALUES(?,?,?,?,?,?,'PUBLISHED',?,?,?,?,?,?)",
                    id, enrollmentId, offeringId, studentUserId, finalScore, passed, note, actorId, actorId, Timestamp.from(now), Timestamp.from(now), Timestamp.from(now));
        }
    }

    public void unlockCourseGrade(UUID enrollmentId, UUID adminId, Instant now) {
        jdbc.update(
                "UPDATE academic_course_grades SET status = 'DRAFT', unlocked_by_user_id = ?, unlocked_at = ?, updated_by_user_id = ?, updated_at = ?, version = version + 1 WHERE enrollment_id = ? AND status = 'PUBLISHED'",
                adminId, Timestamp.from(now), adminId, Timestamp.from(now), enrollmentId);
    }

    private static RowMapper<Assessment> assessmentMapper() {
        return (r, n) -> new Assessment(
                r.getObject("id", UUID.class),
                r.getObject("offering_id", UUID.class),
                r.getString("title"),
                r.getInt("weight_percent"),
                r.getInt("position"),
                instant(r.getTimestamp("updated_at")));
    }

    private static RowMapper<AssessmentScore> scoreMapper() {
        return (r, n) -> new AssessmentScore(
                r.getObject("id", UUID.class),
                r.getObject("assessment_id", UUID.class),
                r.getObject("enrollment_id", UUID.class),
                r.getBigDecimal("score"),
                instant(r.getTimestamp("updated_at")));
    }

    private static RowMapper<CourseGrade> gradeMapper() {
        return (r, n) -> new CourseGrade(
                r.getObject("id", UUID.class),
                r.getObject("enrollment_id", UUID.class),
                r.getObject("offering_id", UUID.class),
                r.getObject("student_user_id", UUID.class),
                r.getBigDecimal("final_score"),
                r.getObject("passed", Boolean.class),
                r.getString("status"),
                r.getString("note"),
                r.getObject("updated_by_user_id", UUID.class),
                r.getObject("published_by_user_id", UUID.class),
                instant(r.getTimestamp("published_at")),
                r.getObject("unlocked_by_user_id", UUID.class),
                instant(r.getTimestamp("unlocked_at")),
                instant(r.getTimestamp("updated_at")));
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }
}
