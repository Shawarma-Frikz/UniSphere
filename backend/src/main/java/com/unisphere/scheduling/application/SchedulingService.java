package com.unisphere.scheduling.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingDetails;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory.StudentSummary;
import com.unisphere.identity.api.IdentityDirectory;
import com.unisphere.scheduling.api.SchedulingDtos.*;
import com.unisphere.scheduling.domain.SchedulingModels.*;
import com.unisphere.scheduling.infrastructure.SchedulingRepository;

@Service
public class SchedulingService {
    private final SchedulingRepository repository;private final CatalogueTeachingDirectory teaching;
    private final EnrollmentCatalogueDirectory offerings;private final EnrollmentScheduleDirectory enrollments;
    private final IdentityDirectory identities;private final Clock clock;
    private final ZoneId campusZone;
    public SchedulingService(SchedulingRepository repository,CatalogueTeachingDirectory teaching,EnrollmentCatalogueDirectory offerings,
            EnrollmentScheduleDirectory enrollments,IdentityDirectory identities,Clock clock,@Value("${app.scheduling.zone:Africa/Tunis}") String campusZone){this.repository=repository;this.teaching=teaching;this.offerings=offerings;this.enrollments=enrollments;this.identities=identities;this.clock=clock;this.campusZone=ZoneId.of(campusZone);}

