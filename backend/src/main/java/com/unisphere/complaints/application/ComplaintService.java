package com.unisphere.complaints.application;

import java.time.Clock;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.common.api.AuditTrail;
import com.unisphere.communication.api.CommunicationGateway;
import com.unisphere.complaints.api.ComplaintDtos.*;
import com.unisphere.complaints.domain.ComplaintModels.*;
import com.unisphere.complaints.infrastructure.ComplaintRepository;
import com.unisphere.identity.api.IdentityDirectory;

@Service
public class ComplaintService {
    private final ComplaintRepository repository;private final IdentityDirectory identities;private final CommunicationGateway communication;private final AuditTrail audit;private final Clock clock;
    public ComplaintService(ComplaintRepository repository,IdentityDirectory identities,CommunicationGateway communication,AuditTrail audit,Clock clock){this.repository=repository;this.identities=identities;this.communication=communication;this.audit=audit;this.clock=clock;}

    @Transactional public Complaint create(UUID owner,CreateRequest request){
        IdentityDirectory.UserContact user=identities.activeVerifiedContact(owner).orElse(null);
        if(user==null||!user.roles().contains("STUDENT"))
            throw error(HttpStatus.FORBIDDEN,"STUDENT_ACCOUNT_REQUIRED","Only active students may submit complaints.");
        UUID id=UUID.randomUUID();
        var now=clock.instant();
        String code="US-"+now.atZone(java.time.ZoneOffset.UTC).getYear()+"-"+id.toString().substring(0,8).toUpperCase(Locale.ROOT);
        Complaint value=repository.create(id,code,owner,request.category().name(),request.title().trim(),request.description().trim(),now);
        audit.record(owner,"COMPLAINT_SUBMITTED","COMPLAINT",id,"category="+request.category().name());
        for(IdentityDirectory.UserContact recipient:identities.activeVerifiedUsersWithAnyRoleAndPermission(
                Set.of("ADMIN","SUPER_ADMIN"),"COMPLAINT_PROCESS")){
            if(!recipient.id().equals(owner))
                communication.notifyUser(recipient.id(),"COMPLAINT","New complaint submitted",
                        "A new complaint "+code+" requires review.","COMPLAINT",id,true);
        }
        return value;
    }
    @Transactional(readOnly=true) public Page<Complaint> mine(UUID owner,int page,int size){checkPage(page,size);return repository.mine(owner,page,size);}
    @Transactional(readOnly=true) public Page<Complaint> queue(String status,int page,int size){checkPage(page,size);String normalized=status==null||status.isBlank()?null:status.trim().toUpperCase(Locale.ROOT);if(normalized!=null)try{Status.valueOf(normalized);}catch(IllegalArgumentException e){throw error(HttpStatus.BAD_REQUEST,"INVALID_COMPLAINT_STATUS","Choose a recognized complaint status.");}return repository.queue(normalized,page,size);}
    @Transactional(readOnly=true) public Detail detail(UUID actor,UUID id,boolean staff){Complaint complaint=repository.complaint(id);if(complaint==null||!staff&&!complaint.ownerId().equals(actor))throw error(HttpStatus.NOT_FOUND,"COMPLAINT_NOT_FOUND","The complaint was not found.");return detail(complaint,staff);}
    @Transactional public Complaint assign(UUID actor,UUID id,UUID assignee){Complaint complaint=repository.lock(id);if(complaint==null)throw error(HttpStatus.NOT_FOUND,"COMPLAINT_NOT_FOUND","The complaint was not found.");if(assignee!=null&&!identities.isActiveVerifiedAdmin(assignee))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_COMPLAINT_ASSIGNEE","The assignee must be an active verified administrator.");repository.assign(id,assignee,clock.instant());audit.record(actor,"COMPLAINT_ASSIGNED","COMPLAINT",id,assignee==null?"assigned=false":"assigned=true");if(assignee!=null)communication.notifyUser(assignee,"COMPLAINT","Complaint assigned","A complaint has been assigned to you.","COMPLAINT",id,true);return repository.complaint(id);}
    @Transactional public Complaint changeStatus(UUID actor,UUID id,Status next){Complaint complaint=repository.lock(id);if(complaint==null)throw error(HttpStatus.NOT_FOUND,"COMPLAINT_NOT_FOUND","The complaint was not found.");Status current=Status.valueOf(complaint.status());if(!allowed(current,next))throw error(HttpStatus.CONFLICT,"INVALID_COMPLAINT_TRANSITION","That status change is not allowed.");if(current==next)return complaint;var now=clock.instant();repository.status(id,current.name(),next.name(),actor,now);audit.record(actor,"COMPLAINT_STATUS_CHANGED","COMPLAINT",id,"from="+current.name()+";to="+next.name());if(!complaint.ownerId().equals(actor))communication.notifyUser(complaint.ownerId(),"COMPLAINT","Complaint updated","Your request "+complaint.ticketCode()+" is now "+next.name().toLowerCase(Locale.ROOT).replace('_',' ')+".","COMPLAINT",id,true);return repository.complaint(id);}
    @Transactional public void comment(UUID actor,UUID id,String body,boolean internalNote,boolean staff){Complaint complaint=repository.lock(id);if(complaint==null||!staff&&!complaint.ownerId().equals(actor))throw error(HttpStatus.NOT_FOUND,"COMPLAINT_NOT_FOUND","The complaint was not found.");if(complaint.status().equals("CLOSED"))throw error(HttpStatus.CONFLICT,"COMPLAINT_CLOSED","A closed complaint cannot receive new comments.");if(internalNote&&!staff)throw error(HttpStatus.FORBIDDEN,"INTERNAL_NOTE_FORBIDDEN","Only authorized staff may add an internal note.");String visibility=internalNote?"INTERNAL":"PUBLIC";repository.addComment(id,actor,visibility,body.trim(),clock.instant());audit.record(actor,"COMPLAINT_COMMENT_ADDED","COMPLAINT",id,"visibility="+visibility);if(staff&&!internalNote&&!complaint.ownerId().equals(actor))communication.notifyUser(complaint.ownerId(),"COMPLAINT","New complaint reply","There is a new reply on request "+complaint.ticketCode()+".","COMPLAINT",id,true);else if(!staff&&complaint.assigneeId()!=null&&!complaint.assigneeId().equals(actor))communication.notifyUser(complaint.assigneeId(),"COMPLAINT","New complaint comment","The requester added a reply to an assigned complaint.","COMPLAINT",id,true);}
    private Detail detail(Complaint c,boolean staff){return new Detail(c,repository.comments(c.id(),staff),repository.history(c.id()));}
    private static boolean allowed(Status from,Status to){return switch(from){case OPEN->Set.of(Status.IN_PROGRESS,Status.CLOSED).contains(to);case IN_PROGRESS->Set.of(Status.WAITING_FOR_STUDENT,Status.RESOLVED,Status.CLOSED).contains(to);case WAITING_FOR_STUDENT->Set.of(Status.IN_PROGRESS,Status.RESOLVED,Status.CLOSED).contains(to);case RESOLVED->Set.of(Status.IN_PROGRESS,Status.CLOSED).contains(to);case CLOSED->false;};}
    private static void checkPage(int page,int size){if(page<0||size<1||size>100)throw error(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Page must be non-negative and size must be between 1 and 100.");}
    private static ComplaintException error(HttpStatus status,String code,String detail){return new ComplaintException(status,code,detail);}
}
