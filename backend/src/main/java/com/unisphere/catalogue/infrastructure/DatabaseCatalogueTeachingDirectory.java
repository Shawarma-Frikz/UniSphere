package com.unisphere.catalogue.infrastructure;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;

@Component
public class DatabaseCatalogueTeachingDirectory implements CatalogueTeachingDirectory {
    private final JdbcTemplate jdbc;
    public DatabaseCatalogueTeachingDirectory(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public boolean isAssignedProfessor(UUID offeringId,UUID professorId){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_teaching_assignments ta JOIN academic_course_offerings o ON o.id=ta.offering_id WHERE ta.offering_id=? AND ta.professor_user_id=? AND o.archived_at IS NULL)",Boolean.class,offeringId,professorId));}
    @Override public boolean isActiveOffering(UUID offeringId){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id WHERE o.id=? AND o.archived_at IS NULL AND c.archived_at IS NULL AND s.archived_at IS NULL)",Boolean.class,offeringId));}
    @Override public List<UUID> assignedOfferings(UUID professorId){return jdbc.query("SELECT ta.offering_id FROM academic_teaching_assignments ta JOIN academic_course_offerings o ON o.id=ta.offering_id WHERE ta.professor_user_id=? AND o.archived_at IS NULL ORDER BY ta.offering_id",(r,n)->r.getObject(1,UUID.class),professorId);}
}
