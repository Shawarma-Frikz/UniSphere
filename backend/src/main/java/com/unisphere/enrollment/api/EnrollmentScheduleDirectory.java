package com.unisphere.enrollment.api;

import java.util.List;
import java.util.UUID;

/** Public enrollment queries used to build timetables, rosters and student-conflict checks. */
public interface EnrollmentScheduleDirectory {
    record StudentSummary(UUID id,String displayName) {}
    List<UUID> enrolledOfferings(UUID studentId);
    List<StudentSummary> roster(UUID offeringId);
    boolean isEnrolled(UUID studentId,UUID offeringId);
    boolean hasSharedStudent(UUID firstOfferingId,UUID secondOfferingId);
}
