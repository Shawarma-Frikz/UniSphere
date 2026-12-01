package com.unisphere.enrollment.api;

import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingDetails;
import com.unisphere.enrollment.api.EnrollmentDtos.*;
import com.unisphere.enrollment.application.EnrollmentService;
import com.unisphere.enrollment.domain.EnrollmentModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name="Enrollment",description="Student course eligibility, enrollment, personal records and confirmations")
public class EnrollmentController {
    private final EnrollmentService service;
    public EnrollmentController(EnrollmentService service){this.service=service;}
    private static UUID userId(Authentication auth){return UUID.fromString(auth.getName());}
    @GetMapping("/api/v1/enrollments/eligible-offerings") @PreAuthorize("hasRole('STUDENT')") @Operation(summary="List offerings the current student can enroll in")
    public PageResponse<EligibleOffering> eligible(Authentication auth,@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){Page<OfferingDetails> p=service.eligible(userId(auth),q,page,size);return new PageResponse<>(p.content().stream().map(o->new EligibleOffering(o.id(),o.courseId(),o.courseCode(),o.courseTitle(),o.credits(),o.semesterId(),o.semesterName(),o.sectionCode(),o.capacity(),o.seatsTaken())).toList(),p.page(),p.size(),p.totalElements(),p.totalPages());}
    @PostMapping("/api/v1/enrollments") @PreAuthorize("hasRole('STUDENT')") @Operation(summary="Enroll the current student in an eligible offering")
    public ResponseEntity<EnrollmentResponse> enroll(Authentication auth,@Valid @RequestBody EnrollRequest request){Enrollment value=service.enroll(userId(auth),request.offeringId());return ResponseEntity.created(URI.create("/api/v1/enrollments/"+value.id())).body(EnrollmentResponse.from(value));}
    @GetMapping("/api/v1/enrollments/me") @PreAuthorize("hasRole('STUDENT')") public PageResponse<EnrollmentResponse> mine(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){Page<Enrollment> p=service.mine(userId(auth),page,size);return new PageResponse<>(p.content().stream().map(EnrollmentResponse::from).toList(),p.page(),p.size(),p.totalElements(),p.totalPages());}
    @GetMapping("/api/v1/enrollments/{id}") @PreAuthorize("hasRole('STUDENT')") public EnrollmentResponse mine(@PathVariable UUID id,Authentication auth){return EnrollmentResponse.from(service.mine(id,userId(auth)));}
    @GetMapping("/api/v1/enrollments/notifications/me") @PreAuthorize("hasRole('STUDENT')") public PageResponse<ConfirmationResponse> confirmations(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){Page<Confirmation> p=service.confirmations(userId(auth),page,size);return new PageResponse<>(p.content().stream().map(ConfirmationResponse::from).toList(),p.page(),p.size(),p.totalElements(),p.totalPages());}
    @GetMapping("/api/v1/admin/enrollment-windows") @PreAuthorize("hasAuthority('ENROLLMENT_WINDOW_MANAGE')") public PageResponse<WindowResponse> windows(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){Page<Window> p=service.windows(page,size);return new PageResponse<>(p.content().stream().map(WindowResponse::from).toList(),p.page(),p.size(),p.totalElements(),p.totalPages());}
    @PostMapping("/api/v1/admin/enrollment-windows") @PreAuthorize("hasAuthority('ENROLLMENT_WINDOW_MANAGE')") public ResponseEntity<WindowResponse> createWindow(@Valid @RequestBody WindowRequest request){Window value=service.createWindow(request);return ResponseEntity.created(URI.create("/api/v1/admin/enrollment-windows/"+value.id())).body(WindowResponse.from(value));}
    @PutMapping("/api/v1/admin/enrollment-windows/{id}") @PreAuthorize("hasAuthority('ENROLLMENT_WINDOW_MANAGE')") public WindowResponse updateWindow(@PathVariable UUID id,@Valid @RequestBody WindowRequest request){return WindowResponse.from(service.updateWindow(id,request));}
    @DeleteMapping("/api/v1/admin/enrollment-windows/{id}") @PreAuthorize("hasAuthority('ENROLLMENT_WINDOW_MANAGE')") public ResponseEntity<Void> cancelWindow(@PathVariable UUID id){service.cancelWindow(id);return ResponseEntity.noContent().build();}
}
