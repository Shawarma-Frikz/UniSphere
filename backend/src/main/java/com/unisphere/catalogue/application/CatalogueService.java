package com.unisphere.catalogue.application;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.catalogue.api.CatalogueDtos.*;
import com.unisphere.catalogue.domain.CatalogueModels.*;
import com.unisphere.catalogue.infrastructure.CatalogueRepository;
import com.unisphere.catalogue.infrastructure.CatalogueReadCache;
import com.unisphere.identity.api.IdentityDirectory;

@Service
public class CatalogueService {
    private final CatalogueRepository repository;
    private final IdentityDirectory identityDirectory;
    private final CatalogueReadCache readCache;
    public CatalogueService(CatalogueRepository repository,IdentityDirectory identityDirectory,CatalogueReadCache readCache){this.repository=repository;this.identityDirectory=identityDirectory;this.readCache=readCache;}

    public Page<Faculty> faculties(String q,int page,int size){checkPage(page,size);String query=clean(q);return readCache.page("catalogue-faculties",key(query,page,size),Faculty.class,()->repository.faculties(query,page,size));}
    public Page<Department> departments(UUID facultyId,String q,int page,int size){checkPage(page,size);String query=clean(q);return readCache.page("catalogue-departments",key(facultyId,query,page,size),Department.class,()->repository.departments(facultyId,query,page,size));}
    public Page<AcademicYear> years(String q,int page,int size){checkPage(page,size);String query=clean(q);return readCache.page("catalogue-years",key(query,page,size),AcademicYear.class,()->repository.years(query,page,size));}
    public Page<Semester> semesters(UUID yearId,int page,int size){checkPage(page,size);return readCache.page("catalogue-semesters",key(yearId,page,size),Semester.class,()->repository.semesters(yearId,page,size));}
    public Page<Course> courses(UUID departmentId,String q,int page,int size){checkPage(page,size);String query=clean(q);return readCache.page("catalogue-courses",key(departmentId,query,page,size),Course.class,()->repository.courses(departmentId,query,page,size));}
    public Page<Offering> offerings(UUID courseId,UUID semesterId,String q,int page,int size){checkPage(page,size);String query=clean(q);return readCache.page("catalogue-offerings",key(courseId,semesterId,query,page,size),Offering.class,()->repository.offerings(courseId,semesterId,query,page,size));}
    public Faculty faculty(UUID id){Faculty value=repository.faculty(id);return found(value,"FACULTY_NOT_FOUND");}
    public Department department(UUID id){Department value=repository.department(id);return found(value,"DEPARTMENT_NOT_FOUND");}
    public AcademicYear year(UUID id){AcademicYear value=repository.year(id);return found(value,"ACADEMIC_YEAR_NOT_FOUND");}
    public Semester semester(UUID id){Semester value=repository.semester(id);return found(value,"SEMESTER_NOT_FOUND");}
    public Course course(UUID id){Course value=repository.course(id);return found(value,"COURSE_NOT_FOUND");}
    public Offering offering(UUID id){Offering value=repository.offering(id);return found(value,"OFFERING_NOT_FOUND");}

