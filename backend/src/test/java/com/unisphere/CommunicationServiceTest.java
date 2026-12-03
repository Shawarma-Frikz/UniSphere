package com.unisphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.common.api.AuditTrail;
import com.unisphere.communication.api.CommunicationDtos.CourseAnnouncementRequest;
import com.unisphere.communication.application.CommunicationEmailSender;
import com.unisphere.communication.application.CommunicationException;
import com.unisphere.communication.application.CommunicationService;
import com.unisphere.communication.infrastructure.CommunicationRepository;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;
import com.unisphere.identity.api.IdentityDirectory;

@ExtendWith(MockitoExtension.class)
class CommunicationServiceTest {
    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");
    @Mock CommunicationRepository repository;
    @Mock IdentityDirectory identities;
    @Mock AuditTrail audit;
    @Mock CommunicationEmailSender email;
    @Mock CatalogueTeachingDirectory teaching;
    @Mock EnrollmentScheduleDirectory enrollments;

    private CommunicationService service;

    @BeforeEach
    void setUp() {
        service = new CommunicationService(
                repository, identities, audit, email,
                Clock.fixed(NOW, ZoneOffset.UTC), teaching, enrollments);
    }

    @Test
    void courseAnnouncementNotifiesOnlyStudentsOnTheAssignedOffering() {
        UUID professor = UUID.randomUUID();
        UUID offering = UUID.randomUUID();
        UUID studentA = UUID.randomUUID();
        UUID studentB = UUID.randomUUID();
        when(identities.isActiveVerifiedProfessor(professor)).thenReturn(true);
        when(teaching.isActiveOffering(offering)).thenReturn(true);
        when(teaching.isAssignedProfessor(offering, professor)).thenReturn(true);
        when(enrollments.roster(offering)).thenReturn(List.of(
                new EnrollmentScheduleDirectory.StudentSummary(studentA, "Student A"),
                new EnrollmentScheduleDirectory.StudentSummary(studentB, "Student B")));
        when(identities.activeVerifiedContact(studentA)).thenReturn(Optional.of(contact(studentA)));
        when(identities.activeVerifiedContact(studentB)).thenReturn(Optional.of(contact(studentB)));
        when(repository.inAppEnabled(studentA)).thenReturn(true);
        when(repository.inAppEnabled(studentB)).thenReturn(true);
        service.publishForOffering(
                professor, offering,
                new CourseAnnouncementRequest("Room change", "Meet in room 12.", false));

        ArgumentCaptor<UUID> recipients = ArgumentCaptor.forClass(UUID.class);
        verify(repository).announcement(any(), eq("Room change"), eq("Meet in room 12."),
                eq(professor), eq(offering), eq(NOW));
        verify(repository, times(2)).notification(
                any(), recipients.capture(), eq("COURSE_ANNOUNCEMENT"),
                eq("Room change"), eq("Meet in room 12."), eq("ANNOUNCEMENT"), any(), eq(NOW));
        assertEquals(Set.of(studentA, studentB), Set.copyOf(recipients.getAllValues()));
        verify(repository).announcementAudiences(any(), eq(Set.of("STUDENT")));
        verify(identities, never()).activeVerifiedUsersWithAnyRole(anySet());
        verify(repository, never()).queueEmail(any(), any(), any(), any(), any());
    }

    @Test
    void professorCannotPublishToAnUnassignedOffering() {
        UUID professor = UUID.randomUUID();
        UUID offering = UUID.randomUUID();
        when(identities.isActiveVerifiedProfessor(professor)).thenReturn(true);
        when(teaching.isActiveOffering(offering)).thenReturn(true);
        when(teaching.isAssignedProfessor(offering, professor)).thenReturn(false);

        CommunicationException error = assertThrows(
                CommunicationException.class,
                () -> service.publishForOffering(
                        professor, offering,
                        new CourseAnnouncementRequest("Update", "Message", false)));

        assertEquals("OFFERING_NOT_FOUND", error.code());
        verifyNoInteractions(repository);
        verifyNoInteractions(enrollments, audit);
        verify(identities, never()).activeVerifiedContact(any());
    }

    private static IdentityDirectory.UserContact contact(UUID id) {
        return new IdentityDirectory.UserContact(id, "student@unisphere.edu", "Student", Set.of("STUDENT"));
    }
}