    @Transactional(readOnly=true) public Page<Resource> resources(String kind,String status,int page,int size){checkPage(page,size);return repository.resources(clean(kind),clean(status),page,size);}
    @Transactional public Resource createResource(ResourceRequest r){validateResource(r);UUID id=UUID.randomUUID();try{repository.createResource(id,code(r.code()),r.name().trim(),upper(r.kind()),clean(r.location()),r.capacity(),upper(r.status()),clean(r.description()));}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"RESOURCE_CONFLICT","A resource with that code already exists.");}return repository.resource(id);}
    @Transactional public Resource updateResource(UUID id,ResourceRequest r){validateResource(r);Resource current=repository.lockResource(id);if(current==null)throw error(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The resource was not found.");String status=upper(r.status());if(!status.equals("AVAILABLE")&&repository.resourceHasFutureUse(id,clock.instant()))throw error(HttpStatus.CONFLICT,"RESOURCE_IN_USE","A resource with scheduled sessions or active reservations cannot be made unavailable.");try{repository.updateResource(id,code(r.code()),r.name().trim(),upper(r.kind()),clean(r.location()),r.capacity(),status,clean(r.description()));}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"RESOURCE_CONFLICT","The resource update conflicts with an existing record.");}return repository.resource(id);}
    @Transactional public void archiveResource(UUID id){Resource current=repository.lockResource(id);if(current==null)throw error(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The resource was not found.");if(repository.resourceHasFutureUse(id,clock.instant()))throw error(HttpStatus.CONFLICT,"RESOURCE_IN_USE","A resource with future sessions or active reservations cannot be archived.");repository.archiveResource(id,clock.instant());}

    @Transactional public Session createSession(UUID actor,boolean professorActor,SessionRequest request){validRange(request.startsAt(),request.endsAt());if(request.startsAt().isBefore(clock.instant()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"SESSION_MUST_BE_FUTURE","A new class session must be scheduled for a future time.");UUID professor=request.professorUserId();if(professorActor){if(professor!=null&&!professor.equals(actor))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_IDENTITY_MISMATCH","Professors can schedule only their own assigned sessions.");professor=actor;}if(professor==null)throw error(HttpStatus.BAD_REQUEST,"PROFESSOR_REQUIRED","Choose a professor assigned to the course offering.");
        OfferingDetails offering=offerings.findOffering(request.offeringId());if(offering==null||!teaching.isActiveOffering(request.offeringId()))throw error(HttpStatus.NOT_FOUND,"OFFERING_NOT_FOUND","The course offering was not found.");
        Resource resource=repository.lockResource(request.resourceId());if(resource==null)throw error(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The resource was not found.");if(!Set.of("ROOM","LAB").contains(resource.kind()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"RESOURCE_NOT_SCHEDULABLE","Class sessions can use rooms or labs, not equipment.");if(!resource.status().equals("AVAILABLE"))throw error(HttpStatus.CONFLICT,"RESOURCE_UNAVAILABLE","The resource is not available for scheduling.");
        if(!identities.lockActiveVerifiedProfessor(professor)||!teaching.isAssignedProfessor(request.offeringId(),professor))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_NOT_ASSIGNED","The selected professor is not actively assigned to this course offering.");
        List<StudentSummary> roster=enrollments.roster(request.offeringId());for(StudentSummary student:roster.stream().sorted(java.util.Comparator.comparing(StudentSummary::id)).toList())if(!identities.lockActiveVerifiedStudent(student.id()))throw error(HttpStatus.CONFLICT,"STUDENT_ACCOUNT_UNAVAILABLE","An enrolled student account is not active.");
        LocalDateTime localStart=LocalDateTime.ofInstant(request.startsAt(),campusZone),localEnd=LocalDateTime.ofInstant(request.endsAt(),campusZone);
        if(!localStart.toLocalDate().equals(localEnd.toLocalDate())||repository.hasBreakAt(localStart.toLocalDate(),localStart.toLocalTime(),localEnd.toLocalTime()))throw error(HttpStatus.CONFLICT,"SCHEDULE_BREAK_CONFLICT","The class overlaps a scheduled break.");
        if(repository.hasSessionForResourceOverlap(resource.id(),request.startsAt(),request.endsAt(),null))throw error(HttpStatus.CONFLICT,"ROOM_TIME_CONFLICT","The room or lab already has a session during that time.");
        if(repository.hasSessionForProfessorOverlap(professor,request.startsAt(),request.endsAt(),null))throw error(HttpStatus.CONFLICT,"PROFESSOR_TIME_CONFLICT","The professor already has a session during that time.");
        if(repository.hasReservationOverlap(resource.id(),request.startsAt(),request.endsAt(),null))throw error(HttpStatus.CONFLICT,"RESOURCE_RESERVED","An active reservation already uses this resource during that time.");
        for(SessionConflict conflict:repository.overlappingSessions(request.startsAt(),request.endsAt(),null))if(enrollments.hasSharedStudent(request.offeringId(),conflict.offeringId()))throw error(HttpStatus.CONFLICT,"STUDENT_TIME_CONFLICT","At least one student enrolled in both courses has a timetable conflict.");
        UUID id=UUID.randomUUID();try{repository.createSession(id,request.offeringId(),resource.id(),professor,offering.courseCode(),offering.courseTitle(),offering.sectionCode(),request.title().trim(),request.startsAt(),request.endsAt(),clock.instant());}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"SESSION_CONFLICT","The class session conflicts with a related record.");}return repository.session(id);}

    @Transactional(readOnly=true) public List<ScheduleSeries> scheduleSeries(UUID semester){if(repository.semesterDates(semester)==null)throw error(HttpStatus.NOT_FOUND,"SEMESTER_NOT_FOUND","The semester was not found.");return repository.scheduleSeriesForSemester(semester);}
    @Transactional(readOnly=true) public List<ScheduleBreak> scheduleBreaks(UUID semester){if(repository.semesterDates(semester)==null)throw error(HttpStatus.NOT_FOUND,"SEMESTER_NOT_FOUND","The semester was not found.");return repository.scheduleBreaks(semester);}
    @Transactional public ScheduleSeries createScheduleSeries(ScheduleSeriesRequest request){return saveScheduleSeries(UUID.randomUUID(),request,null);}
    @Transactional public ScheduleSeries updateScheduleSeries(UUID id,ScheduleSeriesRequest request){ScheduleSeries current=repository.lockScheduleSeries(id);if(current==null)throw error(HttpStatus.NOT_FOUND,"SCHEDULE_SERIES_NOT_FOUND","The weekly class was not found.");if(repository.hasFutureAttendance(id,clock.instant()))throw error(HttpStatus.CONFLICT,"SCHEDULE_HAS_ATTENDANCE","This weekly class has attendance recorded. Its future schedule cannot be changed.");return saveScheduleSeries(id,request,id);}
    private ScheduleSeries saveScheduleSeries(UUID id,ScheduleSeriesRequest request,UUID replacingSeries){
        if(!request.endsAt().isAfter(request.startsAt()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_TIME_RANGE","The end time must be after the start time.");
        if(request.endsOn().isBefore(request.startsOn()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_DATE_RANGE","The end date must be on or after the start date.");
        SemesterDateRange semester=repository.semesterDatesForOffering(request.offeringId());if(semester==null)throw error(HttpStatus.NOT_FOUND,"OFFERING_NOT_FOUND","The course offering was not found.");
        if(request.startsOn().isBefore(semester.startsOn())||request.endsOn().isAfter(semester.endsOn()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"SCHEDULE_OUTSIDE_SEMESTER","The weekly class dates must stay within the course semester.");
        Resource resource=repository.lockResource(request.resourceId());if(resource==null)throw error(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The room or lab was not found.");
        if(!Set.of("ROOM","LAB").contains(resource.kind()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"RESOURCE_NOT_SCHEDULABLE","Class sessions can use rooms or labs, not equipment.");
        if(!resource.status().equals("AVAILABLE"))throw error(HttpStatus.CONFLICT,"RESOURCE_UNAVAILABLE","The room or lab is not available for scheduling.");
        OfferingDetails offering=offerings.findOffering(request.offeringId());if(offering==null||!teaching.isActiveOffering(request.offeringId()))throw error(HttpStatus.NOT_FOUND,"OFFERING_NOT_FOUND","The course offering was not found.");
        UUID professor=request.professorUserId();
        if(!identities.lockActiveVerifiedProfessor(professor)||!teaching.isAssignedProfessor(request.offeringId(),professor))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_NOT_ASSIGNED","The selected professor is not actively assigned to this course offering.");
        List<StudentSummary> roster=enrollments.roster(request.offeringId());for(StudentSummary student:roster.stream().sorted(java.util.Comparator.comparing(StudentSummary::id)).toList())if(!identities.lockActiveVerifiedStudent(student.id()))throw error(HttpStatus.CONFLICT,"STUDENT_ACCOUNT_UNAVAILABLE","An enrolled student account is not active.");
        if(repository.hasSeriesBreakOverlap(semester.id(),request.dayOfWeek(),request.startsOn(),request.endsOn(),request.startsAt(),request.endsAt(),null,replacingSeries))throw error(HttpStatus.CONFLICT,"SCHEDULE_BREAK_CONFLICT","The weekly class overlaps a break block.");
        LocalDate today=LocalDate.now(clock.withZone(campusZone));LocalDate first=request.startsOn().isBefore(today)?today:request.startsOn();
        first=first.plusDays((request.dayOfWeek()-first.getDayOfWeek().getValue()+7)%7);
        List<Instant[]> occurrences=new java.util.ArrayList<>();
        for(LocalDate date=first;!date.isAfter(request.endsOn());date=date.plusWeeks(1)){
            Instant start=LocalDateTime.of(date,request.startsAt()).atZone(campusZone).toInstant();Instant end=LocalDateTime.of(date,request.endsAt()).atZone(campusZone).toInstant();
            if(start.isBefore(clock.instant()))continue;
            if(repository.hasSessionForResourceOverlap(resource.id(),start,end,null,replacingSeries))throw error(HttpStatus.CONFLICT,"ROOM_TIME_CONFLICT","The room or lab already has a session during one of these weeks.");
            if(repository.hasSessionForProfessorOverlap(professor,start,end,null,replacingSeries))throw error(HttpStatus.CONFLICT,"PROFESSOR_TIME_CONFLICT","The professor already has a session during one of these weeks.");
            if(repository.hasReservationOverlap(resource.id(),start,end,null))throw error(HttpStatus.CONFLICT,"RESOURCE_RESERVED","An active reservation uses the room or lab during one of these weeks.");
            for(SessionConflict conflict:repository.overlappingSessionsExcludingSeries(start,end,replacingSeries))if(enrollments.hasSharedStudent(request.offeringId(),conflict.offeringId()))throw error(HttpStatus.CONFLICT,"STUDENT_TIME_CONFLICT","At least one student enrolled in both courses has a timetable conflict.");
            occurrences.add(new Instant[]{start,end});
        }
        Instant now=clock.instant();
        if(replacingSeries==null)repository.createScheduleSeries(id,request.offeringId(),resource.id(),professor,request.title().trim(),request.startsOn(),request.endsOn(),request.dayOfWeek(),request.startsAt(),request.endsAt(),now);
        else{repository.cancelFutureSeriesSessions(id,now);repository.updateScheduleSeries(id,request.offeringId(),resource.id(),professor,request.title().trim(),request.startsOn(),request.endsOn(),request.dayOfWeek(),request.startsAt(),request.endsAt(),now);}
        for(Instant[] occurrence:occurrences){UUID sessionId=UUID.randomUUID();try{repository.createSeriesSession(sessionId,id,request.offeringId(),resource.id(),professor,offering.courseCode(),offering.courseTitle(),offering.sectionCode(),request.title().trim(),occurrence[0],occurrence[1],now);}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"SESSION_CONFLICT","The weekly class conflicts with another schedule.");}}
        return repository.scheduleSeries(id);
    }
    @Transactional public void cancelScheduleSeries(UUID id){ScheduleSeries series=repository.lockScheduleSeries(id);if(series==null)throw error(HttpStatus.NOT_FOUND,"SCHEDULE_SERIES_NOT_FOUND","The weekly class was not found.");repository.cancelScheduleSeries(id,clock.instant());}

    @Transactional public ScheduleBreak createScheduleBreak(ScheduleBreakRequest request){return saveScheduleBreak(UUID.randomUUID(),request,null);}
    @Transactional public ScheduleBreak updateScheduleBreak(UUID id,ScheduleBreakRequest request){if(repository.lockScheduleBreak(id)==null)throw error(HttpStatus.NOT_FOUND,"SCHEDULE_BREAK_NOT_FOUND","The break block was not found.");return saveScheduleBreak(id,request,id);}
    private ScheduleBreak saveScheduleBreak(UUID id,ScheduleBreakRequest request,UUID replacingBreak){
        if(!request.endsAt().isAfter(request.startsAt()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_TIME_RANGE","The end time must be after the start time.");
        if(request.endsOn().isBefore(request.startsOn()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_DATE_RANGE","The end date must be on or after the start date.");
        SemesterDateRange semester=repository.semesterDates(request.semesterId());if(semester==null)throw error(HttpStatus.NOT_FOUND,"SEMESTER_NOT_FOUND","The semester was not found.");
        if(request.startsOn().isBefore(semester.startsOn())||request.endsOn().isAfter(semester.endsOn()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"BREAK_OUTSIDE_SEMESTER","Break dates must stay within the semester.");
        if(repository.hasSeriesBreakOverlap(semester.id(),request.dayOfWeek(),request.startsOn(),request.endsOn(),request.startsAt(),request.endsAt(),replacingBreak,null))throw error(HttpStatus.CONFLICT,"SCHEDULE_BREAK_CONFLICT","This break overlaps another break or a scheduled weekly class.");
        LocalDate occurrence=request.startsOn().plusDays((request.dayOfWeek()-request.startsOn().getDayOfWeek().getValue()+7)%7);
        for(LocalDate date=occurrence;!date.isAfter(request.endsOn());date=date.plusWeeks(1)){
            Instant start=LocalDateTime.of(date,request.startsAt()).atZone(campusZone).toInstant();Instant end=LocalDateTime.of(date,request.endsAt()).atZone(campusZone).toInstant();
            if(repository.hasStandaloneSessionOverlap(start,end))throw error(HttpStatus.CONFLICT,"SCHEDULE_BREAK_CONFLICT","This break overlaps an existing class session.");
        }
        Instant now=clock.instant();if(replacingBreak==null)repository.createScheduleBreak(id,semester.id(),request.title().trim(),request.startsOn(),request.endsOn(),request.dayOfWeek(),request.startsAt(),request.endsAt(),now);else repository.updateScheduleBreak(id,request.title().trim(),request.startsOn(),request.endsOn(),request.dayOfWeek(),request.startsAt(),request.endsAt(),now);
        return repository.scheduleBreak(id);
    }
    @Transactional public void deleteScheduleBreak(UUID id){if(repository.lockScheduleBreak(id)==null)throw error(HttpStatus.NOT_FOUND,"SCHEDULE_BREAK_NOT_FOUND","The break block was not found.");repository.deleteScheduleBreak(id);}

    @Transactional(readOnly=true) public Page<Session> timetable(UUID user,boolean student,int page,int size){checkPage(page,size);List<UUID> ids=student?enrollments.enrolledOfferings(user):teaching.assignedOfferings(user);return repository.sessionsForOfferings(ids,page,size);}
    @Transactional(readOnly=true) public Page<Session> allSessions(int page,int size){checkPage(page,size);return repository.allSessions(page,size);}
    @Transactional public void cancelSession(UUID id,UUID actor,boolean professorActor){Session session=repository.lockSession(id);if(session==null||session.cancelledAt()!=null)throw error(HttpStatus.NOT_FOUND,"SESSION_NOT_FOUND","The class session was not found.");if(professorActor&&(!session.professorId().equals(actor)||!teaching.isAssignedProfessor(session.offeringId(),actor)))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_NOT_ASSIGNED","You may manage only sessions for courses assigned to you.");repository.cancelSession(id,clock.instant());}

    @Transactional(readOnly=true) public List<StudentSummary> roster(UUID sessionId,UUID actor,boolean professorActor){Session session=repository.session(sessionId);if(session==null||session.cancelledAt()!=null)throw error(HttpStatus.NOT_FOUND,"SESSION_NOT_FOUND","The class session was not found.");if(professorActor&&(!session.professorId().equals(actor)||!teaching.isAssignedProfessor(session.offeringId(),actor)))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_NOT_ASSIGNED","You may view rosters only for courses assigned to you.");return enrollments.roster(session.offeringId());}
    @Transactional public void recordAttendance(UUID sessionId,UUID actor,AttendanceBatch batch){Session session=repository.lockSession(sessionId);if(session==null||session.cancelledAt()!=null)throw error(HttpStatus.NOT_FOUND,"SESSION_NOT_FOUND","The class session was not found.");if(!session.professorId().equals(actor)||!teaching.isAssignedProfessor(session.offeringId(),actor))throw error(HttpStatus.FORBIDDEN,"PROFESSOR_NOT_ASSIGNED","Only the professor assigned to this session can record attendance.");Set<UUID> ids=new HashSet<>();for(AttendanceEntry entry:batch.records()){if(!ids.add(entry.studentId()))throw error(HttpStatus.BAD_REQUEST,"DUPLICATE_ATTENDANCE_STUDENT","Each student may appear only once in an attendance submission.");if(!enrollments.isEnrolled(entry.studentId(),session.offeringId()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"STUDENT_NOT_ENROLLED","Attendance can be recorded only for a student enrolled in the session's course.");}Instant now=clock.instant();for(AttendanceEntry entry:batch.records())repository.saveAttendance(UUID.randomUUID(),sessionId,entry.studentId(),entry.status().name(),clean(entry.note()),actor,now);}
    @Transactional(readOnly=true) public Page<Attendance> myAttendance(UUID student,int page,int size){checkPage(page,size);return repository.studentAttendance(student,page,size);}

    @Transactional public Reservation requestReservation(UUID requester,ReservationRequest request){validRange(request.startsAt(),request.endsAt());if(request.startsAt().isBefore(clock.instant()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"RESERVATION_MUST_BE_FUTURE","A resource reservation must start in the future.");Resource resource=repository.lockResource(request.resourceId());if(resource==null)throw error(HttpStatus.NOT_FOUND,"RESOURCE_NOT_FOUND","The resource was not found.");if(!resource.status().equals("AVAILABLE"))throw error(HttpStatus.CONFLICT,"RESOURCE_UNAVAILABLE","The resource is not available for reservation.");if(repository.hasReservationOverlap(resource.id(),request.startsAt(),request.endsAt(),null)||isSchedulable(resource)&&repository.hasSessionForResourceOverlap(resource.id(),request.startsAt(),request.endsAt(),null))throw error(HttpStatus.CONFLICT,"RESOURCE_TIME_CONFLICT","The resource is already booked during that time.");UUID id=UUID.randomUUID();repository.createReservation(id,resource.id(),requester,request.purpose().trim(),request.startsAt(),request.endsAt(),clock.instant());return repository.reservation(id);}
    @Transactional(readOnly=true) public Page<Reservation> myReservations(UUID requester,int page,int size){checkPage(page,size);return repository.myReservations(requester,page,size);}
    @Transactional(readOnly=true) public Page<Reservation> pendingReservations(int page,int size){checkPage(page,size);return repository.pendingReservations(page,size);}
    @Transactional public Reservation decideReservation(UUID id,UUID reviewer,ReservationDecisionRequest request){Reservation initial=repository.reservation(id);if(initial==null)throw error(HttpStatus.NOT_FOUND,"RESERVATION_NOT_FOUND","The reservation was not found.");Resource resource=repository.lockResource(initial.resourceId());if(resource==null)throw error(HttpStatus.CONFLICT,"RESOURCE_UNAVAILABLE","The reserved resource is no longer available.");Reservation reservation=repository.lockReservation(id);if(reservation==null)throw error(HttpStatus.NOT_FOUND,"RESERVATION_NOT_FOUND","The reservation was not found.");if(!reservation.status().equals("PENDING"))throw error(HttpStatus.CONFLICT,"RESERVATION_ALREADY_DECIDED","Only pending reservations can be reviewed.");String status=request.decision().name().equals("APPROVE")?"APPROVED":"REJECTED";if(status.equals("APPROVED")&&(repository.hasReservationOverlap(resource.id(),reservation.startsAt(),reservation.endsAt(),id)||isSchedulable(resource)&&repository.hasSessionForResourceOverlap(resource.id(),reservation.startsAt(),reservation.endsAt(),null)))throw error(HttpStatus.CONFLICT,"RESOURCE_TIME_CONFLICT","The resource is already booked during that time.");repository.decideReservation(id,reviewer,status,clean(request.note()),clock.instant());return repository.reservation(id);}
    @Transactional public void cancelReservation(UUID id,UUID requester){Reservation initial=repository.reservation(id);if(initial==null||!initial.requesterId().equals(requester))throw error(HttpStatus.NOT_FOUND,"RESERVATION_NOT_FOUND","The reservation was not found.");Resource resource=repository.lockResource(initial.resourceId());if(resource==null)throw error(HttpStatus.CONFLICT,"RESOURCE_UNAVAILABLE","The resource is no longer available.");Reservation current=repository.lockReservation(id);if(current==null||!current.requesterId().equals(requester))throw error(HttpStatus.NOT_FOUND,"RESERVATION_NOT_FOUND","The reservation was not found.");if(!Set.of("PENDING","APPROVED").contains(current.status()))throw error(HttpStatus.CONFLICT,"RESERVATION_CANNOT_BE_CANCELLED","Only pending or approved reservations can be cancelled.");repository.cancelReservation(id,clock.instant());}

    private static boolean isSchedulable(Resource resource){return Set.of("ROOM","LAB").contains(resource.kind());}
    private static void validateResource(ResourceRequest r){if(!Set.of("ROOM","LAB","EQUIPMENT").contains(upper(r.kind())))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_RESOURCE_KIND","Resource kind must be ROOM, LAB or EQUIPMENT.");if(!Set.of("AVAILABLE","MAINTENANCE","RETIRED").contains(upper(r.status())))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_RESOURCE_STATUS","Resource status must be AVAILABLE, MAINTENANCE or RETIRED.");}
    private static void validRange(Instant start,Instant end){if(!end.isAfter(start))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_TIME_RANGE","The end time must be after the start time.");}
    private static void checkPage(int page,int size){if(page<0||size<1||size>100)throw error(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Page must be non-negative and size must be between 1 and 100.");}
    private static String upper(String value){return value==null?null:value.trim().toUpperCase(Locale.ROOT);}private static String code(String value){return upper(value);}private static String clean(String value){return value==null||value.isBlank()?null:value.trim();}
    private static SchedulingException error(HttpStatus status,String code,String detail){return new SchedulingException(status,code,detail);}
}
