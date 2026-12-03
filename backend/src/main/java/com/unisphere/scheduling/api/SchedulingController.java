package com.unisphere.scheduling.api;

import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory.StudentSummary;
import com.unisphere.scheduling.api.SchedulingDtos.*;
import com.unisphere.scheduling.application.SchedulingService;
import com.unisphere.scheduling.domain.SchedulingModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name="Timetable, attendance and resources",description="Conflict-checked class schedules, attendance and resource reservations")
public class SchedulingController {
    private final SchedulingService service;
    public SchedulingController(SchedulingService service){this.service=service;}
    private static UUID userId(Authentication auth){return UUID.fromString(auth.getName());}
    private static boolean professor(Authentication auth){return auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_PROFESSOR"));}

    @GetMapping("/api/v1/resources") @PreAuthorize("isAuthenticated()") @Operation(summary="Search available campus resources")
    public PageResponse<ResourceResponse> resources(@RequestParam(required=false) String kind,@RequestParam(required=false) String status,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.resources(kind,status,page,size),ResourceResponse::from);}
    @PostMapping("/api/v1/admin/resources") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('RESOURCE_MANAGE')") public ResponseEntity<ResourceResponse> createResource(@Valid @RequestBody ResourceRequest request){Resource r=service.createResource(request);return ResponseEntity.created(URI.create("/api/v1/resources/"+r.id())).body(ResourceResponse.from(r));}
    @PutMapping("/api/v1/admin/resources/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('RESOURCE_MANAGE')") public ResourceResponse updateResource(@PathVariable UUID id,@Valid @RequestBody ResourceRequest request){return ResourceResponse.from(service.updateResource(id,request));}
    @DeleteMapping("/api/v1/admin/resources/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('RESOURCE_MANAGE')") public ResponseEntity<Void> archiveResource(@PathVariable UUID id){service.archiveResource(id);return ResponseEntity.noContent().build();}

