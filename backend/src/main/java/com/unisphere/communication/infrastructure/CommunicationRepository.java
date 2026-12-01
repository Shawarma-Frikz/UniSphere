package com.unisphere.communication.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import com.unisphere.communication.domain.CommunicationModels.*;

@Repository
public class CommunicationRepository {
    private final JdbcTemplate jdbc;
    public CommunicationRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}

    public boolean inAppEnabled(UUID user){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT COALESCE((SELECT in_app_enabled FROM communication_notification_preferences WHERE user_id=?),TRUE)",Boolean.class,user));}
    public boolean emailEnabled(UUID user){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT COALESCE((SELECT email_enabled FROM communication_notification_preferences WHERE user_id=?),TRUE)",Boolean.class,user));}
    public UUID notification(UUID id,UUID user,String category,String title,String message,String entityType,UUID entityId,Instant now){jdbc.update("INSERT INTO communication_notifications(id,user_id,category,title,message,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?,?,?)",id,user,category,title,message,entityType,entityId,Timestamp.from(now));return id;}
    public void queueEmail(UUID id,String recipient,String subject,String body,Instant now){jdbc.update("INSERT INTO communication_email_outbox(id,recipient_email,subject,body,next_attempt_at,created_at) VALUES(?,?,?,?,?,?)",id,recipient,subject,body,Timestamp.from(now),Timestamp.from(now));}
    public Page<Notification> notifications(UUID user,int page,int size){long total=jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=?",Long.class,user);List<Notification> rows=jdbc.query("SELECT * FROM communication_notifications WHERE user_id=? ORDER BY created_at DESC,id LIMIT ? OFFSET ?",notificationMapper(),user,size,(long)page*size);return page(rows,page,size,total);}
    public int unread(UUID user){return jdbc.queryForObject("SELECT COUNT(*) FROM communication_notifications WHERE user_id=? AND read_at IS NULL",Integer.class,user);}
    public boolean markRead(UUID id,UUID user,Instant now){return jdbc.update("UPDATE communication_notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL",Timestamp.from(now),id,user)>0;}
    public boolean ownsNotification(UUID id,UUID user){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM communication_notifications WHERE id=? AND user_id=?)",Boolean.class,id,user));}
    public Preference preference(UUID user){return jdbc.query("SELECT in_app_enabled,email_enabled,updated_at FROM communication_notification_preferences WHERE user_id=?",(r,n)->new Preference(r.getBoolean(1),r.getBoolean(2),r.getTimestamp(3).toInstant()),user).stream().findFirst().orElse(new Preference(true,true,Instant.EPOCH));}
    public void savePreference(UUID user,boolean inApp,boolean email,Instant now){int changed=jdbc.update("UPDATE communication_notification_preferences SET in_app_enabled=?,email_enabled=?,updated_at=? WHERE user_id=?",inApp,email,Timestamp.from(now),user);if(changed==0)jdbc.update("INSERT INTO communication_notification_preferences(user_id,in_app_enabled,email_enabled,updated_at) VALUES(?,?,?,?)",user,inApp,email,Timestamp.from(now));}
    public UUID announcement(UUID id,String title,String body,UUID publisher,Instant now){jdbc.update("INSERT INTO communication_announcements(id,title,body,status,published_by_user_id,published_at) VALUES(?,?,?,'PUBLISHED',?,?)",id,title,body,publisher,Timestamp.from(now));return id;}
    public void announcementAudiences(UUID id,Set<String> roles){roles.forEach(role->jdbc.update("INSERT INTO communication_announcement_audiences(announcement_id,role_name) VALUES(?,?)",id,role));}
    public Announcement announcement(UUID id){return jdbc.query("SELECT * FROM communication_announcements WHERE id=? AND status='PUBLISHED'",(r,n)->announcement(r),id).stream().findFirst().orElse(null);}
    public Page<Announcement> announcements(UUID user,int page,int size){String where=" WHERE a.status='PUBLISHED' AND EXISTS(SELECT 1 FROM communication_announcement_audiences aa JOIN identity_user_roles ur ON ur.role_name=aa.role_name WHERE aa.announcement_id=a.id AND ur.user_id=?)";long total=jdbc.queryForObject("SELECT COUNT(*) FROM communication_announcements a"+where,Long.class,user);List<Announcement> raw=jdbc.query("SELECT a.* FROM communication_announcements a"+where+" ORDER BY a.published_at DESC,a.id LIMIT ? OFFSET ?",announcementBaseMapper(),user,size,(long)page*size);List<Announcement> rows=raw.stream().map(a->withAudiences(a.id())).toList();return page(rows,page,size,total);}
    public void archiveAnnouncement(UUID id,Instant now){jdbc.update("UPDATE communication_announcements SET status='ARCHIVED',archived_at=? WHERE id=? AND status='PUBLISHED'",Timestamp.from(now),id);}
    public boolean announcementExists(UUID id){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM communication_announcements WHERE id=? AND status='PUBLISHED')",Boolean.class,id));}
    public List<OutgoingEmail> lockDueEmails(Instant now,int limit){return jdbc.query("SELECT id,recipient_email,subject,body,attempt_count FROM communication_email_outbox WHERE status='PENDING' AND next_attempt_at<=? ORDER BY created_at,id LIMIT ? FOR UPDATE SKIP LOCKED",(r,n)->new OutgoingEmail(r.getObject("id",UUID.class),r.getString("recipient_email"),r.getString("subject"),r.getString("body"),r.getInt("attempt_count")),Timestamp.from(now),limit);}
    public void emailSent(UUID id,Instant now){jdbc.update("UPDATE communication_email_outbox SET status='SENT',sent_at=?,attempt_count=attempt_count+1,last_error_code=NULL WHERE id=? AND status='PENDING'",Timestamp.from(now),id);}
    public void emailFailed(UUID id,int previousAttempts,Instant now){int attempts=previousAttempts+1;String status=attempts>=5?"FAILED":"PENDING";jdbc.update("UPDATE communication_email_outbox SET status=?,attempt_count=?,last_error_code='SMTP_DELIVERY_FAILED',next_attempt_at=? WHERE id=? AND status='PENDING'",status,attempts,Timestamp.from(now.plusSeconds(Math.min(3600,60L*attempts))),id);}

    private RowMapper<Notification> notificationMapper(){return (r,n)->new Notification(r.getObject("id",UUID.class),r.getString("category"),r.getString("title"),r.getString("message"),r.getString("entity_type"),r.getObject("entity_id",UUID.class),r.getTimestamp("created_at").toInstant(),r.getTimestamp("read_at")==null?null:r.getTimestamp("read_at").toInstant());}
    private Announcement withAudiences(UUID id){return jdbc.query("SELECT id,title,body,published_by_user_id,published_at FROM communication_announcements WHERE id=?",(r,n)->new Announcement(r.getObject("id",UUID.class),r.getString("title"),r.getString("body"),Set.copyOf(jdbc.queryForList("SELECT role_name FROM communication_announcement_audiences WHERE announcement_id=? ORDER BY role_name",String.class,id)),r.getObject("published_by_user_id",UUID.class),r.getTimestamp("published_at").toInstant()),id).stream().findFirst().orElse(null);}
    private RowMapper<Announcement> announcementBaseMapper(){return (r,n)->new Announcement(r.getObject("id",UUID.class),r.getString("title"),r.getString("body"),Set.of(),r.getObject("published_by_user_id",UUID.class),r.getTimestamp("published_at").toInstant());}
    private Announcement announcement(java.sql.ResultSet r){try{return new Announcement(r.getObject("id",UUID.class),r.getString("title"),r.getString("body"),Set.copyOf(jdbc.queryForList("SELECT role_name FROM communication_announcement_audiences WHERE announcement_id=? ORDER BY role_name",String.class,r.getObject("id",UUID.class))),r.getObject("published_by_user_id",UUID.class),r.getTimestamp("published_at").toInstant());}catch(java.sql.SQLException ex){throw new org.springframework.dao.DataRetrievalFailureException("Could not read announcement.",ex);}}
    private static <T> Page<T> page(List<T> content,int page,int size,long total){return new Page<>(content,page,size,total,(int)((total+size-1)/size));}
}
