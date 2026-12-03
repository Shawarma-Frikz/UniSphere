package com.unisphere.communication.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import com.unisphere.communication.domain.CommunicationModels.CourseMaterial;

@Repository
public class CourseMaterialRepository {
    private final JdbcTemplate jdbc;

    public CourseMaterialRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void create(CourseMaterial material) {
        jdbc.update(
                "INSERT INTO communication_course_materials(id,offering_id,title,description,original_filename,content_type,size_bytes,storage_key,uploaded_by_user_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
                material.id(), material.offeringId(), material.title(), material.description(),
                material.originalFilename(), material.contentType(), material.sizeBytes(),
                material.storageKey(), material.uploaderId(), Timestamp.from(material.createdAt()));
    }

    public CourseMaterial active(UUID id) {
        return jdbc.query(
                "SELECT * FROM communication_course_materials WHERE id=? AND archived_at IS NULL",
                (r, n) -> new CourseMaterial(
                        r.getObject("id", UUID.class),
                        r.getObject("offering_id", UUID.class),
                        r.getString("title"),
                        r.getString("description"),
                        r.getString("original_filename"),
                        r.getString("content_type"),
                        r.getLong("size_bytes"),
                        r.getObject("uploaded_by_user_id", UUID.class),
                        r.getTimestamp("created_at").toInstant(),
                        r.getString("storage_key")),
                id).stream().findFirst().orElse(null);
    }

    public List<CourseMaterial> list(UUID offeringId) {
        return jdbc.query(
                "SELECT * FROM communication_course_materials WHERE offering_id=? AND archived_at IS NULL ORDER BY created_at DESC,id",
                (r, n) -> new CourseMaterial(
                        r.getObject("id", UUID.class),
                        r.getObject("offering_id", UUID.class),
                        r.getString("title"),
                        r.getString("description"),
                        r.getString("original_filename"),
                        r.getString("content_type"),
                        r.getLong("size_bytes"),
                        r.getObject("uploaded_by_user_id", UUID.class),
                        r.getTimestamp("created_at").toInstant(),
                        r.getString("storage_key")),
                offeringId);
    }

    public boolean archive(UUID offeringId, UUID id, Instant now) {
        return jdbc.update(
                "UPDATE communication_course_materials SET archived_at=? WHERE offering_id=? AND id=? AND archived_at IS NULL",
                Timestamp.from(now), offeringId, id) > 0;
    }
}