    @GetMapping("/api/v1/timetable/me") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')") @Operation(summary="View the authenticated student's or professor's timetable")
    public PageResponse<SessionResponse> timetable(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.timetable(userId(auth),!professor(auth),page,size),SessionResponse::from);}
    @GetMapping("/api/v1/admin/sessions") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public PageResponse<SessionResponse> sessions(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.allSessions(page,size),SessionResponse::from);}
    @GetMapping("/api/v1/admin/schedule-series") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public List<ScheduleSeriesResponse> scheduleSeries(@RequestParam UUID semesterId){return service.scheduleSeries(semesterId).stream().map(ScheduleSeriesResponse::from).toList();}
    @PostMapping("/api/v1/admin/schedule-series") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ResponseEntity<ScheduleSeriesResponse> createScheduleSeries(@Valid @RequestBody ScheduleSeriesRequest request){ScheduleSeries s=service.createScheduleSeries(request);return ResponseEntity.created(URI.create("/api/v1/admin/schedule-series/"+s.id())).body(ScheduleSeriesResponse.from(s));}
    @PutMapping("/api/v1/admin/schedule-series/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ScheduleSeriesResponse updateScheduleSeries(@PathVariable UUID id,@Valid @RequestBody ScheduleSeriesRequest request){return ScheduleSeriesResponse.from(service.updateScheduleSeries(id,request));}
    @DeleteMapping("/api/v1/admin/schedule-series/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ResponseEntity<Void> cancelScheduleSeries(@PathVariable UUID id){service.cancelScheduleSeries(id);return ResponseEntity.noContent().build();}
    @GetMapping("/api/v1/admin/schedule-breaks") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public List<ScheduleBreakResponse> scheduleBreaks(@RequestParam UUID semesterId){return service.scheduleBreaks(semesterId).stream().map(ScheduleBreakResponse::from).toList();}
    @PostMapping("/api/v1/admin/schedule-breaks") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ResponseEntity<ScheduleBreakResponse> createScheduleBreak(@Valid @RequestBody ScheduleBreakRequest request){ScheduleBreak b=service.createScheduleBreak(request);return ResponseEntity.created(URI.create("/api/v1/admin/schedule-breaks/"+b.id())).body(ScheduleBreakResponse.from(b));}
    @PutMapping("/api/v1/admin/schedule-breaks/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ScheduleBreakResponse updateScheduleBreak(@PathVariable UUID id,@Valid @RequestBody ScheduleBreakRequest request){return ScheduleBreakResponse.from(service.updateScheduleBreak(id,request));}
    @DeleteMapping("/api/v1/admin/schedule-breaks/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE')") public ResponseEntity<Void> deleteScheduleBreak(@PathVariable UUID id){service.deleteScheduleBreak(id);return ResponseEntity.noContent().build();}
    @PostMapping("/api/v1/sessions") @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE'))") @Operation(summary="Schedule a class for an assigned professor and available room")
    public ResponseEntity<SessionResponse> createSession(Authentication auth,@Valid @RequestBody SessionRequest request){Session s=service.createSession(userId(auth),professor(auth),request);return ResponseEntity.created(URI.create("/api/v1/admin/sessions/"+s.id())).body(SessionResponse.from(s));}
    @DeleteMapping("/api/v1/sessions/{id}") @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE'))") public ResponseEntity<Void> cancelSession(Authentication auth,@PathVariable UUID id){service.cancelSession(id,userId(auth),professor(auth));return ResponseEntity.noContent().build();}

    @GetMapping("/api/v1/sessions/{id}/roster") @PreAuthorize("hasRole('PROFESSOR') or (hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('SCHEDULE_MANAGE'))") public List<StudentSummary> roster(Authentication auth,@PathVariable UUID id){return service.roster(id,userId(auth),professor(auth));}
    @PostMapping("/api/v1/sessions/{id}/attendance") @PreAuthorize("hasRole('PROFESSOR')") @Operation(summary="Record attendance for students enrolled in an assigned class")
    public ResponseEntity<Void> recordAttendance(Authentication auth,@PathVariable UUID id,@Valid @RequestBody AttendanceBatch batch){service.recordAttendance(id,userId(auth),batch);return ResponseEntity.noContent().build();}
    @GetMapping("/api/v1/attendance/me") @PreAuthorize("hasRole('STUDENT')") public PageResponse<AttendanceResponse> attendance(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.myAttendance(userId(auth),page,size),AttendanceResponse::from);}

    @PostMapping("/api/v1/reservations") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')") @Operation(summary="Request a room, lab or equipment reservation")
    public ResponseEntity<ReservationResponse> reserve(Authentication auth,@Valid @RequestBody ReservationRequest request){Reservation r=service.requestReservation(userId(auth),request);return ResponseEntity.created(URI.create("/api/v1/reservations/"+r.id())).body(ReservationResponse.from(r));}
    @GetMapping("/api/v1/reservations/me") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')") public PageResponse<ReservationResponse> myReservations(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.myReservations(userId(auth),page,size),ReservationResponse::from);}
    @PostMapping("/api/v1/reservations/{id}/cancel") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')") public ResponseEntity<Void> cancelReservation(Authentication auth,@PathVariable UUID id){service.cancelReservation(id,userId(auth));return ResponseEntity.noContent().build();}
    @GetMapping("/api/v1/admin/reservations") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('RESERVATION_REVIEW')") public PageResponse<ReservationResponse> pendingReservations(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.pendingReservations(page,size),ReservationResponse::from);}
    @PutMapping("/api/v1/admin/reservations/{id}/decision") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('RESERVATION_REVIEW')") @Operation(summary="Approve or reject a pending resource reservation")
    public ReservationResponse decideReservation(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ReservationDecisionRequest request){return ReservationResponse.from(service.decideReservation(id,userId(auth),request));}

    private static <T,R> PageResponse<R> page(Page<T> page,java.util.function.Function<T,R> map){return new PageResponse<>(page.content().stream().map(map).toList(),page.page(),page.size(),page.totalElements(),page.totalPages());}
}
