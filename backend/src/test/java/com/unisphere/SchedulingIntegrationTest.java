package com.unisphere;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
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
import com.unisphere.scheduling.api.SchedulingDtos.*;
import com.unisphere.scheduling.application.SchedulingException;
import com.unisphere.scheduling.application.SchedulingService;
import com.unisphere.scheduling.domain.SchedulingModels.Session;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.MOCK,properties={
    "security.jwt.secret=phase-five-scheduling-test-secret-at-least-32-bytes",
    "spring.datasource.url=jdbc:h2:mem:unisphere_scheduling;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver","spring.datasource.username=sa","spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=none","management.health.mail.enabled=false"
})
@AutoConfigureMockMvc
class SchedulingIntegrationTest {
    @Autowired MockMvc mvc;@Autowired JdbcTemplate jdbc;@Autowired SchedulingService service;
    UUID faculty,department,semester,courseA,courseB,offeringA,offeringB,professorA,professorB,studentA,studentB,admin,roomA,roomB,equipment;

    @BeforeEach void setup(){
        jdbc.update("DELETE FROM academic_attendance_records");jdbc.update("DELETE FROM academic_reservations");jdbc.update("DELETE FROM academic_schedule_breaks");jdbc.update("DELETE FROM academic_class_sessions");jdbc.update("DELETE FROM academic_schedule_series");jdbc.update("DELETE FROM academic_resources");
        jdbc.update("DELETE FROM academic_enrollment_confirmations");jdbc.update("DELETE FROM academic_enrollments");jdbc.update("DELETE FROM academic_registration_windows");jdbc.update("UPDATE academic_course_offerings SET seats_taken=0");jdbc.update("DELETE FROM academic_teaching_assignments");jdbc.update("DELETE FROM academic_course_offerings");jdbc.update("DELETE FROM academic_course_prerequisites");jdbc.update("DELETE FROM academic_courses");jdbc.update("DELETE FROM academic_semesters");jdbc.update("DELETE FROM academic_years");jdbc.update("DELETE FROM academic_departments");jdbc.update("DELETE FROM academic_faculties");
        faculty=UUID.randomUUID();department=UUID.randomUUID();semester=UUID.randomUUID();courseA=UUID.randomUUID();courseB=UUID.randomUUID();offeringA=UUID.randomUUID();offeringB=UUID.randomUUID();
        professorA=addUser("PROFESSOR");professorB=addUser("PROFESSOR");studentA=addUser("STUDENT");studentB=addUser("STUDENT");admin=addUser("ADMIN");
        jdbc.update("INSERT INTO academic_faculties(id,code,name,created_at,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",faculty,"SCI","Science");
        jdbc.update("INSERT INTO academic_departments(id,faculty_id,code,name,created_at,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",department,faculty,"CS","Computing");
        UUID year=UUID.randomUUID();jdbc.update("INSERT INTO academic_years(id,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",year,"2026");
        jdbc.update("INSERT INTO academic_semesters(id,academic_year_id,code,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,?,'Fall',DATE '2026-01-01',DATE '2027-01-01',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",semester,year,"FALL");
        addCourse(courseA,"CS101","Foundations");addCourse(courseB,"CS201","Systems");addOffering(offeringA,courseA,"A");addOffering(offeringB,courseB,"B");
        jdbc.update("INSERT INTO academic_teaching_assignments(id,offering_id,professor_user_id,assigned_at) VALUES(?,?,?,CURRENT_TIMESTAMP)",UUID.randomUUID(),offeringA,professorA);
        jdbc.update("INSERT INTO academic_teaching_assignments(id,offering_id,professor_user_id,assigned_at) VALUES(?,?,?,CURRENT_TIMESTAMP)",UUID.randomUUID(),offeringB,professorA);
        jdbc.update("INSERT INTO academic_teaching_assignments(id,offering_id,professor_user_id,assigned_at) VALUES(?,?,?,CURRENT_TIMESTAMP)",UUID.randomUUID(),offeringB,professorB);
        addEnrollment(studentA,offeringA,courseA,"CS101","Foundations","A");addEnrollment(studentA,offeringB,courseB,"CS201","Systems","B");addEnrollment(studentB,offeringA,courseA,"CS101","Foundations","A");
        roomA=resource("ROOM","R101");roomB=resource("LAB","L201");equipment=resource("EQUIPMENT","CAM01");
    }

