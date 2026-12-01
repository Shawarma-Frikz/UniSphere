package com.unisphere.enrollment.application;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingDetails;
import com.unisphere.catalogue.api.EnrollmentCatalogueDirectory.OfferingPage;
import com.unisphere.enrollment.api.EnrollmentDtos.WindowRequest;
import com.unisphere.enrollment.domain.EnrollmentModels.*;
import com.unisphere.enrollment.infrastructure.EnrollmentRepository;

@Service
public class EnrollmentService {
    private final EnrollmentRepository repository;
    private final EnrollmentCatalogueDirectory catalogue;
    private final Clock clock;
    public EnrollmentService(EnrollmentRepository repository,EnrollmentCatalogueDirectory catalogue,Clock clock){this.repository=repository;this.catalogue=catalogue;this.clock=clock;}

    @Transactional(readOnly=true) public Page<OfferingDetails> eligible(UUID student,String query,int page,int size){checkPage(page,size);Instant now=clock.instant();List<Window> windows=repository.openWindows(now);Set<UUID> completed=new HashSet<>(repository.completedCourses(student));List<OfferingDetails> all=new ArrayList<>();
        for(Window window:windows){for(int offset=0;;offset++){OfferingPage batch=catalogue.offerings(window.semesterId(),clean(query),offset,100);for(OfferingDetails o:batch.content())if(o.seatsTaken()<o.capacity()&&!repository.hasCourse(student,o.courseId(),o.semesterId())&&completed.containsAll(o.prerequisiteCourseIds())&&repository.credits(student,o.semesterId())+o.credits()<=window.maxCredits())all.add(o);if(batch.content().size()<100)break;}}
        long from=(long)page*size;List<OfferingDetails> content=from>=all.size()?List.of():List.copyOf(all.subList((int)from,(int)Math.min(all.size(),from+size)));return new Page<>(content,page,size,all.size(),(int)((all.size()+size-1)/size));}

    @Transactional public Enrollment enroll(UUID student,UUID offeringId){OfferingDetails offering=catalogue.findOffering(offeringId);if(offering==null)throw error(HttpStatus.NOT_FOUND,"OFFERING_NOT_FOUND","The course offering was not found.");
        Window window=repository.lockWindow(offering.semesterId());Instant now=clock.instant();if(window==null||window.cancelledAt()!=null||now.isBefore(window.opensAt())||!now.isBefore(window.closesAt()))throw error(HttpStatus.CONFLICT,"REGISTRATION_CLOSED","Registration is not currently open for this course.");
        offering=catalogue.findOffering(offeringId);if(offering==null||!offering.semesterId().equals(window.semesterId()))throw error(HttpStatus.CONFLICT,"OFFERING_CHANGED","The course offering changed while enrollment was being processed.");
        if(repository.hasCourse(student,offering.courseId(),offering.semesterId()))throw error(HttpStatus.CONFLICT,"DUPLICATE_ENROLLMENT","You are already enrolled in this course for this semester.");
        Set<UUID> completed=new HashSet<>(repository.completedCourses(student));if(!completed.containsAll(offering.prerequisiteCourseIds()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"PREREQUISITES_NOT_MET","Complete all required prerequisite courses before enrolling.");
        if(repository.credits(student,offering.semesterId())+offering.credits()>window.maxCredits())throw error(HttpStatus.UNPROCESSABLE_CONTENT,"CREDIT_LIMIT_EXCEEDED","This enrollment would exceed the semester credit limit.");
        if(!catalogue.reserveSeat(offeringId))throw error(HttpStatus.CONFLICT,"OFFERING_FULL","No seats remain in this course offering.");
        UUID id=UUID.randomUUID();try{repository.save(id,student,offering.id(),offering.courseId(),offering.semesterId(),offering.courseCode(),offering.courseTitle(),offering.sectionCode(),offering.semesterName(),offering.credits(),now);repository.confirmation(UUID.randomUUID(),id,student,"Enrollment confirmed: "+offering.courseCode()+" — "+offering.sectionCode()+".",now);}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"ENROLLMENT_CONFLICT","The enrollment conflicts with an existing record. Refresh your enrollments and try again.");}return repository.enrollment(id);}

    @Transactional(readOnly=true) public Page<Enrollment> mine(UUID student,int page,int size){checkPage(page,size);return repository.enrollments(student,page,size);}
    @Transactional(readOnly=true) public Enrollment mine(UUID id,UUID student){Enrollment value=repository.ownedEnrollment(id,student);if(value==null)throw error(HttpStatus.NOT_FOUND,"ENROLLMENT_NOT_FOUND","The enrollment was not found.");return value;}
    @Transactional(readOnly=true) public Page<Confirmation> confirmations(UUID student,int page,int size){checkPage(page,size);return repository.confirmations(student,page,size);}
    @Transactional(readOnly=true) public Page<Window> windows(int page,int size){checkPage(page,size);return repository.windows(page,size);}
    @Transactional public Window createWindow(WindowRequest request){validateWindow(request);UUID id=UUID.randomUUID();try{repository.createWindow(id,request.semesterId(),request.opensAt(),request.closesAt(),request.maxCreditsPerStudent());}catch(DataIntegrityViolationException ex){throw error(HttpStatus.CONFLICT,"REGISTRATION_WINDOW_CONFLICT","The semester is missing or already has a registration window.");}return repository.window(id);}
    @Transactional public Window updateWindow(UUID id,WindowRequest request){validateWindow(request);Window old=repository.window(id);if(old==null)throw error(HttpStatus.NOT_FOUND,"REGISTRATION_WINDOW_NOT_FOUND","The registration window was not found.");if(!old.semesterId().equals(request.semesterId()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"SEMESTER_IMMUTABLE","A registration window cannot be moved to another semester.");if(old.cancelledAt()!=null)throw error(HttpStatus.CONFLICT,"REGISTRATION_WINDOW_CANCELLED","A cancelled registration window cannot be edited.");repository.updateWindow(id,request.opensAt(),request.closesAt(),request.maxCreditsPerStudent());return repository.window(id);}
    @Transactional public void cancelWindow(UUID id){Window value=repository.window(id);if(value==null)throw error(HttpStatus.NOT_FOUND,"REGISTRATION_WINDOW_NOT_FOUND","The registration window was not found.");repository.cancelWindow(id);}
    private static void validateWindow(WindowRequest r){if(!r.closesAt().isAfter(r.opensAt()))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_REGISTRATION_WINDOW","The closing time must be after the opening time.");}
    private static String clean(String q){if(q==null||q.isBlank())return null;return q.trim();}
    private static void checkPage(int page,int size){if(page<0||size<1||size>100)throw error(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Page must be non-negative and size must be between 1 and 100.");}
    private static EnrollmentException error(HttpStatus status,String code,String detail){return new EnrollmentException(status,code,detail);}
}
