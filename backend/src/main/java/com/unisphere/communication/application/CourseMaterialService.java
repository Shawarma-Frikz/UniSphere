package com.unisphere.communication.application;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.communication.api.CommunicationGateway;
import com.unisphere.communication.domain.CommunicationModels.CourseMaterial;
import com.unisphere.communication.infrastructure.CourseMaterialRepository;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;
import com.unisphere.identity.api.IdentityDirectory;

@Service
public class CourseMaterialService {
    private static final Logger log = LoggerFactory.getLogger(CourseMaterialService.class);
    private static final long MAX_SIZE_BYTES = 25L * 1024 * 1024;
    private static final Map<String, String> ALLOWED_TYPES = Map.ofEntries(
            Map.entry("pdf", "application/pdf"),
            Map.entry("doc", "application/msword"),
            Map.entry("docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry("ppt", "application/vnd.ms-powerpoint"),
            Map.entry("pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
            Map.entry("xls", "application/vnd.ms-excel"),
            Map.entry("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry("csv", "text/csv"),
            Map.entry("txt", "text/plain"),
            Map.entry("jpg", "image/jpeg"),
            Map.entry("jpeg", "image/jpeg"),
            Map.entry("png", "image/png"));

    private final CourseMaterialRepository repository;
    private final CatalogueTeachingDirectory teaching;
    private final EnrollmentScheduleDirectory enrollments;
    private final CommunicationGateway communication;
    private final IdentityDirectory identities;
    private final Clock clock;
    private final Path storageRoot;

    public CourseMaterialService(
            CourseMaterialRepository repository,
            CatalogueTeachingDirectory teaching,
            EnrollmentScheduleDirectory enrollments,
            CommunicationGateway communication,
            IdentityDirectory identities,
            Clock clock,
            @Value("${app.course-materials.storage-directory:./var/course-materials}") String storageDirectory) {
        this.repository = repository;
        this.teaching = teaching;
        this.enrollments = enrollments;
        this.communication = communication;
        this.identities = identities;
        this.clock = clock;
        this.storageRoot = Path.of(storageDirectory).toAbsolutePath().normalize();
    }

    @Transactional(readOnly = true)
    public java.util.List<CourseMaterial> list(UUID user, UUID offeringId) {
        requireAccess(user, offeringId);
        return repository.list(offeringId);
    }

    @Transactional
    public CourseMaterial upload(
            UUID actor, UUID offeringId, String title, String description, MultipartFile file) {
        requireAssignedProfessor(actor, offeringId);
        String cleanTitle = title == null ? "" : title.trim();
        String cleanDescription = description == null ? "" : description.trim();
        if (cleanTitle.isBlank() || cleanTitle.length() > 180) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_MATERIAL_TITLE", "Enter a title of 1 to 180 characters.");
        }
        if (cleanDescription.length() > 1000) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_MATERIAL_DESCRIPTION", "The description must be 1,000 characters or fewer.");
        }
        if (file == null || file.isEmpty() || file.getSize() > MAX_SIZE_BYTES) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_MATERIAL_FILE", "Choose a file smaller than 25 MB.");
        }

        String filename = safeFilename(file.getOriginalFilename());
        int extensionIndex = filename.lastIndexOf('.');
        String extension = extensionIndex < 0 ? "" : filename.substring(extensionIndex + 1).toLowerCase(Locale.ROOT);
        String contentType = ALLOWED_TYPES.get(extension);
        if (contentType == null) {
            throw error(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MATERIAL_TYPE", "Upload a PDF, Office document, CSV, text file, or PNG/JPEG image.");
        }

        UUID id = UUID.randomUUID();
        String storageKey = id.toString();
        Path target = storageRoot.resolve(storageKey).normalize();
        if (!target.startsWith(storageRoot)) {
            throw error(HttpStatus.INTERNAL_SERVER_ERROR, "INVALID_MATERIAL_STORAGE_PATH", "The file could not be saved.");
        }
        try {
            Files.createDirectories(storageRoot);
            try (var input = file.getInputStream()) {
                Files.copy(input, target);
            }
        } catch (IOException exception) {
            log.error("Course material file could not be stored for offering {}.", offeringId, exception);
            throw error(HttpStatus.INTERNAL_SERVER_ERROR, "MATERIAL_STORAGE_FAILED", "The file could not be saved. Please try again.");
        }

        CourseMaterial material = new CourseMaterial(
                id, offeringId, cleanTitle, cleanDescription, filename, contentType,
                file.getSize(), actor, clock.instant(), storageKey);
        try {
            repository.create(material);
            for (EnrollmentScheduleDirectory.StudentSummary student : enrollments.roster(offeringId)) {
                communication.notifyUser(
                        student.id(), "COURSE_MATERIAL", "New course material",
                        "A new file is available for your course: " + cleanTitle,
                        "COURSE_MATERIAL", id, false);
            }
            return material;
        } catch (RuntimeException exception) {
            try {
                Files.deleteIfExists(target);
            } catch (IOException cleanupException) {
                exception.addSuppressed(cleanupException);
                log.error("Failed to clean up course material after its database transaction failed: {}.", id, cleanupException);
            }
            throw exception;
        }
    }

    @Transactional(readOnly = true)
    public Download download(UUID user, UUID id) {
        CourseMaterial material = repository.active(id);
        if (material == null) {
            throw error(HttpStatus.NOT_FOUND, "COURSE_MATERIAL_NOT_FOUND", "The course material was not found.");
        }
        requireAccess(user, material.offeringId());
        Path path = storageRoot.resolve(material.storageKey()).normalize();
        if (!path.startsWith(storageRoot) || !Files.isRegularFile(path)) {
            throw error(HttpStatus.NOT_FOUND, "COURSE_MATERIAL_FILE_NOT_FOUND", "This file is no longer available.");
        }
        return new Download(material, path);
    }

    @Transactional
    public void archive(UUID actor, UUID offeringId, UUID id) {
        requireAssignedProfessor(actor, offeringId);
        if (!repository.archive(offeringId, id, clock.instant())) {
            throw error(HttpStatus.NOT_FOUND, "COURSE_MATERIAL_NOT_FOUND", "The course material was not found.");
        }
    }

    private void requireAccess(UUID user, UUID offeringId) {
        if (!teaching.isActiveOffering(offeringId)
                || (!(identities.isActiveVerifiedProfessor(user)
                        && teaching.isAssignedProfessor(offeringId, user))
                        && !enrollments.isEnrolled(user, offeringId))) {
            throw error(HttpStatus.NOT_FOUND, "COURSE_MATERIALS_NOT_FOUND", "Course materials were not found.");
        }
    }

    private void requireAssignedProfessor(UUID actor, UUID offeringId) {
        if (!identities.isActiveVerifiedProfessor(actor)
                || !teaching.isActiveOffering(offeringId)
                || !teaching.isAssignedProfessor(offeringId, actor)) {
            throw error(HttpStatus.NOT_FOUND, "COURSE_MATERIALS_NOT_FOUND", "Course materials were not found.");
        }
    }

    private static String safeFilename(String originalFilename) {
        String candidate = originalFilename == null ? "" : originalFilename.replace('\\', '/');
        int separator = candidate.lastIndexOf('/');
        candidate = candidate.substring(separator + 1).replaceAll("[\\p{Cntrl}]", "").trim();
        if (candidate.isBlank() || candidate.length() > 255) {
            throw error(HttpStatus.BAD_REQUEST, "INVALID_MATERIAL_FILENAME", "The file name must be 1 to 255 characters.");
        }
        return candidate;
    }

    private static CommunicationException error(HttpStatus status, String code, String detail) {
        return new CommunicationException(status, code, detail);
    }

    public record Download(CourseMaterial material, Path path) {}
}