    @Test void rejectsRoomProfessorAndEnrolledStudentScheduleConflicts() {
        Instant start=future(),end=start.plusSeconds(3600);create(offeringA,roomA,professorA,start,end);
        SchedulingException room=assertThrows(SchedulingException.class,()->create(offeringB,roomA,professorB,start,end));assertEquals("ROOM_TIME_CONFLICT",room.code());
        SchedulingException prof=assertThrows(SchedulingException.class,()->create(offeringB,roomB,professorA,start,end));assertEquals("PROFESSOR_TIME_CONFLICT",prof.code());
    }

    @Test void rejectsStudentOverlapForDifferentRoomsAndProfessors() {
        Instant start=future(),end=start.plusSeconds(3600);create(offeringA,roomA,professorA,start,end);
        SchedulingException conflict=assertThrows(SchedulingException.class,()->create(offeringB,roomB,professorB,start,end));
        assertEquals("STUDENT_TIME_CONFLICT",conflict.code());
    }

    @Test void enforcesProfessorAssignmentAndShowsOnlyTheStudentsOwnEnrolledSessions() throws Exception {
        Instant start=future(),end=start.plusSeconds(3600);
        mvc.perform(post("/api/v1/sessions").with(user(professorB.toString()).roles("PROFESSOR")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(sessionJson(offeringA,roomA,null,start,end))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PROFESSOR_NOT_ASSIGNED"));
        create(offeringA,roomA,professorA,start,end);
        mvc.perform(get("/api/v1/timetable/me").with(user(studentB.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].courseCode").value("CS101"));
        mvc.perform(get("/api/v1/timetable/me")).andExpect(status().isUnauthorized());
    }

    @Test void attendanceIsLimitedToAssignedProfessorAndEnrolledStudents() throws Exception {
        Session session=create(offeringA,roomA,professorA,future(),future().plusSeconds(3600));
        String valid="{\"records\":[{\"studentId\":\""+studentB+"\",\"status\":\"PRESENT\",\"note\":\"On time\"}]}";
        mvc.perform(get("/api/v1/sessions/"+session.id()+"/roster").with(user(professorA.toString()).roles("PROFESSOR"))).andExpect(status().isOk()).andExpect(jsonPath("$[0].displayName").exists());
        mvc.perform(post("/api/v1/sessions/"+session.id()+"/attendance").with(user(professorB.toString()).roles("PROFESSOR")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/sessions/"+session.id()+"/attendance").with(user(professorA.toString()).roles("PROFESSOR")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(valid)).andExpect(status().isNoContent());
        String invalid="{\"records\":[{\"studentId\":\""+admin+"\",\"status\":\"ABSENT\"}]}";
        mvc.perform(post("/api/v1/sessions/"+session.id()+"/attendance").with(user(professorA.toString()).roles("PROFESSOR")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(invalid)).andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("STUDENT_NOT_ENROLLED"));
        mvc.perform(get("/api/v1/attendance/me").with(user(studentB.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/attendance/me").with(user(studentA.toString()).roles("STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void resourceReservationCanBeApprovedRejectedAndOnlyCancelledByItsOwner() throws Exception {
        Instant start=future(),end=start.plusSeconds(3600);
        MvcResult first=mvc.perform(post("/api/v1/reservations").with(user(studentA.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reservationJson(equipment,start,end)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("PENDING")).andReturn();UUID firstId=idFrom(first);
        mvc.perform(get("/api/v1/admin/reservations").with(user(studentA.toString()).authorities(()->"ROLE_STUDENT",()->"RESERVATION_REVIEW"))).andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/admin/reservations/"+firstId+"/decision").with(user(admin.toString()).authorities(()->"ROLE_ADMIN",()->"RESERVATION_REVIEW")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"APPROVE\",\"note\":\"Approved\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPROVED"));
        mvc.perform(post("/api/v1/reservations").with(user(studentB.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reservationJson(equipment,start,end))).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RESOURCE_TIME_CONFLICT"));
        mvc.perform(post("/api/v1/reservations/"+firstId+"/cancel").with(user(studentB.toString()).roles("STUDENT")).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/reservations/"+firstId+"/cancel").with(user(studentA.toString()).roles("STUDENT")).with(csrf())).andExpect(status().isNoContent());
        MvcResult second=mvc.perform(post("/api/v1/reservations").with(user(studentA.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reservationJson(equipment,end.plusSeconds(3600),end.plusSeconds(7200)))).andExpect(status().isCreated()).andReturn();UUID secondId=idFrom(second);
        mvc.perform(put("/api/v1/admin/reservations/"+secondId+"/decision").with(user(admin.toString()).authorities(()->"ROLE_ADMIN",()->"RESERVATION_REVIEW")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"REJECT\",\"note\":\"Unavailable\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
    }

    @Test void scheduledSessionsAndRoomReservationsBlockEachOther() {
        Instant start=future(),end=start.plusSeconds(3600);create(offeringA,roomA,professorA,start,end);
        SchedulingException conflict=assertThrows(SchedulingException.class,()->service.requestReservation(studentA,new ReservationRequest(roomA,"Study",start,end)));
        assertEquals("RESOURCE_TIME_CONFLICT",conflict.code());
        Instant other=end.plusSeconds(3600);service.requestReservation(studentA,new ReservationRequest(roomB,"Group study",other,other.plusSeconds(3600)));
        SchedulingException blocked=assertThrows(SchedulingException.class,()->create(offeringB,roomB,professorB,other,other.plusSeconds(3600)));
        assertEquals("RESOURCE_RESERVED",blocked.code());
    }

    @Test void weeklyScheduleCreatesStudentVisibleOccurrencesAndRejectsOverlappingBreaks() throws Exception {
        String seriesJson="{\"offeringId\":\""+offeringA+"\",\"resourceId\":\""+roomA+"\",\"professorUserId\":\""+professorA+"\",\"title\":\"Weekly lecture\",\"startsOn\":\"2026-12-07\",\"endsOn\":\"2026-12-28\",\"dayOfWeek\":1,\"startsAt\":\"10:00\",\"endsAt\":\"11:00\"}";
        mvc.perform(post("/api/v1/admin/schedule-series").with(user(admin.toString()).authorities(()->"ROLE_ADMIN",()->"SCHEDULE_MANAGE")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(seriesJson))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.dayOfWeek").value(1));
        mvc.perform(get("/api/v1/timetable/me").with(user(studentA.toString()).roles("STUDENT")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(4)).andExpect(jsonPath("$.content[0].courseCode").value("CS101"));
        String breakJson="{\"semesterId\":\""+semester+"\",\"title\":\"Mid-morning break\",\"startsOn\":\"2026-12-07\",\"endsOn\":\"2026-12-28\",\"dayOfWeek\":1,\"startsAt\":\"10:15\",\"endsAt\":\"10:45\"}";
        mvc.perform(post("/api/v1/admin/schedule-breaks").with(user(admin.toString()).authorities(()->"ROLE_ADMIN",()->"SCHEDULE_MANAGE")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(breakJson))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_BREAK_CONFLICT"));
    }

    @Test void concurrentReservationRequestsCannotDoubleBookOneResource() throws Exception {
        Instant start=future(),end=start.plusSeconds(3600);CountDownLatch ready=new CountDownLatch(2),go=new CountDownLatch(1);AtomicInteger created=new AtomicInteger(),conflicts=new AtomicInteger();var pool=Executors.newFixedThreadPool(2);
        try{for(UUID requester:List.of(studentA,studentB))pool.submit(()->{ready.countDown();try{go.await();service.requestReservation(requester,new ReservationRequest(equipment,"Lab equipment",start,end));created.incrementAndGet();}catch(SchedulingException ex){if(ex.code().equals("RESOURCE_TIME_CONFLICT"))conflicts.incrementAndGet();else throw ex;}catch(InterruptedException ex){Thread.currentThread().interrupt();}});assertTrue(ready.await(5,TimeUnit.SECONDS));go.countDown();pool.shutdown();assertTrue(pool.awaitTermination(15,TimeUnit.SECONDS));}finally{pool.shutdownNow();}
        assertEquals(1,created.get());assertEquals(1,conflicts.get());assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM academic_reservations WHERE resource_id=? AND starts_at=? AND status='PENDING'",Integer.class,equipment,java.sql.Timestamp.from(start)));
    }

    @Test void studentsCannotManageResourcesAndMaintenanceResourcesCannotBeReserved() throws Exception {
        mvc.perform(post("/api/v1/admin/resources").with(user(studentA.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}" )).andExpect(status().isForbidden());
        service.updateResource(equipment,new ResourceRequest("CAM01","Equipment CAM01","EQUIPMENT",null,1,"MAINTENANCE",null));
        Instant start=future();mvc.perform(post("/api/v1/reservations").with(user(studentA.toString()).roles("STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reservationJson(equipment,start,start.plusSeconds(3600)))).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RESOURCE_UNAVAILABLE"));
    }

    private Session create(UUID offering,UUID room,UUID professor,Instant start,Instant end){return service.createSession(admin,false,new SessionRequest(offering,room,professor,"Lecture",start,end));}
    private static Instant future(){return Instant.now().plusSeconds(7200).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);}
    private static String sessionJson(UUID offering,UUID room,UUID professor,Instant start,Instant end){return "{\"offeringId\":\""+offering+"\",\"resourceId\":\""+room+"\",\"professorUserId\":"+(professor==null?"null":"\""+professor+"\"")+",\"title\":\"Lecture\",\"startsAt\":\""+start+"\",\"endsAt\":\""+end+"\"}";}
    private static String reservationJson(UUID resource,Instant start,Instant end){return "{\"resourceId\":\""+resource+"\",\"purpose\":\"Study\",\"startsAt\":\""+start+"\",\"endsAt\":\""+end+"\"}";}
    private static UUID idFrom(MvcResult result){String location=result.getResponse().getHeader("Location");return UUID.fromString(location.substring(location.lastIndexOf('/')+1));}
    private UUID addUser(String role){UUID id=UUID.randomUUID();Instant now=Instant.now();jdbc.update("INSERT INTO identity_users(id,email,display_name,password_hash,status,email_verified_at,password_changed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",id,role.toLowerCase()+"-"+id+"@gmail.com",role+" User","unused","ACTIVE",now,now,now,now);jdbc.update("INSERT INTO identity_user_roles(user_id,role_name,assigned_at) VALUES(?,?,?)",id,role,now);return id;}
    private void addCourse(UUID id,String code,String title){jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,credits,created_at,updated_at) VALUES(?,?,?,?,3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",id,department,code,title);}
    private void addOffering(UUID id,UUID course,String section){jdbc.update("INSERT INTO academic_course_offerings(id,course_id,semester_id,section_code,capacity,created_at,updated_at) VALUES(?,?,?, ?,30,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",id,course,semester,section);}
    private void addEnrollment(UUID student,UUID offering,UUID course,String code,String title,String section){jdbc.update("INSERT INTO academic_enrollments(id,student_user_id,offering_id,course_id,semester_id,course_code,course_title,section_code,semester_name,credits,status,enrolled_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,3,'ENROLLED',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",UUID.randomUUID(),student,offering,course,semester,code,title,section,"Fall");}
    private UUID resource(String kind,String code){return service.createResource(new ResourceRequest(code,code+" Resource",kind,"North Campus",kind.equals("EQUIPMENT")?1:30,"AVAILABLE",null)).id();}
}
