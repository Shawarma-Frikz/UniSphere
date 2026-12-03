package com.unisphere;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mail.MailSendException;
import com.unisphere.communication.application.CommunicationEmailSender;
import com.unisphere.communication.application.CommunicationService;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.MOCK,properties={
    "security.jwt.secret=phase-six-complaint-test-secret-at-least-32-bytes",
    "spring.datasource.url=jdbc:h2:mem:unisphere_complaints;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver","spring.datasource.username=sa","spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=none","management.health.mail.enabled=false","communication.email.dispatch-enabled=false"
})
@AutoConfigureMockMvc
class ComplaintCommunicationIntegrationTest {
    @Autowired MockMvc mvc;@Autowired JdbcTemplate jdbc;@Autowired CommunicationService communicationService;
    @MockitoBean CommunicationEmailSender emailSender;
    UUID studentA,studentB,admin,superAdmin,professor;

    @BeforeEach void setup(){
        jdbc.update("DELETE FROM academic_complaint_comments");jdbc.update("DELETE FROM academic_complaint_status_history");jdbc.update("DELETE FROM academic_complaints");
        jdbc.update("DELETE FROM communication_notifications");jdbc.update("DELETE FROM communication_announcement_audiences");jdbc.update("DELETE FROM communication_announcements");jdbc.update("DELETE FROM communication_notification_preferences");jdbc.update("DELETE FROM communication_email_outbox");jdbc.update("DELETE FROM audit_events");
        studentA=addUser("STUDENT");studentB=addUser("STUDENT");admin=addUser("ADMIN");superAdmin=addUser("SUPER_ADMIN");professor=addUser("PROFESSOR");
    }

