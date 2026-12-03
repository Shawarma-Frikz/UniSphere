package com.unisphere;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
            "security.jwt.secret=phase-eight-grading-test-secret-at-least-32-bytes",
            "spring.datasource.url=jdbc:h2:mem:unisphere_grading;DB_CLOSE_DELAY=-1",
            "spring.datasource.driver-class-name=org.h2.Driver",
            "spring.datasource.username=sa",
            "spring.datasource.password=",
            "spring.jpa.hibernate.ddl-auto=none",
            "management.health.mail.enabled=false"
        })
@AutoConfigureMockMvc
class GradingIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;

    UUID faculty, department, semester, courseA, offeringA, professorA, professorB, studentA, studentB, admin, enrollmentA;

    @BeforeEach
    void setup() {
        jdbc.update("DELETE FROM academic_assessment_scores");
        jdbc.update("DELETE FROM academic_course_grades");
        jdbc.update("DELETE FROM academic_assessments");
        jdbc.update("DELETE FROM academic_attendance_records");
        jdbc.update("DELETE FROM academic_reservations");
        jdbc.update("DELETE FROM academic_class_sessions");
        jdbc.update("DELETE FROM academic_resources");
        jdbc.update("DELETE FROM academic_enrollment_confirmations");
        jdbc.update("DELETE FROM academic_enrollments");
        jdbc.update("DELETE FROM academic_registration_windows");
        jdbc.update("DELETE FROM academic_teaching_assignments");
        jdbc.update("DELETE FROM academic_course_offerings");
        jdbc.update("DELETE FROM academic_course_prerequisites");
        jdbc.update("DELETE FROM academic_courses");
        jdbc.update("DELETE FROM academic_semesters");
        jdbc.update("DELETE FROM academic_years");
        jdbc.update("DELETE FROM academic_departments");
        jdbc.update("DELETE FROM academic_faculties");

        faculty = UUID.randomUUID();
        department = UUID.randomUUID();
        semester = UUID.randomUUID();
        courseA = UUID.randomUUID();
        offeringA = UUID.randomUUID();
        professorA = addUser("PROFESSOR");
        professorB = addUser("PROFESSOR");
        studentA = addUser("STUDENT");
        studentB = addUser("STUDENT");
        admin = addUser("ADMIN");

        jdbc.update("INSERT INTO academic_faculties(id,code,name,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", faculty, "SCI", "Science");
        jdbc.update("INSERT INTO academic_departments(id,faculty_id,code,name,created_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", department, faculty, "CS", "Computing");
        UUID year = UUID.randomUUID();
        jdbc.update("INSERT INTO academic_years(id,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", year, "2026");
        jdbc.update("INSERT INTO academic_semesters(id,academic_year_id,code,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,?,'Fall 2026',DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", semester, year, "FALL");
        jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,credits,created_at,updated_at) VALUES(?,?,?,?,3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", courseA, department, "CS301", "Distributed Systems");
        jdbc.update("INSERT INTO academic_course_offerings(id,course_id,semester_id,section_code,capacity,created_at,updated_at) VALUES(?,?,?,'A',30,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", offeringA, courseA, semester);
        jdbc.update("INSERT INTO academic_teaching_assignments(id,offering_id,professor_user_id,assigned_at) VALUES(?,?,?,CURRENT_TIMESTAMP)", UUID.randomUUID(), offeringA, professorA);

        enrollmentA = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO academic_enrollments(id,student_user_id,offering_id,course_id,semester_id,course_code,course_title,section_code,semester_name,credits,status,enrolled_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,3,'ENROLLED',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
                enrollmentA, studentA, offeringA, courseA, semester, "CS301", "Distributed Systems", "A", "Fall 2026");
    }

    @Test
    void enforcesProfessorAssignmentAndDraftVisibilityUntilPublishedThenLocks() throws Exception {
        // Unassigned professor cannot view or edit offeringA gradebook
        mvc.perform(get("/api/v1/professor/offerings/" + offeringA + "/grades")
                        .with(user(professorB.toString()).roles("PROFESSOR")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PROFESSOR_NOT_ASSIGNED"));

        // Student cannot access professor gradebook
        mvc.perform(get("/api/v1/professor/offerings/" + offeringA + "/grades")
                        .with(user(studentA.toString()).roles("STUDENT")))
                .andExpect(status().isForbidden());

        // Assigned professor saves weighted assessments (40% + 60% = 100%)
        MvcResult assessResult = mvc.perform(put("/api/v1/professor/offerings/" + offeringA + "/assessments")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assessments\":[{\"title\":\"Midterm\",\"weightPercent\":40},{\"title\":\"Final Exam\",\"weightPercent\":60}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalWeightPercent").value(100))
                .andReturn();

        JsonNode gb = objectMapper.readTree(assessResult.getResponse().getContentAsString());
        String midtermId = gb.get("assessments").get(0).get("id").asString();
        String finalId = gb.get("assessments").get(1).get("id").asString();

        // Assigned professor saves draft scores (14.00 * 0.4 + 16.00 * 0.6 = 15.20)
        mvc.perform(put("/api/v1/professor/offerings/" + offeringA + "/grades")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"grades\":[{\"enrollmentId\":\"" + enrollmentA + "\",\"scores\":[{\"assessmentId\":\"" + midtermId + "\",\"score\":14.00},{\"assessmentId\":\"" + finalId + "\",\"score\":16.00}],\"note\":\"Good progress\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].gradeStatus").value("DRAFT"))
                .andExpect(jsonPath("$.students[0].finalScore").value(15.2));

        // Draft grades must NOT be visible to studentA
        mvc.perform(get("/api/v1/grades/me")
                        .with(user(studentA.toString()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cumulativeAverage").doesNotExist())
                .andExpect(jsonPath("$.terms[0].courses[0].gradeStatus").value("PENDING"))
                .andExpect(jsonPath("$.terms[0].courses[0].finalScore").doesNotExist());

        // Publish grades
        mvc.perform(post("/api/v1/professor/offerings/" + offeringA + "/grades/publish")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].gradeStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.students[0].passed").value(true));

        // StudentA now sees published grade & transcript average; studentB sees empty terms
        mvc.perform(get("/api/v1/grades/me")
                        .with(user(studentA.toString()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cumulativeAverage").value(15.2))
                .andExpect(jsonPath("$.totalEarnedCredits").value(3))
                .andExpect(jsonPath("$.terms[0].courses[0].gradeStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.terms[0].courses[0].finalScore").value(15.2))
                .andExpect(jsonPath("$.terms[0].courses[0].assessments.length()").value(2));

        mvc.perform(get("/api/v1/grades/me")
                        .with(user(studentB.toString()).roles("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEnrolledCredits").value(0))
                .andExpect(jsonPath("$.terms.length()").value(0));

        // Professor cannot edit after publishing
        mvc.perform(put("/api/v1/professor/offerings/" + offeringA + "/grades")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"grades\":[{\"enrollmentId\":\"" + enrollmentA + "\",\"scores\":[{\"assessmentId\":\"" + midtermId + "\",\"score\":18.00}]}]}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GRADE_LOCKED"));

        // Admin with GRADE_MANAGE unlocks grade back to DRAFT
        mvc.perform(post("/api/v1/admin/offerings/" + offeringA + "/enrollments/" + enrollmentA + "/grade-unlock")
                        .with(user(admin.toString()).authorities(
                                new SimpleGrantedAuthority("ROLE_ADMIN"),
                                new SimpleGrantedAuthority("GRADE_MANAGE")))
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].gradeStatus").value("DRAFT"));
    }

    @Test
    void validatesWeightTotalsAndScoreBounds() throws Exception {
        mvc.perform(put("/api/v1/professor/offerings/" + offeringA + "/assessments")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assessments\":[{\"title\":\"Midterm\",\"weightPercent\":60},{\"title\":\"Final\",\"weightPercent\":50}]}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("INVALID_ASSESSMENT_WEIGHTS"));

        mvc.perform(put("/api/v1/professor/offerings/" + offeringA + "/assessments")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assessments\":[{\"title\":\"Midterm\",\"weightPercent\":50}]}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/professor/offerings/" + offeringA + "/grades/publish")
                        .with(user(professorA.toString()).roles("PROFESSOR"))
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("INVALID_ASSESSMENT_WEIGHTS"));
    }

    private UUID addUser(String role) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        jdbc.update("INSERT INTO identity_users(id,email,display_name,password_hash,status,email_verified_at,password_changed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
                id, role.toLowerCase() + "-" + id + "@gmail.com", role + " User", "unused", "ACTIVE", now, now, now, now);
        jdbc.update("INSERT INTO identity_user_roles(user_id,role_name,assigned_at) VALUES(?,?,?)", id, role, now);
        return id;
    }
}
