package com.unisphere;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.UUID;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import com.unisphere.enrollment.application.EnrollmentException;
import com.unisphere.enrollment.application.EnrollmentService;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.MOCK,properties={
    "security.jwt.secret=phase-four-enrollment-test-secret-at-least-32-bytes",
    "spring.datasource.url=jdbc:h2:mem:unisphere_enrollment;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver","spring.datasource.username=sa","spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=none","management.health.mail.enabled=false"
})
@AutoConfigureMockMvc
class EnrollmentIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EnrollmentService service;
    UUID faculty,department,semester,course,offering,student,studentTwo;

    @BeforeEach void setup(){
        jdbc.update("DELETE FROM academic_enrollment_confirmations");jdbc.update("DELETE FROM academic_enrollments");jdbc.update("DELETE FROM academic_registration_windows");
        jdbc.update("UPDATE academic_course_offerings SET seats_taken=0");jdbc.update("DELETE FROM academic_teaching_assignments");jdbc.update("DELETE FROM academic_course_offerings");jdbc.update("DELETE FROM academic_course_prerequisites");jdbc.update("DELETE FROM academic_courses");jdbc.update("DELETE FROM academic_semesters");jdbc.update("DELETE FROM academic_years");jdbc.update("DELETE FROM academic_departments");jdbc.update("DELETE FROM academic_faculties");
        faculty=UUID.randomUUID();department=UUID.randomUUID();semester=UUID.randomUUID();course=UUID.randomUUID();offering=UUID.randomUUID();student=addStudent("student");studentTwo=addStudent("student2");
        jdbc.update("INSERT INTO academic_faculties(id,code,name,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",faculty,"SCI","Science");
        jdbc.update("INSERT INTO academic_departments(id,faculty_id,code,name,created_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",department,faculty,"CS","Computing");
        UUID year=UUID.randomUUID();jdbc.update("INSERT INTO academic_years(id,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",year,"2026");
        jdbc.update("INSERT INTO academic_semesters(id,academic_year_id,code,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,?,'Fall',DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",semester,year,"FALL");
        jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,credits,created_at,updated_at) VALUES(?,?,?,'Intro to CS',3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",course,department,"CS101");
        jdbc.update("INSERT INTO academic_course_offerings(id,course_id,semester_id,section_code,capacity,created_at,updated_at) VALUES(?,?,?,'A',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",offering,course,semester);
        openWindow(18);
    }

    @Test void studentsSeeOnlyEligibleOpenOfferingsAndMustAuthenticateAsStudent() throws Exception {
        mvc.perform(get("/api/v1/enrollments/eligible-offerings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/enrollments/eligible-offerings").with(user("professor").roles("PROFESSOR")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/enrollments/eligible-offerings").with(user(student.toString()).roles("STUDENT")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].courseCode").value("CS101"));
    }

    @Test void studentCanEnrollAndGetsPrivateReceiptAndConfirmation() throws Exception {
        MvcResult result=mvc.perform(post("/api/v1/enrollments").with(user(student.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"offeringId\":\""+offering+"\"}"))
                .andExpect(status().isCreated()).andExpect(header().exists("Location")).andExpect(jsonPath("$.courseCode").value("CS101")).andReturn();
        String path=result.getResponse().getHeader("Location");String id=path.substring(path.lastIndexOf('/')+1);
        mvc.perform(get("/api/v1/enrollments/me").with(user(student.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/enrollments/notifications/me").with(user(student.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.content[0].message").value(org.hamcrest.Matchers.containsString("CS101")));
        mvc.perform(get("/api/v1/enrollments/"+id).with(user(studentTwo.toString()).roles("STUDENT"))).andExpect(status().isNotFound());
        assertEquals(1,jdbc.queryForObject("SELECT seats_taken FROM academic_course_offerings WHERE id=?",Integer.class,offering));
    }

    @Test void rejectsStudentsWhoHaveNotCompletedPrerequisites() throws Exception {
        UUID pre=UUID.randomUUID();jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,credits,created_at,updated_at) VALUES(?,?,?,'Prerequisite',3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",pre,department,"CS000");jdbc.update("INSERT INTO academic_course_prerequisites(course_id,prerequisite_course_id) VALUES(?,?)",course,pre);
        assertProblem(student,offering,"PREREQUISITES_NOT_MET",422);
    }

    @Test void rejectsDuplicateCourseEnrollmentEvenAcrossSections() throws Exception {service.enroll(student,offering);assertProblem(student,offering,"DUPLICATE_ENROLLMENT",409);}

    @Test void rejectsWhenOfferingHasNoRemainingSeats() throws Exception {service.enroll(student,offering);assertProblem(studentTwo,offering,"OFFERING_FULL",409);}

    @Test void closedRegistrationWindowHidesOfferingsAndRejectsEnrollment() throws Exception {
        jdbc.update("UPDATE academic_registration_windows SET opens_at=?,closes_at=? WHERE semester_id=?",Instant.now().minusSeconds(7200),Instant.now().minusSeconds(3600),semester);
        mvc.perform(get("/api/v1/enrollments/eligible-offerings").with(user(student.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        assertProblem(student,offering,"REGISTRATION_CLOSED",409);
    }

    @Test void rejectsEnrollmentThatWouldExceedSemesterCreditLimit() throws Exception {
        openWindow(2);UUID priorCourse=UUID.randomUUID(),priorOffering=UUID.randomUUID();
        jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,credits,created_at,updated_at) VALUES(?,?,?,'Previous',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",priorCourse,department,"CS000");
        jdbc.update("INSERT INTO academic_course_offerings(id,course_id,semester_id,section_code,capacity,created_at,updated_at) VALUES(?,?,?,'P',4,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",priorOffering,priorCourse,semester);
        jdbc.update("INSERT INTO academic_enrollments(id,student_user_id,offering_id,course_id,semester_id,course_code,course_title,section_code,semester_name,credits,status,enrolled_at,created_at,updated_at) VALUES(?,?,?,?,?,'CS000','Previous','P','Fall',1,'COMPLETED',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",UUID.randomUUID(),student,priorOffering,priorCourse,semester);
        assertProblem(student,offering,"CREDIT_LIMIT_EXCEEDED",422);
    }

    @Test void concurrentRequestsCannotOversellLastSeat() throws Exception {
        CountDownLatch ready=new CountDownLatch(2),start=new CountDownLatch(1);AtomicInteger successes=new AtomicInteger(),full=new AtomicInteger();var pool=Executors.newFixedThreadPool(2);
        try {for(UUID id:List.of(student,studentTwo))pool.submit(()->{ready.countDown();try{start.await();service.enroll(id,offering);successes.incrementAndGet();}catch(EnrollmentException ex){if(ex.code().equals("OFFERING_FULL"))full.incrementAndGet();else throw ex;}catch(InterruptedException ex){Thread.currentThread().interrupt();}});
            assertTrue(ready.await(5,TimeUnit.SECONDS));start.countDown();pool.shutdown();assertTrue(pool.awaitTermination(15,TimeUnit.SECONDS));
        } finally {pool.shutdownNow();}
        assertEquals(1,successes.get());assertEquals(1,full.get());assertEquals(1,jdbc.queryForObject("SELECT seats_taken FROM academic_course_offerings WHERE id=?",Integer.class,offering));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM academic_enrollments WHERE offering_id=?",Integer.class,offering));
    }

    @Test void administratorsControlRegistrationWindowsByPermission() throws Exception {
        mvc.perform(post("/api/v1/admin/enrollment-windows").with(user("admin").roles("ADMIN")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"semesterId\":\""+UUID.randomUUID()+"\",\"opensAt\":\"2026-01-01T00:00:00Z\",\"closesAt\":\"2026-02-01T00:00:00Z\",\"maxCreditsPerStudent\":18}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/enrollment-windows").with(user("admin").authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"),new org.springframework.security.core.authority.SimpleGrantedAuthority("ENROLLMENT_WINDOW_MANAGE"))).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"semesterId\":\""+UUID.randomUUID()+"\",\"opensAt\":\"2026-02-01T00:00:00Z\",\"closesAt\":\"2026-01-01T00:00:00Z\",\"maxCreditsPerStudent\":18}"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("INVALID_REGISTRATION_WINDOW"));
        jdbc.update("DELETE FROM academic_registration_windows WHERE semester_id=?",semester);
        Instant opens=Instant.now().minusSeconds(60),closes=Instant.now().plusSeconds(3600);
        MvcResult created=mvc.perform(post("/api/v1/admin/enrollment-windows").with(user("admin").authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"),new org.springframework.security.core.authority.SimpleGrantedAuthority("ENROLLMENT_WINDOW_MANAGE"))).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"semesterId\":\""+semester+"\",\"opensAt\":\""+opens+"\",\"closesAt\":\""+closes+"\",\"maxCreditsPerStudent\":18}"))
                .andExpect(status().isCreated()).andExpect(header().exists("Location")).andReturn();
        String windowId=created.getResponse().getHeader("Location").substring(created.getResponse().getHeader("Location").lastIndexOf('/')+1);
        mvc.perform(delete("/api/v1/admin/enrollment-windows/"+windowId).with(user("admin").authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"),new org.springframework.security.core.authority.SimpleGrantedAuthority("ENROLLMENT_WINDOW_MANAGE"))).with(csrf())).andExpect(status().isNoContent());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM academic_registration_windows WHERE id=? AND cancelled_at IS NOT NULL",Integer.class,UUID.fromString(windowId)));
    }

    private UUID addStudent(String suffix){UUID id=UUID.randomUUID();Instant now=Instant.now();jdbc.update("INSERT INTO identity_users(id,email,display_name,password_hash,status,email_verified_at,password_changed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",id,suffix+"-"+id+"@gmail.com",suffix,"unused","ACTIVE",now,now,now,now);jdbc.update("INSERT INTO identity_user_roles(user_id,role_name,assigned_at) VALUES(?,?,?)",id,"STUDENT",now);return id;}
    private void openWindow(int credits){jdbc.update("DELETE FROM academic_registration_windows WHERE semester_id=?",semester);jdbc.update("INSERT INTO academic_registration_windows(id,semester_id,opens_at,closes_at,max_credits_per_student,created_at,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",UUID.randomUUID(),semester,Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),credits);}
    private void assertProblem(UUID studentId,UUID offeringId,String code,int expectedStatus)throws Exception{MvcResult result=mvc.perform(post("/api/v1/enrollments").with(user(studentId.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"offeringId\":\""+offeringId+"\"}" )).andReturn();assertEquals(expectedStatus,result.getResponse().getStatus(),result.getResponse().getContentAsString());assertTrue(result.getResponse().getContentAsString().contains("\"code\":\""+code+"\""),result.getResponse().getContentAsString());}
}
