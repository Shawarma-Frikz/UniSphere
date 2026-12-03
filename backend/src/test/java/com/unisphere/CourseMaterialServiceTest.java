package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.communication.api.CommunicationGateway;
import com.unisphere.communication.application.CommunicationException;
import com.unisphere.communication.application.CourseMaterialService;
import com.unisphere.communication.domain.CommunicationModels.CourseMaterial;
import com.unisphere.communication.infrastructure.CourseMaterialRepository;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;
import com.unisphere.identity.api.IdentityDirectory;

@ExtendWith(MockitoExtension.class)
class CourseMaterialServiceTest {
    @TempDir Path storageRoot;
    @Mock CourseMaterialRepository repository;
    @Mock CatalogueTeachingDirectory teaching;
    @Mock EnrollmentScheduleDirectory enrollments;
    @Mock CommunicationGateway communication;
    @Mock IdentityDirectory identities;
    private CourseMaterialService service;

    @BeforeEach
    void setUp() {
        service = new CourseMaterialService(
                repository, teaching, enrollments, communication, identities,
                Clock.fixed(Instant.parse("2026-12-03T10:00:00Z"), ZoneOffset.UTC),
                storageRoot.toString());
    }

    @Test
    void uploadStoresFilePrivatelyAndNotifiesOnlyEnrolledStudents() throws Exception {
        UUID professor = UUID.randomUUID();
        UUID offering = UUID.randomUUID();
        UUID studentA = UUID.randomUUID();
        UUID studentB = UUID.randomUUID();
        byte[] fileBytes = "course slides".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        when(identities.isActiveVerifiedProfessor(professor)).thenReturn(true);
        when(teaching.isActiveOffering(offering)).thenReturn(true);
        when(teaching.isAssignedProfessor(offering, professor)).thenReturn(true);
        when(enrollments.roster(offering)).thenReturn(List.of(
                new EnrollmentScheduleDirectory.StudentSummary(studentA, "Student A"),
                new EnrollmentScheduleDirectory.StudentSummary(studentB, "Student B")));

        CourseMaterial material = service.upload(
                professor, offering, "Week 1 slides", "Introduction",
                new MockMultipartFile("file", "slides.pdf", "application/pdf", fileBytes));

        assertArrayEquals(fileBytes, Files.readAllBytes(storageRoot.resolve(material.storageKey())));
        assertEquals("application/pdf", material.contentType());
        ArgumentCaptor<UUID> recipients = ArgumentCaptor.forClass(UUID.class);
        verify(communication, times(2)).notifyUser(
                recipients.capture(), eq("COURSE_MATERIAL"), eq("New course material"),
                eq("A new file is available for your course: Week 1 slides"),
                eq("COURSE_MATERIAL"), eq(material.id()), eq(false));
        assertEquals(java.util.Set.of(studentA, studentB), java.util.Set.copyOf(recipients.getAllValues()));
    }

    @Test
    void rejectsUnsupportedFilesBeforeSavingOrNotifying() {
        UUID professor = UUID.randomUUID();
        UUID offering = UUID.randomUUID();
        when(identities.isActiveVerifiedProfessor(professor)).thenReturn(true);
        when(teaching.isActiveOffering(offering)).thenReturn(true);
        when(teaching.isAssignedProfessor(offering, professor)).thenReturn(true);

        CommunicationException error = assertThrows(
                CommunicationException.class,
                () -> service.upload(
                        professor, offering, "Tool", "",
                        new MockMultipartFile("file", "program.exe", "application/octet-stream", new byte[] {1})));

        assertEquals("UNSUPPORTED_MATERIAL_TYPE", error.code());
        verify(repository, never()).create(any());
        verify(communication, never()).notifyUser(any(), any(), any(), any(), any(), any(), eq(false));
    }

    @Test
    void deniesMaterialDownloadsForUsersOutsideTheSection() {
        UUID user = UUID.randomUUID();
        UUID offering = UUID.randomUUID();
        UUID materialId = UUID.randomUUID();
        when(repository.active(materialId)).thenReturn(new CourseMaterial(
                materialId, offering, "Slides", "", "slides.pdf", "application/pdf",
                100, UUID.randomUUID(), Instant.now(), materialId.toString()));
        when(teaching.isActiveOffering(offering)).thenReturn(true);
        when(identities.isActiveVerifiedProfessor(user)).thenReturn(false);
        when(enrollments.isEnrolled(user, offering)).thenReturn(false);

        CommunicationException error = assertThrows(
                CommunicationException.class, () -> service.download(user, materialId));

        assertEquals("COURSE_MATERIALS_NOT_FOUND", error.code());
    }
}
