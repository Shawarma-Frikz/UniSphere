package com.unisphere;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.doThrow;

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
import com.unisphere.identity.application.IdentityRateLimiter;
import com.unisphere.identity.application.RateLimitExceededException;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.MOCK, properties={
    "security.jwt.secret=catalogue-integration-test-secret-at-least-32-bytes",
    "spring.datasource.url=jdbc:h2:mem:unisphere_catalogue;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=none", "management.health.mail.enabled=false"
})
@AutoConfigureMockMvc
class CatalogueIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean IdentityRateLimiter rateLimiter;

    @BeforeEach void clearCatalogue(){
        jdbc.update("DELETE FROM academic_teaching_assignments"); jdbc.update("DELETE FROM academic_course_offerings");
        jdbc.update("DELETE FROM academic_course_prerequisites"); jdbc.update("DELETE FROM academic_courses");
        jdbc.update("DELETE FROM academic_semesters"); jdbc.update("DELETE FROM academic_years");
        jdbc.update("DELETE FROM academic_departments"); jdbc.update("DELETE FROM academic_faculties");
    }

    @Test void anonymousUsersCanSearchButCannotWrite() throws Exception {
        mvc.perform(get("/api/v1/catalogue/courses").param("page","0").param("size","20"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content").isArray()).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(post("/api/v1/catalogue/faculties").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"SCI\",\"name\":\"Science\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test void adminCatalogueWorkflowPersistsRelationshipsAndSupportsFilteringAndArchive() throws Exception {
        String faculty=created("/faculties","{\"code\":\"SCI\",\"name\":\"Science\"}");
        mvc.perform(put("/api/v1/catalogue/faculties/"+faculty).with(admin("CATALOGUE_WRITE")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"SCI\",\"name\":\"Faculty of Science\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/catalogue/faculties/"+faculty)).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Faculty of Science"));
        String department=created("/departments","{\"facultyId\":\""+faculty+"\",\"code\":\"CS\",\"name\":\"Computer Science\"}");
        String year=created("/academic-years","{\"name\":\"2026-2027\",\"startsOn\":\"2026-09-01\",\"endsOn\":\"2027-06-30\"}");
        String semester=created("/semesters","{\"academicYearId\":\""+year+"\",\"code\":\"FALL\",\"name\":\"Fall\",\"startsOn\":\"2026-09-01\",\"endsOn\":\"2027-01-15\"}");
        String course=created("/courses","{\"departmentId\":\""+department+"\",\"code\":\"CS101\",\"title\":\"Foundations of Computing\",\"credits\":3,\"prerequisiteIds\":[]}");
        UUID professor=UUID.randomUUID(); Instant now=Instant.now();
        jdbc.update("INSERT INTO identity_users(id,email,display_name,password_hash,status,email_verified_at,password_changed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",professor,"professor@example.com","Professor","x","ACTIVE",now,now,now,now);
        jdbc.update("INSERT INTO identity_user_roles(user_id,role_name,assigned_at) VALUES(?,?,?)",professor,"PROFESSOR",now);
        String offering=created("/offerings","{\"courseId\":\""+course+"\",\"semesterId\":\""+semester+"\",\"sectionCode\":\"A\",\"capacity\":30,\"professorIds\":[\""+professor+"\"]}");
        mvc.perform(get("/api/v1/catalogue/courses").param("q","foundations").param("page","0").param("size","5"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].departmentName").value("Computer Science"));
        mvc.perform(get("/api/v1/catalogue/offerings").param("semesterId",semester))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].professorIds[0]").value(professor.toString()));
        mvc.perform(delete("/api/v1/catalogue/offerings/"+offering).with(admin("CATALOGUE_ARCHIVE")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/v1/catalogue/courses/"+course).with(admin("CATALOGUE_ARCHIVE")).with(csrf()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/catalogue/courses")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/v1/catalogue/offerings").param("courseId",course)).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        org.junit.jupiter.api.Assertions.assertNotNull(offering);
    }

    @Test void authorizationValidationPaginationAndConflictAreEnforced() throws Exception {
        mvc.perform(post("/api/v1/catalogue/faculties").with(user("student").authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_STUDENT"),new org.springframework.security.core.authority.SimpleGrantedAuthority("CATALOGUE_WRITE"))).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"SCI\",\"name\":\"Science\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/catalogue/courses").param("size","101"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        mvc.perform(post("/api/v1/catalogue/academic-years").with(admin("CATALOGUE_WRITE")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Bad year\",\"startsOn\":\"2027-01-01\",\"endsOn\":\"2026-01-01\"}"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE"));
        created("/faculties","{\"code\":\"SCI\",\"name\":\"Science\"}");
        mvc.perform(post("/api/v1/catalogue/faculties").with(admin("CATALOGUE_WRITE")).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"SCI\",\"name\":\"Duplicate\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CATALOGUE_CONFLICT"));
    }

    @Test void expensiveCatalogueSearchReturnsRetryable429WhenRateLimitIsReached() throws Exception {
        doThrow(new RateLimitExceededException(37)).when(rateLimiter)
                .check("catalogue-search", "127.0.0.1", 120, 60);

        mvc.perform(get("/api/v1/catalogue/courses").param("q", "calculus"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "37"))
                .andExpect(jsonPath("$.code").value("RATE_LIMIT_EXCEEDED"))
                .andExpect(jsonPath("$.requestId").exists());
    }

    private String created(String path,String json) throws Exception {
        MvcResult result=mvc.perform(post("/api/v1/catalogue"+path).with(admin("CATALOGUE_WRITE")).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isCreated()).andReturn();
        return result.getResponse().getHeader("Location").substring(result.getResponse().getHeader("Location").lastIndexOf('/')+1);
    }
    private static org.springframework.test.web.servlet.request.RequestPostProcessor admin(String permission){return user("catalogue-admin").authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_ADMIN"),new org.springframework.security.core.authority.SimpleGrantedAuthority(permission));}
}
