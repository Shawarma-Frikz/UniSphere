package com.unisphere.catalogue.infrastructure;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory;

@Component
public class DatabaseEnrollmentCatalogueDirectory implements EnrollmentCatalogueDirectory {
    private final JdbcTemplate jdbc;
    public DatabaseEnrollmentCatalogueDirectory(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override public OfferingDetails findOffering(UUID id) {
        return jdbc.query("SELECT o.id,o.course_id,c.code,c.title,c.credits,o.semester_id,s.name,o.section_code,o.capacity,o.seats_taken FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id WHERE o.id=? AND o.archived_at IS NULL AND c.archived_at IS NULL AND s.archived_at IS NULL",
                (rs,n) -> details(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getString(3),rs.getString(4),rs.getInt(5),rs.getObject(6,UUID.class),rs.getString(7),rs.getString(8),rs.getInt(9),rs.getInt(10)), id)
                .stream().findFirst().orElse(null);
    }

    @Override public OfferingPage offerings(UUID semesterId, String query, int page, int size) {
        String where = " WHERE o.semester_id=? AND o.archived_at IS NULL AND c.archived_at IS NULL AND s.archived_at IS NULL AND (CAST(? AS TEXT) IS NULL OR lower(c.code || ' ' || c.title || ' ' || o.section_code) LIKE lower(CAST(? AS TEXT)))";
        Object pattern = query == null || query.isBlank() ? null : "%" + query.trim() + "%";
        List<OfferingDetails> rows = jdbc.query("SELECT o.id,o.course_id,c.code,c.title,c.credits,o.semester_id,s.name,o.section_code,o.capacity,o.seats_taken FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id" + where + " ORDER BY c.code,o.section_code LIMIT ? OFFSET ?",
                (rs,n) -> details(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getString(3),rs.getString(4),rs.getInt(5),rs.getObject(6,UUID.class),rs.getString(7),rs.getString(8),rs.getInt(9),rs.getInt(10)), semesterId, pattern, pattern, size, (long)page*size);
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id" + where, Long.class, semesterId, pattern, pattern);
        return new OfferingPage(rows, total == null ? 0 : total);
    }

    @Override @Transactional public boolean reserveSeat(UUID id) {
        return jdbc.update("UPDATE academic_course_offerings SET seats_taken=seats_taken+1,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=? AND archived_at IS NULL AND seats_taken < capacity", id) == 1;
    }

    private OfferingDetails details(UUID id,UUID courseId,String code,String title,int credits,UUID semesterId,String semester,String section,int capacity,int taken) {
        List<UUID> prerequisites = jdbc.query("SELECT prerequisite_course_id FROM academic_course_prerequisites WHERE course_id=? ORDER BY prerequisite_course_id", (rs,n)->rs.getObject(1,UUID.class), courseId);
        return new OfferingDetails(id,courseId,code,title,credits,semesterId,semester,section,capacity,taken,prerequisites);
    }
}
