package com.unisphere;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingDetails;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingPage;
import com.unisphere.enrollment.api.EnrollmentDtos.WindowRequest;
import com.unisphere.enrollment.application.EnrollmentException;
import com.unisphere.enrollment.application.EnrollmentService;
import com.unisphere.enrollment.domain.EnrollmentModels.Window;
import com.unisphere.enrollment.infrastructure.EnrollmentRepository;

@ExtendWith(MockitoExtension.class)
class EnrollmentServiceTest {
    @Mock EnrollmentRepository repository;
    @Mock EnrollmentCatalogueDirectory catalogue;

    @Test void rejectsInvalidWindowBeforePersistence() {
        EnrollmentService service=new EnrollmentService(repository,catalogue,Clock.systemUTC());
        Instant opens=Instant.parse("2027-01-02T00:00:00Z"),closes=Instant.parse("2027-01-01T00:00:00Z");
        EnrollmentException error=assertThrows(EnrollmentException.class,()->service.createWindow(new WindowRequest(UUID.randomUUID(),opens,closes,18)));
        assertEquals("INVALID_REGISTRATION_WINDOW",error.code());verifyNoInteractions(repository);
    }

    @Test void eligibilityUsesOpenWindowsPrerequisitesDuplicatesCapacityAndCreditRules() {
        Instant now=Instant.parse("2027-01-01T12:00:00Z");Clock clock=Clock.fixed(now,ZoneOffset.UTC);EnrollmentService service=new EnrollmentService(repository,catalogue,clock);
        UUID student=UUID.randomUUID(),semester=UUID.randomUUID(),eligibleId=UUID.randomUUID(),blockedId=UUID.randomUUID(),required=UUID.randomUUID();
        when(repository.openWindows(now)).thenReturn(List.of(new Window(UUID.randomUUID(),semester,now.minusSeconds(60),now.plusSeconds(60),18,null)));
        when(repository.completedCourses(student)).thenReturn(List.of());when(repository.hasCourse(eq(student),any(UUID.class),eq(semester))).thenReturn(false);when(repository.credits(student,semester)).thenReturn(0);
        OfferingDetails eligible=new OfferingDetails(eligibleId,UUID.randomUUID(),"CS101","Intro",3,semester,"Fall","A",20,0,List.of());
        OfferingDetails blocked=new OfferingDetails(blockedId,UUID.randomUUID(),"CS201","Advanced",3,semester,"A","A",20,0,List.of(required));
        when(catalogue.offerings(semester,null,0,100)).thenReturn(new OfferingPage(List.of(eligible,blocked),2));
        assertEquals(List.of(eligible),service.eligible(student,null,0,20).content());
    }
}
