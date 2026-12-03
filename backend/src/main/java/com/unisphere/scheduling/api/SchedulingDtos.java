package com.unisphere.scheduling.api;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import com.unisphere.scheduling.domain.SchedulingModels.*;

public final class SchedulingDtos {
    private SchedulingDtos(){}
    public record ResourceRequest(@NotBlank @Size(max=32) String code,@NotBlank @Size(max=160) String name,
            @NotBlank String kind,@Size(max=240) String location,@Positive int capacity,@NotBlank String status,@Size(max=1000) String description){}
    public record SessionRequest(@NotNull UUID offeringId,@NotNull UUID resourceId,UUID professorUserId,
            @NotBlank @Size(max=160) String title,@NotNull Instant startsAt,@NotNull Instant endsAt){}
    public record ScheduleSeriesRequest(@NotNull UUID offeringId,@NotNull UUID resourceId,
            @NotNull UUID professorUserId,@NotBlank @Size(max=160) String title,
            @NotNull LocalDate startsOn,@NotNull LocalDate endsOn,
            @NotNull @Min(1) @Max(7) Integer dayOfWeek,@NotNull LocalTime startsAt,@NotNull LocalTime endsAt){}
    public record ScheduleBreakRequest(@NotNull UUID semesterId,@NotBlank @Size(max=120) String title,
            @NotNull LocalDate startsOn,@NotNull LocalDate endsOn,
            @NotNull @Min(1) @Max(7) Integer dayOfWeek,@NotNull LocalTime startsAt,@NotNull LocalTime endsAt){}
    public enum AttendanceStatus{PRESENT,ABSENT,LATE,EXCUSED}
    public record AttendanceEntry(@NotNull UUID studentId,@NotNull AttendanceStatus status,@Size(max=500) String note){}
    public record AttendanceBatch(@NotEmpty @Size(max=200) List<@Valid AttendanceEntry> records){}
    public record ReservationRequest(@NotNull UUID resourceId,@NotBlank @Size(max=500) String purpose,@NotNull Instant startsAt,@NotNull Instant endsAt){}
    public enum ReservationDecision{APPROVE,REJECT}
    public record ReservationDecisionRequest(@NotNull ReservationDecision decision,@Size(max=500) String note){}
    public record ResourceResponse(UUID id,String code,String name,String kind,String location,int capacity,String status,String description,Instant archivedAt){public static ResourceResponse from(Resource r){return new ResourceResponse(r.id(),r.code(),r.name(),r.kind(),r.location(),r.capacity(),r.status(),r.description(),r.archivedAt());}}
    public record SessionResponse(UUID id,UUID offeringId,UUID resourceId,UUID professorId,String courseCode,String courseTitle,String sectionCode,String title,Instant startsAt,Instant endsAt,String resourceCode,String resourceName,String resourceLocation){public static SessionResponse from(Session s){return new SessionResponse(s.id(),s.offeringId(),s.resourceId(),s.professorId(),s.courseCode(),s.courseTitle(),s.sectionCode(),s.title(),s.startsAt(),s.endsAt(),s.resourceCode(),s.resourceName(),s.resourceLocation());}}
    public record ScheduleSeriesResponse(UUID id,UUID offeringId,UUID resourceId,UUID professorUserId,String title,
            LocalDate startsOn,LocalDate endsOn,int dayOfWeek,LocalTime startsAt,LocalTime endsAt){
        public static ScheduleSeriesResponse from(ScheduleSeries s){return new ScheduleSeriesResponse(s.id(),s.offeringId(),s.resourceId(),s.professorId(),s.title(),s.startsOn(),s.endsOn(),s.dayOfWeek(),s.startsAt(),s.endsAt());}
    }
    public record ScheduleBreakResponse(UUID id,UUID semesterId,String title,LocalDate startsOn,LocalDate endsOn,
            int dayOfWeek,LocalTime startsAt,LocalTime endsAt){
        public static ScheduleBreakResponse from(ScheduleBreak b){return new ScheduleBreakResponse(b.id(),b.semesterId(),b.title(),b.startsOn(),b.endsOn(),b.dayOfWeek(),b.startsAt(),b.endsAt());}
    }
    public record AttendanceResponse(UUID id,UUID sessionId,UUID studentId,String studentName,String status,String note,Instant recordedAt,String courseCode,String courseTitle,String sectionCode,Instant startsAt,Instant endsAt){public static AttendanceResponse from(Attendance a){return new AttendanceResponse(a.id(),a.sessionId(),a.studentId(),a.studentName(),a.status(),a.note(),a.recordedAt(),a.courseCode(),a.courseTitle(),a.sectionCode(),a.startsAt(),a.endsAt());}}
    public record ReservationResponse(UUID id,UUID resourceId,String resourceCode,String resourceName,UUID requesterId,String purpose,Instant startsAt,Instant endsAt,String status,UUID reviewedBy,String reviewNote,Instant createdAt,Instant updatedAt){public static ReservationResponse from(Reservation r){return new ReservationResponse(r.id(),r.resourceId(),r.resourceCode(),r.resourceName(),r.requesterId(),r.purpose(),r.startsAt(),r.endsAt(),r.status(),r.reviewedBy(),r.reviewNote(),r.createdAt(),r.updatedAt());}}
    public record PageResponse<T>(List<T> content,int page,int size,long totalElements,int totalPages){}
}
