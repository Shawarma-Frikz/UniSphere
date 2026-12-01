package com.unisphere.complaints.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import com.unisphere.complaints.domain.ComplaintModels.*;

@Repository
public class ComplaintRepository {
    private final JdbcTemplate jdbc;
    public ComplaintRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public Complaint create(UUID id,String code,UUID owner,String category,String title,String description,Instant now){jdbc.update("INSERT INTO academic_complaints(id,ticket_code,owner_user_id,category,title,description,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'OPEN',?,?)",id,code,owner,category,title,description,Timestamp.from(now),Timestamp.from(now));history(UUID.randomUUID(),id,owner,null,"OPEN",now);return complaint(id);}
    public Complaint complaint(UUID id){return jdbc.query("SELECT * FROM academic_complaints WHERE id=?",complaintMapper(),id).stream().findFirst().orElse(null);}
    public Complaint owned(UUID id,UUID owner){return jdbc.query("SELECT * FROM academic_complaints WHERE id=? AND owner_user_id=?",complaintMapper(),id,owner).stream().findFirst().orElse(null);}
    public Complaint lock(UUID id){jdbc.query("SELECT id FROM academic_complaints WHERE id=? FOR UPDATE",(r,n)->r.getObject(1,UUID.class),id);return complaint(id);}
    public Page<Complaint> mine(UUID owner,int page,int size){return list("owner_user_id=?",new Object[]{owner},page,size);}
    public Page<Complaint> queue(String status,int page,int size){return status==null?list(null,new Object[]{},page,size):list("status=?",new Object[]{status},page,size);}
    private Page<Complaint> list(String filter,Object[] args,int page,int size){String where=filter==null?"":" WHERE "+filter;long total=jdbc.queryForObject("SELECT COUNT(*) FROM academic_complaints"+where,Long.class,args);java.util.ArrayList<Object> queryArgs=new java.util.ArrayList<>(java.util.Arrays.asList(args));queryArgs.add(size);queryArgs.add((long)page*size);List<Complaint> rows=jdbc.query("SELECT * FROM academic_complaints"+where+" ORDER BY updated_at DESC,id LIMIT ? OFFSET ?",complaintMapper(),queryArgs.toArray());return new Page<>(rows,page,size,total,(int)((total+size-1)/size));}
    public boolean isOwner(UUID id,UUID owner){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_complaints WHERE id=? AND owner_user_id=?)",Boolean.class,id,owner));}
    public void assign(UUID id,UUID assignee,Instant now){jdbc.update("UPDATE academic_complaints SET assigned_to_user_id=?,updated_at=?,version=version+1 WHERE id=?",assignee,Timestamp.from(now),id);}
    public void status(UUID id,String from,String to,UUID actor,Instant now){
        Timestamp resolved=to.equals("RESOLVED")?Timestamp.from(now):null;
        jdbc.update("UPDATE academic_complaints SET status=?,resolved_at=CASE WHEN ?='RESOLVED' THEN ? WHEN ?='IN_PROGRESS' THEN NULL ELSE resolved_at END,updated_at=?,version=version+1 WHERE id=?",
                to,to,resolved,to,Timestamp.from(now),id);
        history(UUID.randomUUID(),id,actor,from,to,now);
    }
    public void addComment(UUID id,UUID author,String visibility,String body,Instant now){jdbc.update("INSERT INTO academic_complaint_comments(id,complaint_id,author_user_id,visibility,body,created_at) VALUES(?,?,?,?,?,?)",UUID.randomUUID(),id,author,visibility,body,Timestamp.from(now));jdbc.update("UPDATE academic_complaints SET updated_at=?,version=version+1 WHERE id=?",Timestamp.from(now),id);}
    public List<Comment> comments(UUID id,boolean staff){String visibility=staff?"":" AND c.visibility='PUBLIC'";return jdbc.query("SELECT c.id,c.author_user_id,c.visibility,c.body,c.created_at,u.display_name FROM academic_complaint_comments c JOIN identity_users u ON u.id=c.author_user_id WHERE c.complaint_id=?"+visibility+" ORDER BY c.created_at,c.id",(r,n)->new Comment(r.getObject("id",UUID.class),r.getObject("author_user_id",UUID.class),r.getString("display_name"),r.getString("visibility"),r.getString("body"),r.getTimestamp("created_at").toInstant()),id);}
    public List<StatusChange> history(UUID id){return jdbc.query("SELECT id,actor_user_id,from_status,to_status,created_at FROM academic_complaint_status_history WHERE complaint_id=? ORDER BY created_at,id",(r,n)->new StatusChange(r.getObject("id",UUID.class),r.getObject("actor_user_id",UUID.class),r.getString("from_status"),r.getString("to_status"),r.getTimestamp("created_at").toInstant()),id);}
    private void history(UUID id,UUID ticket,UUID actor,String from,String to,Instant now){jdbc.update("INSERT INTO academic_complaint_status_history(id,complaint_id,actor_user_id,from_status,to_status,created_at) VALUES(?,?,?,?,?,?)",id,ticket,actor,from,to,Timestamp.from(now));}
    private static RowMapper<Complaint> complaintMapper(){return (r,n)->new Complaint(r.getObject("id",UUID.class),r.getString("ticket_code"),r.getObject("owner_user_id",UUID.class),r.getString("category"),r.getString("title"),r.getString("description"),r.getString("status"),r.getObject("assigned_to_user_id",UUID.class),r.getTimestamp("created_at").toInstant(),r.getTimestamp("updated_at").toInstant(),r.getTimestamp("resolved_at")==null?null:r.getTimestamp("resolved_at").toInstant());}
}