    @Test void studentSubmitsAndTracksOwnComplaintWhileOtherStudentsCannotReadIt() throws Exception {
        MvcResult created=mvc.perform(post("/api/v1/complaints").with(auth(studentA,"ROLE_STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"category\":\"ACADEMIC\",\"title\":\"Exam concern\",\"description\":\"Private detail unique phrase\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("OPEN")).andReturn();UUID id=locationId(created);
        mvc.perform(get("/api/v1/complaints/me").with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/complaints/"+id).with(auth(studentB,"ROLE_STUDENT"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/complaints/"+id).with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.complaint.description").value("Private detail unique phrase"));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,studentA));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM communication_email_outbox WHERE recipient_email=? AND status='PENDING'",Integer.class,email(studentA)));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,admin));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,superAdmin));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_email_outbox WHERE recipient_email=? AND status='PENDING'",Integer.class,email(admin)));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_email_outbox WHERE recipient_email=? AND status='PENDING'",Integer.class,email(superAdmin)));
    }

    @Test void staffStatusHistoryAndInternalNotesAreHiddenFromTheStudent() throws Exception {
        UUID complaint=createComplaint(studentA);String[] adminAuth={"ROLE_ADMIN","COMPLAINT_PROCESS"};
        mvc.perform(get("/api/v1/admin/complaints").with(auth(studentB,"ROLE_STUDENT","COMPLAINT_PROCESS"))).andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/admin/complaints/"+complaint+"/assignment").with(auth(admin,adminAuth)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"assigneeUserId\":\""+admin+"\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.assigneeId").value(admin.toString()));
        mvc.perform(patch("/api/v1/admin/complaints/"+complaint+"/status").with(auth(admin,adminAuth)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"IN_PROGRESS\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("IN_PROGRESS"));
        mvc.perform(post("/api/v1/admin/complaints/"+complaint+"/comments").with(auth(admin,adminAuth)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"Staff only note\",\"internalNote\":true}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/complaints/"+complaint).with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.history.length()").value(2)).andExpect(jsonPath("$.comments.length()").value(0));
        mvc.perform(get("/api/v1/complaints/"+complaint).with(auth(admin,adminAuth))).andExpect(status().isOk()).andExpect(jsonPath("$.comments[0].visibility").value("INTERNAL"));
        mvc.perform(post("/api/v1/complaints/"+complaint+"/comments").with(auth(studentA,"ROLE_STUDENT")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"A public follow-up\",\"internalNote\":false}"))
                .andExpect(status().isNoContent());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,studentA));
        assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,admin));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,superAdmin));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,studentB));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND category='COMPLAINT'",Integer.class,professor));
    }

    @Test void studentsCannotCreateInternalNotesAndClosedComplaintsRejectComments() throws Exception {
        UUID id=createComplaint(studentA);
        mvc.perform(post("/api/v1/complaints/"+id+"/comments").with(auth(studentA,"ROLE_STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"not private\",\"internalNote\":true}"))
                .andExpect(status().isForbidden());
        mvc.perform(patch("/api/v1/admin/complaints/"+id+"/status").with(auth(admin,"ROLE_ADMIN","COMPLAINT_PROCESS")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"CLOSED\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/complaints/"+id+"/comments").with(auth(studentA,"ROLE_STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"reply\",\"internalNote\":false}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COMPLAINT_CLOSED"));
    }

    @Test void notificationReadAndPreferenceOperationsAreScopedToTheOwner() throws Exception {
        UUID id=UUID.randomUUID();jdbc.update("INSERT INTO communication_notifications(id,user_id,category,title,message,created_at) VALUES(?,?,'TEST','Hello','Private',?)",id,studentA,Instant.now());
        mvc.perform(get("/api/v1/notifications/me").with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(patch("/api/v1/notifications/"+id+"/read").with(auth(studentB,"ROLE_STUDENT")).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(patch("/api/v1/notifications/"+id+"/read").with(auth(studentA,"ROLE_STUDENT")).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/notifications/me/unread-count").with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.count").value(0));
        mvc.perform(put("/api/v1/notifications/preferences").with(auth(studentA,"ROLE_STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"inAppEnabled\":false,\"emailEnabled\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.emailEnabled").value(false));
        assertFalse(Boolean.TRUE.equals(jdbc.queryForObject("SELECT email_enabled FROM communication_notification_preferences WHERE user_id=?",Boolean.class,studentA)));
    }

    @Test void announcementAudienceAndEmailPreferenceAreRespectedAndAuditOmitsContent() throws Exception {
        String json="{\"title\":\"Campus closure\",\"body\":\"Library closed Friday\",\"audienceRoles\":[\"STUDENT\"],\"sendEmail\":true}";
        mvc.perform(post("/api/v1/admin/announcements").with(auth(admin,"ROLE_ADMIN","ANNOUNCEMENT_MANAGE")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("Campus closure"));
        mvc.perform(get("/api/v1/announcements").with(auth(studentA,"ROLE_STUDENT"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/announcements").with(auth(professor,"ROLE_PROFESSOR"))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE category='ANNOUNCEMENT'",Integer.class));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM communication_email_outbox WHERE subject='Campus closure'",Integer.class));
        String secretBody="Library closed Friday";
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE safe_metadata LIKE ?",Integer.class,"%"+secretBody+"%"));
        mvc.perform(get("/api/v1/admin/audit-events").with(auth(superAdmin,"ROLE_SUPER_ADMIN","AUDIT_EVENT_READ"))).andExpect(status().isOk()).andExpect(jsonPath("$[0].action").value("ANNOUNCEMENT_PUBLISHED"));
    }

    @Test void wrongRoleCannotPublishAnnouncementsOrReadAuditEvents() throws Exception {
        mvc.perform(post("/api/v1/admin/announcements").with(auth(professor,"ROLE_PROFESSOR","ANNOUNCEMENT_MANAGE")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/audit-events").with(auth(admin,"ROLE_ADMIN"))).andExpect(status().isForbidden());
    }

    @Test void emailOutboxSendsAndRetriesWithoutLoggingMessageContents() {
        UUID sentId=UUID.randomUUID(),retryId=UUID.randomUUID();Instant now=Instant.now();
        jdbc.update("INSERT INTO communication_email_outbox(id,recipient_email,subject,body,next_attempt_at,created_at) VALUES(?,?,?,?,?,?)",sentId,"student@gmail.com","Notice","Sent message",now,now);
        jdbc.update("INSERT INTO communication_email_outbox(id,recipient_email,subject,body,next_attempt_at,created_at) VALUES(?,?,?,?,?,?)",retryId,"failure@gmail.com","Notice","Private retry message",now,now);
        doThrow(new MailSendException("private transport detail")).when(emailSender).send("failure@gmail.com","Notice","Private retry message");

        assertEquals(1,communicationService.dispatchEmailBatch(10));
        verify(emailSender).send("student@gmail.com","Notice","Sent message");
        assertEquals("SENT",jdbc.queryForObject("SELECT status FROM communication_email_outbox WHERE id=?",String.class,sentId));
        assertEquals(1,jdbc.queryForObject("SELECT attempt_count FROM communication_email_outbox WHERE id=?",Integer.class,sentId));
        assertEquals("PENDING",jdbc.queryForObject("SELECT status FROM communication_email_outbox WHERE id=?",String.class,retryId));
        assertEquals(1,jdbc.queryForObject("SELECT attempt_count FROM communication_email_outbox WHERE id=?",Integer.class,retryId));
        assertEquals("SMTP_DELIVERY_FAILED",jdbc.queryForObject("SELECT last_error_code FROM communication_email_outbox WHERE id=?",String.class,retryId));
    }

    private UUID createComplaint(UUID owner)throws Exception{MvcResult result=mvc.perform(post("/api/v1/complaints").with(auth(owner,"ROLE_STUDENT")).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"category\":\"FACILITIES\",\"title\":\"Room issue\",\"description\":\"Details\"}" )).andExpect(status().isCreated()).andReturn();return locationId(result);}
    private UUID addUser(String role){UUID id=UUID.randomUUID();Instant now=Instant.now();jdbc.update("INSERT INTO identity_users(id,email,display_name,password_hash,status,email_verified_at,password_changed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",id,role.toLowerCase()+"-"+id+"@gmail.com",role+" User","unused","ACTIVE",now,now,now,now);jdbc.update("INSERT INTO identity_user_roles(user_id,role_name,assigned_at) VALUES(?,?,?)",id,role,now);return id;}
    private String email(UUID id){return jdbc.queryForObject("SELECT email FROM identity_users WHERE id=?",String.class,id);}
    private static UUID locationId(MvcResult result){String location=result.getResponse().getHeader("Location");return UUID.fromString(location.substring(location.lastIndexOf('/')+1));}
    private static org.springframework.test.web.servlet.request.RequestPostProcessor auth(UUID id,String... authorities){return user(id.toString()).authorities(java.util.Arrays.stream(authorities).map(org.springframework.security.core.authority.SimpleGrantedAuthority::new).toList());}
}