    @Transactional public UUID createFaculty(FacultyRequest r){UUID id=UUID.randomUUID();write(()->repository.faculty(id,normCode(r.code()),norm(r.name()),clean(r.description()),false));return id;}
    @Transactional public void updateFaculty(UUID id,FacultyRequest r){require(repository.facultyExists(id),"FACULTY_NOT_FOUND","Faculty was not found.");write(()->repository.faculty(id,normCode(r.code()),norm(r.name()),clean(r.description()),true));}
    @Transactional public UUID createDepartment(DepartmentRequest r){require(repository.facultyExists(r.facultyId()),"FACULTY_NOT_FOUND","Faculty was not found.");UUID id=UUID.randomUUID();write(()->repository.department(id,r.facultyId(),normCode(r.code()),norm(r.name()),clean(r.description()),false));return id;}
    @Transactional public void updateDepartment(UUID id,DepartmentRequest r){require(repository.departmentExists(id),"DEPARTMENT_NOT_FOUND","Department was not found.");require(repository.facultyExists(r.facultyId()),"FACULTY_NOT_FOUND","Faculty was not found.");write(()->repository.department(id,r.facultyId(),normCode(r.code()),norm(r.name()),clean(r.description()),true));}
    @Transactional public UUID createYear(AcademicYearRequest r){dates(r.startsOn(),r.endsOn());UUID id=UUID.randomUUID();write(()->repository.year(id,norm(r.name()),r.startsOn(),r.endsOn(),false));return id;}
    @Transactional public void updateYear(UUID id,AcademicYearRequest r){require(repository.yearExists(id),"ACADEMIC_YEAR_NOT_FOUND","Academic year was not found.");dates(r.startsOn(),r.endsOn());write(()->repository.year(id,norm(r.name()),r.startsOn(),r.endsOn(),true));}
    @Transactional public UUID createSemester(SemesterRequest r){require(repository.yearExists(r.academicYearId()),"ACADEMIC_YEAR_NOT_FOUND","Academic year was not found.");dates(r.startsOn(),r.endsOn());require(repository.semesterInsideYear(r.academicYearId(),r.startsOn(),r.endsOn()),"SEMESTER_OUTSIDE_YEAR","Semester dates must fit inside the academic year.");UUID id=UUID.randomUUID();write(()->repository.semester(id,r.academicYearId(),normCode(r.code()),norm(r.name()),r.startsOn(),r.endsOn(),false));return id;}
    @Transactional public void updateSemester(UUID id,SemesterRequest r){require(repository.semesterExists(id),"SEMESTER_NOT_FOUND","Semester was not found.");require(repository.yearExists(r.academicYearId()),"ACADEMIC_YEAR_NOT_FOUND","Academic year was not found.");dates(r.startsOn(),r.endsOn());require(repository.semesterInsideYear(r.academicYearId(),r.startsOn(),r.endsOn()),"SEMESTER_OUTSIDE_YEAR","Semester dates must fit inside the academic year.");write(()->repository.semester(id,r.academicYearId(),normCode(r.code()),norm(r.name()),r.startsOn(),r.endsOn(),true));}
    @Transactional public UUID createCourse(CourseRequest r){validateCourse(r);UUID id=UUID.randomUUID();write(()->repository.course(id,r.departmentId(),normCode(r.code()),norm(r.title()),clean(r.description()),r.credits(),distinct(r.prerequisiteIds()),false));return id;}
    @Transactional public void updateCourse(UUID id,CourseRequest r){require(repository.courseExists(id),"COURSE_NOT_FOUND","Course was not found.");validateCourse(r);List<UUID> prerequisites=distinct(r.prerequisiteIds());if(prerequisites.contains(id))throw bad("INVALID_PREREQUISITE","A course cannot require itself.");if(repository.hasPrerequisiteCycle(id,prerequisites))throw bad("PREREQUISITE_CYCLE","Prerequisite relationships cannot contain a cycle.");write(()->repository.course(id,r.departmentId(),normCode(r.code()),norm(r.title()),clean(r.description()),r.credits(),prerequisites,true));}
    @Transactional public UUID createOffering(OfferingRequest r){validateOffering(r);UUID id=UUID.randomUUID();write(()->repository.offering(id,r.courseId(),r.semesterId(),normCode(r.sectionCode()),r.capacity(),distinct(r.professorIds()),false));return id;}
    @Transactional public void updateOffering(UUID id,OfferingRequest r){require(repository.offeringExists(id),"OFFERING_NOT_FOUND","Course offering was not found.");validateOffering(r);write(()->repository.offering(id,r.courseId(),r.semesterId(),normCode(r.sectionCode()),r.capacity(),distinct(r.professorIds()),true));}

