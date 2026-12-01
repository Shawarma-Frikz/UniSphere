package com.unisphere.enrollment.infrastructure;

import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;
import com.unisphere.identity.api.IdentityDirectory;

@Component
public class DatabaseEnrollmentScheduleDirectory implements EnrollmentScheduleDirectory {
    private final JdbcTemplate jdbc; private final IdentityDirectory identities;
    public DatabaseEnrollmentScheduleDirectory(JdbcTemplate jdbc,IdentityDirectory identities){this.jdbc=jdbc;this.identities=identities;}
    @Override public List<UUID> enrolledOfferings(UUID student){return jdbc.query("SELECT offering_id FROM academic_enrollments WHERE student_user_id=? AND status='ENROLLED' ORDER BY offering_id",(r,n)->r.getObject(1,UUID.class),student);}
    @Override public List<StudentSummary> roster(UUID offering){return jdbc.query("SELECT DISTINCT student_user_id FROM academic_enrollments WHERE offering_id=? AND status='ENROLLED' ORDER BY student_user_id",(r,n)->r.getObject(1,UUID.class),offering).stream().map(id->identities.activeStudentDisplayName(id).map(name->new StudentSummary(id,name)).orElse(null)).filter(java.util.Objects::nonNull).toList();}
    @Override public boolean isEnrolled(UUID student,UUID offering){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_enrollments WHERE student_user_id=? AND offering_id=? AND status='ENROLLED')",Boolean.class,student,offering));}
    @Override public boolean hasSharedStudent(UUID first,UUID second){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_enrollments a JOIN academic_enrollments b ON b.student_user_id=a.student_user_id WHERE a.offering_id=? AND b.offering_id=? AND a.status='ENROLLED' AND b.status='ENROLLED')",Boolean.class,first,second));}
}
