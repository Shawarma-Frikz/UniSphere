package com.unisphere.catalogue.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class CatalogueModels {
    private CatalogueModels() {}
    public record Faculty(UUID id, String code, String name, String description, Instant archivedAt) {}
    public record Department(UUID id, UUID facultyId, String facultyName, String code, String name, String description, Instant archivedAt) {}
    public record AcademicYear(UUID id, String name, LocalDate startsOn, LocalDate endsOn, Instant archivedAt) {}
    public record Semester(UUID id, UUID academicYearId, String academicYearName, String code, String name, LocalDate startsOn, LocalDate endsOn, Instant archivedAt) {}
    public record Course(UUID id, UUID departmentId, String departmentName, String code, String title, String description, int credits, List<UUID> prerequisiteIds, Instant archivedAt) {}
    public record Offering(UUID id, UUID courseId, String courseCode, String courseTitle, UUID semesterId, String semesterName, String sectionCode, int capacity, List<UUID> professorIds, Instant archivedAt) {}
    public record Page<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
}