    @Transactional public void archiveFaculty(UUID id){archive("academic_faculties",id,repository.facultyExists(id),"FACULTY_NOT_FOUND");}
    @Transactional public void archiveDepartment(UUID id){archive("academic_departments",id,repository.departmentExists(id),"DEPARTMENT_NOT_FOUND");}
    @Transactional public void archiveYear(UUID id){archive("academic_years",id,repository.yearExists(id),"ACADEMIC_YEAR_NOT_FOUND");}
    @Transactional public void archiveSemester(UUID id){archive("academic_semesters",id,repository.semesterExists(id),"SEMESTER_NOT_FOUND");}
    @Transactional public void archiveCourse(UUID id){archive("academic_courses",id,repository.courseExists(id),"COURSE_NOT_FOUND");}
    @Transactional public void archiveOffering(UUID id){archive("academic_course_offerings",id,repository.offeringExists(id),"OFFERING_NOT_FOUND");}
    private void archive(String table,UUID id,boolean exists,String code){require(exists,code,"Catalogue record was not found.");if(repository.hasActiveChildren(table,id))throw new CatalogueException(HttpStatus.CONFLICT,"ACTIVE_CHILD_RECORDS","Archive active child records before archiving this catalogue record.");repository.archive(table,id);readCache.invalidateAfterCommit();}

    private void validateCourse(CourseRequest r){require(repository.departmentExists(r.departmentId()),"DEPARTMENT_NOT_FOUND","Department was not found.");if(r.prerequisiteIds()!=null){if(new HashSet<>(r.prerequisiteIds()).size()!=r.prerequisiteIds().size())throw bad("DUPLICATE_PREREQUISITE","Prerequisite courses must be unique.");for(UUID id:r.prerequisiteIds())require(repository.courseExists(id),"PREREQUISITE_NOT_FOUND","A prerequisite course was not found.");}}
    private void validateOffering(OfferingRequest r){require(repository.courseExists(r.courseId()),"COURSE_NOT_FOUND","Course was not found.");require(repository.semesterExists(r.semesterId()),"SEMESTER_NOT_FOUND","Semester was not found.");if(r.professorIds()!=null){if(new HashSet<>(r.professorIds()).size()!=r.professorIds().size())throw bad("DUPLICATE_PROFESSOR","Professor assignments must be unique.");for(UUID id:r.professorIds())require(identityDirectory.isActiveVerifiedProfessor(id),"PROFESSOR_NOT_FOUND","An assigned account is not an active verified professor.");}}
    private static List<UUID> distinct(List<UUID> ids){return ids==null?List.of():List.copyOf(ids);}
    private static void dates(LocalDate start,LocalDate end){if(!end.isAfter(start))throw bad("INVALID_DATE_RANGE","The end date must be after the start date.");}
    private static void checkPage(int page,int size){if(page<0||size<1||size>100)throw new CatalogueException(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Page must be non-negative and size must be between 1 and 100.");}
    private static String norm(String value){return value.trim();} private static String normCode(String value){return value.trim().toUpperCase(Locale.ROOT);} private static String clean(String value){return value==null||value.isBlank()?null:value.trim();}
    private static String key(Object... values){StringBuilder key=new StringBuilder();for(Object value:values){String part=value==null?"<null>":value.toString();key.append(part.length()).append(':').append(part);}return key.toString();}
    private static void require(boolean condition,String code,String detail){if(!condition)throw bad(code,detail);}
    private static <T> T found(T value,String code){if(value==null)throw new CatalogueException(HttpStatus.NOT_FOUND,code,"Catalogue record was not found.");return value;}
    private static CatalogueException bad(String code,String detail){return new CatalogueException(HttpStatus.UNPROCESSABLE_CONTENT,code,detail);}
    private void write(Runnable action){try{action.run();readCache.invalidateAfterCommit();}catch(DataIntegrityViolationException ex){throw new CatalogueException(HttpStatus.CONFLICT,"CATALOGUE_CONFLICT","A matching catalogue record already exists or the change conflicts with related records.");}}
}
