package com.unisphere.catalogue.infrastructure;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import com.unisphere.catalogue.domain.CatalogueModels.*;

@Repository
public class CatalogueRepository {
    private final JdbcTemplate jdbc;
    public CatalogueRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public Page<Faculty> faculties(String q, int page, int size) {
        String where = " WHERE archived_at IS NULL AND (CAST(? AS TEXT) IS NULL OR lower(code || ' ' || name) LIKE lower(CAST(? AS TEXT)))";
        Object pattern = q == null || q.isBlank() ? null : "%" + q.trim() + "%";
        return page("SELECT * FROM academic_faculties" + where + " ORDER BY name, id LIMIT ? OFFSET ?", "SELECT COUNT(*) FROM academic_faculties" + where,
                (rs,n)->new Faculty(rs.getObject("id",UUID.class),rs.getString("code"),rs.getString("name"),rs.getString("description"),instant(rs.getTimestamp("archived_at"))), page,size,pattern,pattern);
    }
    public Page<Department> departments(UUID facultyId, String q, int page, int size) {
        String where=" WHERE d.archived_at IS NULL AND f.archived_at IS NULL AND (CAST(? AS UUID) IS NULL OR d.faculty_id=CAST(? AS UUID)) AND (CAST(? AS TEXT) IS NULL OR lower(d.code || ' ' || d.name || ' ' || f.name) LIKE lower(CAST(? AS TEXT)))";
        Object pattern=q==null||q.isBlank()?null:"%"+q.trim()+"%";
        return page("SELECT d.*, f.name faculty_name FROM academic_departments d JOIN academic_faculties f ON f.id=d.faculty_id"+where+" ORDER BY f.name,d.name,d.id LIMIT ? OFFSET ?",
                "SELECT COUNT(*) FROM academic_departments d JOIN academic_faculties f ON f.id=d.faculty_id"+where,
                (rs,n)->new Department(rs.getObject("id",UUID.class),rs.getObject("faculty_id",UUID.class),rs.getString("faculty_name"),rs.getString("code"),rs.getString("name"),rs.getString("description"),instant(rs.getTimestamp("archived_at"))),page,size,facultyId,facultyId,pattern,pattern);
    }
    public Page<AcademicYear> years(String q,int page,int size) {
        String w=" WHERE archived_at IS NULL AND (CAST(? AS TEXT) IS NULL OR lower(name) LIKE lower(CAST(? AS TEXT)))"; Object p=q==null||q.isBlank()?null:"%"+q.trim()+"%";
        return page("SELECT * FROM academic_years"+w+" ORDER BY starts_on DESC,id LIMIT ? OFFSET ?","SELECT COUNT(*) FROM academic_years"+w,
                (rs,n)->new AcademicYear(rs.getObject("id",UUID.class),rs.getString("name"),rs.getDate("starts_on").toLocalDate(),rs.getDate("ends_on").toLocalDate(),instant(rs.getTimestamp("archived_at"))),page,size,p,p);
    }
    public Page<Semester> semesters(UUID yearId,int page,int size) {
        String w=" WHERE s.archived_at IS NULL AND y.archived_at IS NULL AND (CAST(? AS UUID) IS NULL OR s.academic_year_id=CAST(? AS UUID))";
        return page("SELECT s.*,y.name year_name FROM academic_semesters s JOIN academic_years y ON y.id=s.academic_year_id"+w+" ORDER BY s.starts_on,s.name LIMIT ? OFFSET ?",
                "SELECT COUNT(*) FROM academic_semesters s JOIN academic_years y ON y.id=s.academic_year_id"+w,
                (rs,n)->new Semester(rs.getObject("id",UUID.class),rs.getObject("academic_year_id",UUID.class),rs.getString("year_name"),rs.getString("code"),rs.getString("name"),rs.getDate("starts_on").toLocalDate(),rs.getDate("ends_on").toLocalDate(),instant(rs.getTimestamp("archived_at"))),page,size,yearId,yearId);
    }
    public Page<Course> courses(UUID departmentId,String q,int page,int size) {
        String w=" WHERE c.archived_at IS NULL AND d.archived_at IS NULL AND f.archived_at IS NULL AND (CAST(? AS UUID) IS NULL OR c.department_id=CAST(? AS UUID)) AND (CAST(? AS TEXT) IS NULL OR lower(c.code || ' ' || c.title || ' ' || d.name || ' ' || f.name) LIKE lower(CAST(? AS TEXT)))";
        Object p=q==null||q.isBlank()?null:"%"+q.trim()+"%";
        return page("SELECT c.*,d.name department_name FROM academic_courses c JOIN academic_departments d ON d.id=c.department_id JOIN academic_faculties f ON f.id=d.faculty_id"+w+" ORDER BY c.code,c.id LIMIT ? OFFSET ?",
                "SELECT COUNT(*) FROM academic_courses c JOIN academic_departments d ON d.id=c.department_id JOIN academic_faculties f ON f.id=d.faculty_id"+w,
                (rs,n)->course(rs.getObject("id",UUID.class),rs.getObject("department_id",UUID.class),rs.getString("department_name"),rs.getString("code"),rs.getString("title"),rs.getString("description"),rs.getInt("credits"),instant(rs.getTimestamp("archived_at"))),page,size,departmentId,departmentId,p,p);
    }
    public Page<Offering> offerings(UUID courseId,UUID semesterId,String q,int page,int size) {
        String w=" WHERE o.archived_at IS NULL AND c.archived_at IS NULL AND s.archived_at IS NULL AND (CAST(? AS UUID) IS NULL OR o.course_id=CAST(? AS UUID)) AND (CAST(? AS UUID) IS NULL OR o.semester_id=CAST(? AS UUID)) AND (CAST(? AS TEXT) IS NULL OR lower(c.code || ' ' || c.title || ' ' || o.section_code || ' ' || s.name) LIKE lower(CAST(? AS TEXT)))";
        Object p=q==null||q.isBlank()?null:"%"+q.trim()+"%";
        return page("SELECT o.*,c.code course_code,c.title course_title,s.name semester_name FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id"+w+" ORDER BY s.starts_on,c.code,o.section_code LIMIT ? OFFSET ?",
                "SELECT COUNT(*) FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id"+w,
                (rs,n)->offering(rs.getObject("id",UUID.class),rs.getObject("course_id",UUID.class),rs.getString("course_code"),rs.getString("course_title"),rs.getObject("semester_id",UUID.class),rs.getString("semester_name"),rs.getString("section_code"),rs.getInt("capacity"),instant(rs.getTimestamp("archived_at"))),page,size,courseId,courseId,semesterId,semesterId,p,p);
    }
    public Faculty faculty(UUID id){return jdbc.query("SELECT * FROM academic_faculties WHERE id=? AND archived_at IS NULL",(rs,n)->new Faculty(rs.getObject("id",UUID.class),rs.getString("code"),rs.getString("name"),rs.getString("description"),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}
    public Department department(UUID id){return jdbc.query("SELECT d.*,f.name faculty_name FROM academic_departments d JOIN academic_faculties f ON f.id=d.faculty_id WHERE d.id=? AND d.archived_at IS NULL AND f.archived_at IS NULL",(rs,n)->new Department(rs.getObject("id",UUID.class),rs.getObject("faculty_id",UUID.class),rs.getString("faculty_name"),rs.getString("code"),rs.getString("name"),rs.getString("description"),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}
    public AcademicYear year(UUID id){return jdbc.query("SELECT * FROM academic_years WHERE id=? AND archived_at IS NULL",(rs,n)->new AcademicYear(rs.getObject("id",UUID.class),rs.getString("name"),rs.getDate("starts_on").toLocalDate(),rs.getDate("ends_on").toLocalDate(),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}
    public Semester semester(UUID id){return jdbc.query("SELECT s.*,y.name year_name FROM academic_semesters s JOIN academic_years y ON y.id=s.academic_year_id WHERE s.id=? AND s.archived_at IS NULL AND y.archived_at IS NULL",(rs,n)->new Semester(rs.getObject("id",UUID.class),rs.getObject("academic_year_id",UUID.class),rs.getString("year_name"),rs.getString("code"),rs.getString("name"),rs.getDate("starts_on").toLocalDate(),rs.getDate("ends_on").toLocalDate(),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}
    public Course course(UUID id){return jdbc.query("SELECT c.*,d.name department_name FROM academic_courses c JOIN academic_departments d ON d.id=c.department_id JOIN academic_faculties f ON f.id=d.faculty_id WHERE c.id=? AND c.archived_at IS NULL AND d.archived_at IS NULL AND f.archived_at IS NULL",(rs,n)->course(rs.getObject("id",UUID.class),rs.getObject("department_id",UUID.class),rs.getString("department_name"),rs.getString("code"),rs.getString("title"),rs.getString("description"),rs.getInt("credits"),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}
    public Offering offering(UUID id){return jdbc.query("SELECT o.*,c.code course_code,c.title course_title,s.name semester_name FROM academic_course_offerings o JOIN academic_courses c ON c.id=o.course_id JOIN academic_semesters s ON s.id=o.semester_id WHERE o.id=? AND o.archived_at IS NULL AND c.archived_at IS NULL AND s.archived_at IS NULL",(rs,n)->offering(rs.getObject("id",UUID.class),rs.getObject("course_id",UUID.class),rs.getString("course_code"),rs.getString("course_title"),rs.getObject("semester_id",UUID.class),rs.getString("semester_name"),rs.getString("section_code"),rs.getInt("capacity"),instant(rs.getTimestamp("archived_at"))),id).stream().findFirst().orElse(null);}

    public void faculty(UUID id,String code,String name,String desc,boolean update){if(update) jdbc.update("UPDATE academic_faculties SET code=?,name=?,description=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",code,name,desc,id); else jdbc.update("INSERT INTO academic_faculties(id,code,name,description,created_at,updated_at) VALUES(?,?,?,?,now(),now())",id,code,name,desc);}
    public void department(UUID id,UUID faculty,String code,String name,String desc,boolean update){if(update) jdbc.update("UPDATE academic_departments SET faculty_id=?,code=?,name=?,description=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",faculty,code,name,desc,id); else jdbc.update("INSERT INTO academic_departments(id,faculty_id,code,name,description,created_at,updated_at) VALUES(?,?,?,?,?,now(),now())",id,faculty,code,name,desc);}
    public void year(UUID id,String name,java.time.LocalDate start,java.time.LocalDate end,boolean update){if(update)jdbc.update("UPDATE academic_years SET name=?,starts_on=?,ends_on=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",name,start,end,id);else jdbc.update("INSERT INTO academic_years(id,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,?,?,now(),now())",id,name,start,end);}
    public void semester(UUID id,UUID year,String code,String name,java.time.LocalDate start,java.time.LocalDate end,boolean update){if(update)jdbc.update("UPDATE academic_semesters SET academic_year_id=?,code=?,name=?,starts_on=?,ends_on=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",year,code,name,start,end,id);else jdbc.update("INSERT INTO academic_semesters(id,academic_year_id,code,name,starts_on,ends_on,created_at,updated_at) VALUES(?,?,?,?,?,?,now(),now())",id,year,code,name,start,end);}
    public void course(UUID id,UUID dept,String code,String title,String desc,int credits,List<UUID> prerequisites,boolean update){
        if(update) jdbc.update("UPDATE academic_courses SET department_id=?,code=?,title=?,description=?,credits=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",dept,code,title,desc,credits,id);
        else jdbc.update("INSERT INTO academic_courses(id,department_id,code,title,description,credits,created_at,updated_at) VALUES(?,?,?,?,?,?,now(),now())",id,dept,code,title,desc,credits);
        jdbc.update("DELETE FROM academic_course_prerequisites WHERE course_id=?",id);
        if(prerequisites!=null) prerequisites.forEach(pre->jdbc.update("INSERT INTO academic_course_prerequisites(course_id,prerequisite_course_id) VALUES(?,?)",id,pre));
    }
    public void offering(UUID id,UUID course,UUID semester,String section,int capacity,List<UUID> professors,boolean update){
        if(update) jdbc.update("UPDATE academic_course_offerings SET course_id=?,semester_id=?,section_code=?,capacity=?,updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",course,semester,section,capacity,id);
        else jdbc.update("INSERT INTO academic_course_offerings(id,course_id,semester_id,section_code,capacity,created_at,updated_at) VALUES(?,?,?,?,?,now(),now())",id,course,semester,section,capacity);
        jdbc.update("DELETE FROM academic_teaching_assignments WHERE offering_id=?",id);
        if(professors!=null) professors.forEach(prof->jdbc.update("INSERT INTO academic_teaching_assignments(id,offering_id,professor_user_id,assigned_at) VALUES(?,?,?,now())",UUID.randomUUID(),id,prof));
    }
    public boolean active(String table,UUID id){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM "+table+" WHERE id=? AND archived_at IS NULL)",Boolean.class,id));}
    public boolean facultyExists(UUID id){return active("academic_faculties",id);} public boolean departmentExists(UUID id){return active("academic_departments",id);} public boolean yearExists(UUID id){return active("academic_years",id);} public boolean semesterExists(UUID id){return active("academic_semesters",id);} public boolean courseExists(UUID id){return active("academic_courses",id);} public boolean offeringExists(UUID id){return active("academic_course_offerings",id);}
    public boolean semesterInsideYear(UUID yearId,java.time.LocalDate start,java.time.LocalDate end){return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM academic_years WHERE id=? AND archived_at IS NULL AND starts_on<=? AND ends_on>=?)",Boolean.class,yearId,start,end));}
    public boolean hasPrerequisiteCycle(UUID courseId,List<UUID> proposed){
        for(UUID prerequisite:proposed){
            Boolean cycle=jdbc.queryForObject("WITH RECURSIVE required(course_id) AS (SELECT prerequisite_course_id FROM academic_course_prerequisites WHERE course_id=? UNION SELECT p.prerequisite_course_id FROM academic_course_prerequisites p JOIN required r ON p.course_id=r.course_id) SELECT EXISTS(SELECT 1 FROM required WHERE course_id=?)",Boolean.class,prerequisite,courseId);
            if(Boolean.TRUE.equals(cycle))return true;
        }
        return false;
    }
    public boolean hasActiveChildren(String parent,UUID id){if(parent.equals("academic_course_offerings"))return false;String sql=switch(parent){
        case "academic_faculties" -> "SELECT EXISTS(SELECT 1 FROM academic_departments WHERE faculty_id=? AND archived_at IS NULL)";
        case "academic_departments" -> "SELECT EXISTS(SELECT 1 FROM academic_courses WHERE department_id=? AND archived_at IS NULL)";
        case "academic_years" -> "SELECT EXISTS(SELECT 1 FROM academic_semesters WHERE academic_year_id=? AND archived_at IS NULL)";
        case "academic_semesters" -> "SELECT EXISTS(SELECT 1 FROM academic_course_offerings WHERE semester_id=? AND archived_at IS NULL)";
        case "academic_courses" -> "SELECT EXISTS(SELECT 1 FROM academic_course_offerings WHERE course_id=? AND archived_at IS NULL) OR EXISTS(SELECT 1 FROM academic_course_prerequisites WHERE prerequisite_course_id=?)";
        default -> throw new IllegalArgumentException("Unknown catalogue parent");
    }; return parent.equals("academic_courses")
            ? Boolean.TRUE.equals(jdbc.queryForObject(sql,Boolean.class,id,id))
            : Boolean.TRUE.equals(jdbc.queryForObject(sql,Boolean.class,id));}
    public void archive(String table,UUID id){jdbc.update("UPDATE "+table+" SET archived_at=now(),updated_at=now(),version=version+1 WHERE id=? AND archived_at IS NULL",id);}

    private <T> Page<T> page(String dataSql,String countSql,RowMapper<T> mapper,int page,int size,Object... args){
        long total=jdbc.queryForObject(countSql,Long.class,args);
        List<Object> dataArgs=new ArrayList<>(java.util.Arrays.asList(args)); dataArgs.add(size); dataArgs.add((long)page*size);
        List<T> content=jdbc.query(dataSql,mapper,dataArgs.toArray());
        return new Page<>(content,page,size,total,(int)Math.ceil((double)total/size));
    }
    private Course course(UUID id,UUID department,String depName,String code,String title,String desc,int credits,java.time.Instant archived){List<UUID> pre=jdbc.queryForList("SELECT prerequisite_course_id FROM academic_course_prerequisites WHERE course_id=? ORDER BY prerequisite_course_id",UUID.class,id);return new Course(id,department,depName,code,title,desc,credits,pre,archived);}
    private Offering offering(UUID id,UUID course,String courseCode,String title,UUID semester,String semesterName,String section,int capacity,java.time.Instant archived){List<UUID> prof=jdbc.queryForList("SELECT professor_user_id FROM academic_teaching_assignments WHERE offering_id=? ORDER BY professor_user_id",UUID.class,id);return new Offering(id,course,courseCode,title,semester,semesterName,section,capacity,prof,archived);}
    private static java.time.Instant instant(Timestamp t){return t==null?null:t.toInstant();}
}
