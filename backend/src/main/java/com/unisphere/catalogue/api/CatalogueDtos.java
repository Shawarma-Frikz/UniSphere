package com.unisphere.catalogue.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class CatalogueDtos {
    private CatalogueDtos() {}
    public record FacultyRequest(@NotBlank @Size(max=24) String code, @NotBlank @Size(max=160) String name, @Size(max=1000) String description) {}
    public record DepartmentRequest(@NotNull UUID facultyId, @NotBlank @Size(max=24) String code, @NotBlank @Size(max=160) String name, @Size(max=1000) String description) {}
    public record AcademicYearRequest(@NotBlank @Size(max=32) String name, @NotNull LocalDate startsOn, @NotNull LocalDate endsOn) {}
    public record SemesterRequest(@NotNull UUID academicYearId, @NotBlank @Size(max=24) String code, @NotBlank @Size(max=100) String name, @NotNull LocalDate startsOn, @NotNull LocalDate endsOn) {}
    public record CourseRequest(@NotNull UUID departmentId, @NotBlank @Size(max=32) String code, @NotBlank @Size(max=200) String title, @Size(max=2000) String description, @Min(1) @Max(30) int credits, List<@NotNull UUID> prerequisiteIds) {}
    public record OfferingRequest(@NotNull UUID courseId, @NotNull UUID semesterId, @NotBlank @Size(max=24) String sectionCode, @Positive int capacity, @Size(max=20) List<@NotNull UUID> professorIds) {}
    public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
}
