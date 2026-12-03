package com.unisphere.identity.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import com.unisphere.identity.domain.AccountStatus;
import com.unisphere.identity.domain.IdentityUser;
import com.unisphere.identity.domain.OtpChallenge;
import com.unisphere.identity.domain.OtpPurpose;
import com.unisphere.identity.domain.RefreshSession;
import com.unisphere.identity.domain.SecurityEvent;
import com.unisphere.identity.domain.StaffInvitationChallenge;

@Repository
public class IdentityRepository {
    private final JdbcTemplate jdbc;

    public IdentityRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insertUser(UUID id, String email, String displayName, String passwordHash,
            AccountStatus status, Instant verifiedAt, Instant now) {
        jdbc.update("""
                INSERT INTO identity_users (id, email, display_name, password_hash, status,
                    email_verified_at, password_changed_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, email, displayName, passwordHash, status.name(), timestamp(verifiedAt), timestamp(now), timestamp(now), timestamp(now));
    }

    public Optional<IdentityUser> findByEmail(String email) {
        return jdbc.query("SELECT * FROM identity_users WHERE email = ?", userMapper(), email)
                .stream().findFirst();
    }

    public Optional<IdentityUser> findById(UUID id) {
        return jdbc.query("SELECT * FROM identity_users WHERE id = ?", userMapper(), id).stream().findFirst();
    }

    public boolean lockActiveVerifiedRole(UUID id,String role){
        return !jdbc.query("SELECT u.id FROM identity_users u JOIN identity_user_roles r ON r.user_id=u.id WHERE u.id=? AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND r.role_name=? FOR UPDATE",(rs,n)->rs.getObject(1,UUID.class),id,role).isEmpty();
    }

    public List<com.unisphere.identity.api.IdentityDirectory.UserContact> activeContacts(UUID id) {
        return jdbc.query("SELECT u.id,u.email,u.display_name,r.role_name FROM identity_users u JOIN identity_user_roles r ON r.user_id=u.id WHERE u.id=? AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL ORDER BY r.role_name",
                (rs,n)->new com.unisphere.identity.api.IdentityDirectory.UserContact(rs.getObject("id",UUID.class),rs.getString("email"),rs.getString("display_name"),Set.of(rs.getString("role_name"))),id);
    }

    public List<com.unisphere.identity.api.IdentityDirectory.UserContact> activeContacts(Set<String> roles) {
        if (roles.isEmpty()) return List.of();
        String marks = String.join(",", java.util.Collections.nCopies(roles.size(), "?"));
        return jdbc.query("SELECT DISTINCT u.id,u.email,u.display_name FROM identity_users u JOIN identity_user_roles r ON r.user_id=u.id WHERE u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND r.role_name IN ("+marks+") ORDER BY u.id",
                (rs,n)->new com.unisphere.identity.api.IdentityDirectory.UserContact(rs.getObject("id",UUID.class),rs.getString("email"),rs.getString("display_name"),Set.of()),roles.toArray());
    }

    public List<com.unisphere.identity.api.IdentityDirectory.UserContact> activeContactsWithRolePermission(
            Set<String> roles, String permissionCode) {
        if (roles.isEmpty()) return List.of();
        String roleMarks = String.join(",", java.util.Collections.nCopies(roles.size(), "?"));
        List<Object> parameters = new java.util.ArrayList<>(roles);
        parameters.add(permissionCode);
        return jdbc.query("""
                SELECT DISTINCT u.id, u.email, u.display_name
                FROM identity_users u
                JOIN identity_user_roles r ON r.user_id=u.id
                JOIN identity_role_permissions rp ON rp.role_name=r.role_name
                WHERE u.status='ACTIVE' AND u.email_verified_at IS NOT NULL
                    AND r.role_name IN (""" + roleMarks + ") AND rp.permission_code=? ORDER BY u.id",
                (rs,n)->new com.unisphere.identity.api.IdentityDirectory.UserContact(
                        rs.getObject("id",UUID.class),rs.getString("email"),rs.getString("display_name"),Set.of()),
                parameters.toArray());
    }

    public boolean isActiveVerifiedAdmin(UUID id) {
        return !jdbc.query("SELECT u.id FROM identity_users u JOIN identity_user_roles r ON r.user_id=u.id WHERE u.id=? AND u.status='ACTIVE' AND u.email_verified_at IS NOT NULL AND r.role_name IN ('ADMIN','SUPER_ADMIN')",(rs,n)->rs.getObject(1,UUID.class),id).isEmpty();
    }

    public List<IdentityUser> findUsers(int limit, long offset) {
        return jdbc.query("SELECT * FROM identity_users ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
                userMapper(), limit, offset);
    }

    public long countUsers() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM identity_users", Long.class);
    }

    public void assignRole(UUID userId, String role) {
        jdbc.update("INSERT INTO identity_user_roles (user_id, role_name, assigned_at) VALUES (?, ?, ?)",
                userId, role, Timestamp.from(Instant.now()));
    }

    public void replaceUserRoles(UUID userId, Set<String> roleNames) {
        jdbc.update("DELETE FROM identity_user_roles WHERE user_id = ?", userId);
        roleNames.forEach(role -> assignRole(userId, role));
    }

    public void replaceRolePermissions(String role, Set<String> permissionCodes) {
        jdbc.update("DELETE FROM identity_role_permissions WHERE role_name = ?", role);
        permissionCodes.forEach(permission -> jdbc.update(
                "INSERT INTO identity_role_permissions (role_name, permission_code) VALUES (?, ?)", role, permission));
    }

    public List<String> rolePermissions(String role) {
        return jdbc.queryForList(
                "SELECT permission_code FROM identity_role_permissions WHERE role_name = ? ORDER BY permission_code",
                String.class, role);
    }

    public Set<String> roleNames(UUID userId) {
        return Set.copyOf(jdbc.queryForList("SELECT role_name FROM identity_user_roles WHERE user_id = ? ORDER BY role_name",
                String.class, userId));
    }

    public Set<String> permissionCodes(UUID userId) {
        return Set.copyOf(jdbc.queryForList("""
                SELECT DISTINCT rp.permission_code FROM identity_user_roles ur
                JOIN identity_role_permissions rp ON rp.role_name = ur.role_name
                WHERE ur.user_id = ? ORDER BY rp.permission_code
                """, String.class, userId));
    }

    public boolean roleExists(String role) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM identity_roles WHERE name = ?)", Boolean.class, role));
    }

    public boolean permissionExists(String permission) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM identity_permissions WHERE code = ?)", Boolean.class, permission));
    }

    public List<String> allRoles() {
        return jdbc.queryForList("SELECT name FROM identity_roles ORDER BY name", String.class);
    }

    public List<String> allPermissions() {
        return jdbc.queryForList("SELECT code FROM identity_permissions ORDER BY code", String.class);
    }

    public void updateProfile(UUID userId, String displayName, String bio, java.time.LocalDate dateOfBirth,
            String gender, String phoneNumber, String avatarDataUrl, Instant now) {
        jdbc.update("""
                UPDATE identity_users
                SET display_name = ?, bio = ?, date_of_birth = ?, gender = ?, phone_number = ?, avatar_data_url = ?,
                    updated_at = ?, version = version + 1
                WHERE id = ?
                """,
                displayName, bio, dateOfBirth == null ? null : java.sql.Date.valueOf(dateOfBirth),
                gender, phoneNumber, avatarDataUrl, Timestamp.from(now), userId);
    }

    public int updateStatus(UUID userId, AccountStatus status, Instant now) {
        return jdbc.update("UPDATE identity_users SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?",
                status.name(), Timestamp.from(now), userId);
    }

    public int markEmailVerified(UUID userId, Instant verifiedAt) {
        return jdbc.update("UPDATE identity_users SET status = 'ACTIVE', email_verified_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND status = 'PENDING_VERIFICATION'",
                Timestamp.from(verifiedAt), Timestamp.from(verifiedAt), userId);
    }

    public int completeStaffInvitation(UUID userId, String passwordHash, Instant completedAt) {
        return jdbc.update("""
                UPDATE identity_users
                SET password_hash = ?, password_changed_at = ?, status = 'ACTIVE',
                    email_verified_at = ?, updated_at = ?, version = version + 1
                WHERE id = ? AND status = 'PENDING_VERIFICATION' AND email_verified_at IS NULL
                """, passwordHash, Timestamp.from(completedAt), Timestamp.from(completedAt),
                Timestamp.from(completedAt), userId);
    }

    public int updatePassword(UUID userId, String passwordHash, Instant now) {
        return jdbc.update("UPDATE identity_users SET password_hash = ?, password_changed_at = ?, updated_at = ?, version = version + 1 WHERE id = ?",
                passwordHash, Timestamp.from(now), Timestamp.from(now), userId);
    }

    public int countOtherActiveSuperAdmins(UUID excludedUserId) {
        if (excludedUserId == null) {
            return jdbc.queryForObject("""
                    SELECT COUNT(*) FROM identity_users u JOIN identity_user_roles r ON r.user_id = u.id
                    WHERE u.status = 'ACTIVE' AND r.role_name = 'SUPER_ADMIN'
                    """, Integer.class);
        }
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM identity_users u JOIN identity_user_roles r ON r.user_id = u.id
                WHERE u.status = 'ACTIVE' AND r.role_name = 'SUPER_ADMIN' AND u.id <> ?
                """, Integer.class, excludedUserId);
    }

    public void lockActiveSuperAdminAccounts() {
        jdbc.queryForList("""
                SELECT u.id FROM identity_users u
                JOIN identity_user_roles r ON r.user_id = u.id
                WHERE u.status = 'ACTIVE' AND r.role_name = 'SUPER_ADMIN'
                ORDER BY u.id FOR UPDATE
                """, UUID.class);
    }

    public void createOtp(UUID id, UUID userId, OtpPurpose purpose, String hash, Instant createdAt, Instant expiresAt) {
        jdbc.update("""
                INSERT INTO identity_otp_challenges (id, user_id, purpose, code_hash, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, id, userId, purpose.name(), hash, Timestamp.from(createdAt), Timestamp.from(expiresAt));
    }

    public void invalidateOtps(UUID userId, OtpPurpose purpose, Instant now) {
        jdbc.update("UPDATE identity_otp_challenges SET consumed_at = ? WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL",
                Timestamp.from(now), userId, purpose.name());
    }

    public Optional<Instant> lastOtpCreatedAt(UUID userId, OtpPurpose purpose) {
        return jdbc.query("SELECT created_at FROM identity_otp_challenges WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1",
                (rs, row) -> rs.getTimestamp(1).toInstant(), userId, purpose.name()).stream().findFirst();
    }

    public Optional<OtpChallenge> latestOtpForUpdate(UUID userId, OtpPurpose purpose) {
        return jdbc.query("""
                SELECT * FROM identity_otp_challenges WHERE user_id = ? AND purpose = ?
                ORDER BY created_at DESC LIMIT 1 FOR UPDATE
                """, otpMapper(), userId, purpose.name()).stream().findFirst();
    }

    public void incrementOtpAttempts(UUID challengeId) {
        jdbc.update("UPDATE identity_otp_challenges SET attempts = attempts + 1 WHERE id = ?", challengeId);
    }

    public void consumeOtp(UUID challengeId, Instant at) {
        jdbc.update("UPDATE identity_otp_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL",
                Timestamp.from(at), challengeId);
    }

    public void createStaffInvitation(UUID id, UUID userId, String codeHash, Instant createdAt, Instant expiresAt) {
        jdbc.update("""
                INSERT INTO identity_staff_invitation_challenges
                    (id, user_id, code_hash, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?)
                """, id, userId, codeHash, Timestamp.from(createdAt), Timestamp.from(expiresAt));
    }

    public void invalidateStaffInvitations(UUID userId, Instant at) {
        jdbc.update("""
                UPDATE identity_staff_invitation_challenges SET consumed_at = ?
                WHERE user_id = ? AND consumed_at IS NULL
                """, Timestamp.from(at), userId);
    }

    public Optional<StaffInvitationChallenge> latestStaffInvitationForUpdate(UUID userId) {
        return jdbc.query("""
                SELECT * FROM identity_staff_invitation_challenges
                WHERE user_id = ? ORDER BY created_at DESC LIMIT 1 FOR UPDATE
                """, (rs, rowNum) -> {
            Timestamp consumed = rs.getTimestamp("consumed_at");
            return new StaffInvitationChallenge(rs.getObject("id", UUID.class),
                    rs.getObject("user_id", UUID.class), rs.getString("code_hash"),
                    rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant(),
                    rs.getInt("attempts"), consumed == null ? null : consumed.toInstant());
        }, userId).stream().findFirst();
    }

    public void incrementStaffInvitationAttempts(UUID challengeId) {
        jdbc.update("""
                UPDATE identity_staff_invitation_challenges SET attempts = attempts + 1
                WHERE id = ? AND consumed_at IS NULL
                """, challengeId);
    }

    public void consumeStaffInvitation(UUID challengeId, Instant at) {
        jdbc.update("""
                UPDATE identity_staff_invitation_challenges SET consumed_at = ?
                WHERE id = ? AND consumed_at IS NULL
                """, Timestamp.from(at), challengeId);
    }

    public void insertRefreshSession(RefreshSession session, String userAgent, String clientIp) {
        jdbc.update("""
                INSERT INTO identity_refresh_sessions (id, user_id, family_id, token_hash, created_at,
                    expires_at, user_agent, client_ip)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, session.id(), session.userId(), session.familyId(), session.tokenHash(),
                Timestamp.from(session.createdAt()), Timestamp.from(session.expiresAt()), truncate(userAgent, 500), truncate(clientIp, 64));
    }

    public Optional<RefreshSession> findRefreshForUpdate(String tokenHash) {
        return jdbc.query("SELECT * FROM identity_refresh_sessions WHERE token_hash = ? FOR UPDATE",
                refreshMapper(), tokenHash).stream().findFirst();
    }

    public void rotateRefreshSession(UUID id, Instant at, String replacementHash) {
        jdbc.update("UPDATE identity_refresh_sessions SET revoked_at = ?, replaced_by_hash = ? WHERE id = ? AND revoked_at IS NULL",
                Timestamp.from(at), replacementHash, id);
    }

    public void revokeRefreshFamily(UUID familyId, Instant at) {
        jdbc.update("UPDATE identity_refresh_sessions SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
                Timestamp.from(at), familyId);
    }

    public void revokeUserRefreshSessions(UUID userId, Instant at) {
        jdbc.update("UPDATE identity_refresh_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                Timestamp.from(at), userId);
    }

    public void recordSecurityEvent(UUID actorId, UUID targetId, String event, String metadata, Instant at) {
        jdbc.update("""
                INSERT INTO identity_security_events (id, actor_user_id, target_user_id, event_type, safe_metadata, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), actorId, targetId, event, truncate(metadata, 1000), Timestamp.from(at));
        jdbc.update("INSERT INTO audit_events(id,actor_user_id,action,entity_type,entity_id,safe_metadata,request_id,created_at) VALUES(?,?,?,'IDENTITY',?,?,?,?)",
                UUID.randomUUID(), actorId, event, targetId, truncate(metadata,1000), org.slf4j.MDC.get("requestId"), Timestamp.from(at));
    }

    public List<SecurityEvent> latestSecurityEvents(int limit) {
        return jdbc.query("""
                SELECT id, actor_user_id, target_user_id, event_type, safe_metadata, created_at
                FROM identity_security_events ORDER BY created_at DESC LIMIT ?
                """, (rs, rowNum) -> new SecurityEvent(rs.getObject("id", UUID.class),
                rs.getObject("actor_user_id", UUID.class), rs.getObject("target_user_id", UUID.class),
                rs.getString("event_type"), rs.getString("safe_metadata"), rs.getTimestamp("created_at").toInstant()), limit);
    }

    private RowMapper<IdentityUser> userMapper() {
        return (rs, rowNum) -> {
            UUID id = rs.getObject("id", UUID.class);
            Timestamp verified = rs.getTimestamp("email_verified_at");
            java.sql.Date dob = rs.getDate("date_of_birth");
            return new IdentityUser(id, rs.getString("email"), rs.getString("display_name"),
                    rs.getString("bio"), dob == null ? null : dob.toLocalDate(),
                    rs.getString("gender"), rs.getString("phone_number"), rs.getString("avatar_data_url"),
                    rs.getString("password_hash"), AccountStatus.valueOf(rs.getString("status")),
                    verified == null ? null : verified.toInstant(), rs.getTimestamp("created_at").toInstant(),
                    rs.getTimestamp("updated_at").toInstant(), roleNames(id), permissionCodes(id));
        };
    }

    private static RowMapper<OtpChallenge> otpMapper() {
        return (rs, rowNum) -> {
            Timestamp consumed = rs.getTimestamp("consumed_at");
            return new OtpChallenge(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                    OtpPurpose.valueOf(rs.getString("purpose")), rs.getString("code_hash"),
                    rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant(),
                    rs.getInt("attempts"), consumed == null ? null : consumed.toInstant());
        };
    }

    private static RowMapper<RefreshSession> refreshMapper() {
        return (rs, rowNum) -> {
            Timestamp revoked = rs.getTimestamp("revoked_at");
            return new RefreshSession(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                    rs.getObject("family_id", UUID.class), rs.getString("token_hash"),
                    rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant(),
                    revoked == null ? null : revoked.toInstant(), rs.getString("replaced_by_hash"));
        };
    }

    private static Timestamp timestamp(Instant value) { return value == null ? null : Timestamp.from(value); }
    private static String truncate(String value, int length) { return value == null ? null : value.substring(0, Math.min(value.length(), length)); }
}
