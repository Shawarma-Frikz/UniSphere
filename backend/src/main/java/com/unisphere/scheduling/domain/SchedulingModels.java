package com.unisphere.scheduling.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class SchedulingModels {
    private SchedulingModels(){}
    public record Resource(UUID id,String code,String name,String kind,String location,int capacity,String status,String description,Instant archivedAt){}
    public record Session(UUID id,UUID offeringId,UUID resourceId,UUID professorId,String courseCode,String courseTitle,String sectionCode,String title,Instant startsAt,Instant endsAt,Instant cancelledAt,String resourceCode,String resourceName,String resourceLocation){}
    public record Attendance(UUID id,UUID sessionId,UUID studentId,String studentName,String status,String note,Instant recordedAt,String courseCode,String courseTitle,String sectionCode,Instant startsAt,Instant endsAt){}
    public record Reservation(UUID id,UUID resourceId,String resourceCode,String resourceName,UUID requesterId,String purpose,Instant startsAt,Instant endsAt,String status,UUID reviewedBy,String reviewNote,Instant createdAt,Instant updatedAt){}
    public record SessionConflict(UUID id,UUID offeringId,UUID professorId,UUID resourceId){}
    public record SemesterDateRange(UUID id,LocalDate startsOn,LocalDate endsOn){}
    public record ScheduleSeries(UUID id,UUID offeringId,UUID resourceId,UUID professorId,String title,
            LocalDate startsOn,LocalDate endsOn,int dayOfWeek,LocalTime startsAt,LocalTime endsAt){}
    public record ScheduleBreak(UUID id,UUID semesterId,String title,LocalDate startsOn,LocalDate endsOn,
            int dayOfWeek,LocalTime startsAt,LocalTime endsAt){}
    public record Page<T>(List<T> content,int page,int size,long totalElements,int totalPages){}
}
