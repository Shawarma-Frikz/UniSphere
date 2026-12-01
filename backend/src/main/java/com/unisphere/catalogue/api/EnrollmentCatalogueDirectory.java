package com.unisphere.catalogue.api;

import java.util.List;
import java.util.UUID;

/** Narrow read/reservation contract used by enrollment without exposing catalogue persistence. */
public interface EnrollmentCatalogueDirectory {
    record OfferingDetails(UUID id, UUID courseId, String courseCode, String courseTitle, int credits,
            UUID semesterId, String semesterName, String sectionCode, int capacity, int seatsTaken,
            List<UUID> prerequisiteCourseIds) {}
    record OfferingPage(List<OfferingDetails> content, long totalElements) {}
    OfferingDetails findOffering(UUID offeringId);
    OfferingPage offerings(UUID semesterId, String query, int page, int size);
    boolean reserveSeat(UUID offeringId);
}
