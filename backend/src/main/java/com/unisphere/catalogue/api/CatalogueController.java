package com.unisphere.catalogue.api;

import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import com.unisphere.common.api.RequestRateLimiter;
import com.unisphere.catalogue.api.CatalogueDtos.*;
import com.unisphere.catalogue.application.CatalogueService;
import com.unisphere.catalogue.domain.CatalogueModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/catalogue")
@Tag(name="Academic catalogue", description="Public academic catalogue reads and permission-protected administrative maintenance")
public class CatalogueController {
    private final CatalogueService service;
    private final RequestRateLimiter rateLimiter;
    public CatalogueController(CatalogueService service,RequestRateLimiter rateLimiter){this.service=service;this.rateLimiter=rateLimiter;}
    private void limitSearch(String query,HttpServletRequest request){if(query!=null&&!query.isBlank())rateLimiter.check("catalogue-search",request.getRemoteAddr(),120,60);}

    @GetMapping("/faculties") @Operation(summary="Search faculties")
    public PageResponse<Faculty> faculties(@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest request){limitSearch(q,request);return page(service.faculties(q,page,size));}
    @GetMapping("/faculties/{id}") public Faculty faculty(@PathVariable UUID id){return service.faculty(id);}
    @GetMapping("/departments") @Operation(summary="Search departments, optionally by faculty")
    public PageResponse<Department> departments(@RequestParam(required=false) UUID facultyId,@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest request){limitSearch(q,request);return page(service.departments(facultyId,q,page,size));}
    @GetMapping("/departments/{id}") public Department department(@PathVariable UUID id){return service.department(id);}
    @GetMapping("/academic-years") public PageResponse<AcademicYear> years(@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest request){limitSearch(q,request);return page(service.years(q,page,size));}
    @GetMapping("/academic-years/{id}") public AcademicYear year(@PathVariable UUID id){return service.year(id);}
    @GetMapping("/semesters") public PageResponse<Semester> semesters(@RequestParam(required=false) UUID academicYearId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.semesters(academicYearId,page,size));}
    @GetMapping("/semesters/{id}") public Semester semester(@PathVariable UUID id){return service.semester(id);}
    @GetMapping("/courses") @Operation(summary="Search courses by title/code and department")
    public PageResponse<Course> courses(@RequestParam(required=false) UUID departmentId,@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest request){limitSearch(q,request);return page(service.courses(departmentId,q,page,size));}
    @GetMapping("/courses/{id}") public Course course(@PathVariable UUID id){return service.course(id);}
    @GetMapping("/offerings") @Operation(summary="Search course offerings by course and semester")
    public PageResponse<Offering> offerings(@RequestParam(required=false) UUID courseId,@RequestParam(required=false) UUID semesterId,@RequestParam(required=false) String q,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,HttpServletRequest request){limitSearch(q,request);return page(service.offerings(courseId,semesterId,q,page,size));}
    @GetMapping("/offerings/{id}") public Offering offering(@PathVariable UUID id){return service.offering(id);}

    @PostMapping("/faculties") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createFaculty(@Valid @RequestBody FacultyRequest r){UUID id=service.createFaculty(r);return created("faculties",id);}
    @PutMapping("/faculties/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateFaculty(@PathVariable UUID id,@Valid @RequestBody FacultyRequest r){service.updateFaculty(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/faculties/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveFaculty(@PathVariable UUID id){service.archiveFaculty(id);return ResponseEntity.noContent().build();}

    @PostMapping("/departments") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createDepartment(@Valid @RequestBody DepartmentRequest r){return created("departments",service.createDepartment(r));}
    @PutMapping("/departments/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateDepartment(@PathVariable UUID id,@Valid @RequestBody DepartmentRequest r){service.updateDepartment(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/departments/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveDepartment(@PathVariable UUID id){service.archiveDepartment(id);return ResponseEntity.noContent().build();}

    @PostMapping("/academic-years") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createYear(@Valid @RequestBody AcademicYearRequest r){return created("academic-years",service.createYear(r));}
    @PutMapping("/academic-years/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateYear(@PathVariable UUID id,@Valid @RequestBody AcademicYearRequest r){service.updateYear(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/academic-years/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveYear(@PathVariable UUID id){service.archiveYear(id);return ResponseEntity.noContent().build();}

    @PostMapping("/semesters") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createSemester(@Valid @RequestBody SemesterRequest r){return created("semesters",service.createSemester(r));}
    @PutMapping("/semesters/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateSemester(@PathVariable UUID id,@Valid @RequestBody SemesterRequest r){service.updateSemester(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/semesters/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveSemester(@PathVariable UUID id){service.archiveSemester(id);return ResponseEntity.noContent().build();}

    @PostMapping("/courses") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createCourse(@Valid @RequestBody CourseRequest r){return created("courses",service.createCourse(r));}
    @PutMapping("/courses/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateCourse(@PathVariable UUID id,@Valid @RequestBody CourseRequest r){service.updateCourse(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/courses/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveCourse(@PathVariable UUID id){service.archiveCourse(id);return ResponseEntity.noContent().build();}

    @PostMapping("/offerings") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> createOffering(@Valid @RequestBody OfferingRequest r){return created("offerings",service.createOffering(r));}
    @PutMapping("/offerings/{id}") @PreAuthorize("hasAuthority('CATALOGUE_WRITE')") public ResponseEntity<Void> updateOffering(@PathVariable UUID id,@Valid @RequestBody OfferingRequest r){service.updateOffering(id,r);return ResponseEntity.noContent().build();}
    @DeleteMapping("/offerings/{id}") @PreAuthorize("hasAuthority('CATALOGUE_ARCHIVE')") public ResponseEntity<Void> archiveOffering(@PathVariable UUID id){service.archiveOffering(id);return ResponseEntity.noContent().build();}

    private static ResponseEntity<Void> created(String resource,UUID id){return ResponseEntity.created(URI.create("/api/v1/catalogue/"+resource+"/"+id)).build();}
    private static <T> PageResponse<T> page(Page<T> p){return new PageResponse<>(p.content(),p.page(),p.size(),p.totalElements(),p.totalPages());}
}
