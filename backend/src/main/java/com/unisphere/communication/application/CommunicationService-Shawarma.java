package com.unisphere.communication.application;

import java.time.Clock;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.common.api.AuditTrail;
import com.unisphere.communication.api.CommunicationGateway;
import com.unisphere.communication.api.CommunicationDtos.AnnouncementRequest;
import com.unisphere.communication.domain.CommunicationModels.*;
import com.unisphere.communication.infrastructure.CommunicationRepository;
import com.unisphere.identity.api.IdentityDirectory;
import com.unisphere.catalogue.api.CatalogueTeachingDirectory;
import com.unisphere.enrollment.api.EnrollmentScheduleDirectory;

@Service
public class CommunicationService implements CommunicationGateway {
    private static final Logger log=LoggerFactory.getLogger(CommunicationService.class);
    private final CommunicationRepository repository;private final IdentityDirectory identities;private final AuditTrail audit;private final CommunicationEmailSender email;private final Clock clock;private final CatalogueTeachingDirectory teaching;private final EnrollmentScheduleDirectory enrollments;
    public CommunicationService(CommunicationRepository repository,IdentityDirectory identities,AuditTrail audit,CommunicationEmailSender email,Clock clock,CatalogueTeachingDirectory teaching,EnrollmentScheduleDirectory enrollments){this.repository=repository;this.identities=identities;this.audit=audit;this.email=email;this.clock=clock;this.teaching=teaching;this.enrollments=enrollments;}

    @Override @Transactional public void notifyUser(UUID user,String category,String title,String message,String entityType,UUID entityId,boolean sendEmail){
        IdentityDirectory.UserContact recipient=identities.activeVerifiedContact(user).orElse(null);if(recipient==null)return;var now=clock.instant();
        if(repository.inAppEnabled(user))repository.notification(UUID.randomUUID(),user,category,title,message,entityType,entityId,now);
        if(sendEmail&&repository.emailEnabled(user))repository.queueEmail(UUID.randomUUID(),recipient.email(),title,message,now);
    }
    @Transactional(readOnly=true) public Page<Notification> myNotifications(UUID user,int page,int size){checkPage(page,size);return repository.notifications(user,page,size);}
    @Transactional(readOnly=true) public int unreadCount(UUID user){return repository.unread(user);}
    @Transactional public void markRead(UUID user,UUID notificationId){if(!repository.ownsNotification(notificationId,user))throw error(HttpStatus.NOT_FOUND,"NOTIFICATION_NOT_FOUND","The notification was not found.");repository.markRead(notificationId,user,clock.instant());}
    @Transactional(readOnly=true) public Preference preference(UUID user){return repository.preference(user);}
    @Transactional public Preference updatePreference(UUID user,boolean inApp,boolean emailEnabled){repository.savePreference(user,inApp,emailEnabled,clock.instant());return repository.preference(user);}

    @Transactional public Announcement publish(UUID actor,AnnouncementRequest request){Set<String> audiences=request.audienceRoles().stream().map(r->r.trim().toUpperCase(Locale.ROOT)).collect(java.util.stream.Collectors.toUnmodifiableSet());if(audiences.stream().anyMatch(r->!Set.of("STUDENT","PROFESSOR","ADMIN","SUPER_ADMIN").contains(r)))throw error(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_ANNOUNCEMENT_AUDIENCE","Choose one or more recognized account roles.");UUID id=UUID.randomUUID();var now=clock.instant();String title=request.title().trim();String body=request.body().trim();repository.announcement(id,title,body,actor,now);repository.announcementAudiences(id,audiences);
        for(IdentityDirectory.UserContact recipient:identities.activeVerifiedUsersWithAnyRole(audiences)){if(repository.inAppEnabled(recipient.id()))repository.notification(UUID.randomUUID(),recipient.id(),"ANNOUNCEMENT",title,body,"ANNOUNCEMENT",id,now);if(request.sendEmail()&&repository.emailEnabled(recipient.id()))repository.queueEmail(UUID.randomUUID(),recipient.email(),title,body,now);}
        audit.record(actor,"ANNOUNCEMENT_PUBLISHED","ANNOUNCEMENT",id,"audiences="+String.join(",",audiences.stream().sorted().toList())+";email="+request.sendEmail());return repository.announcement(id);}
    @Transactional public Announcement publishForOffering(UUID actor,UUID offeringId,com.unisphere.communication.api.CommunicationDtos.CourseAnnouncementRequest request){if(!identities.isActiveVerifiedProfessor(actor)||!teaching.isActiveOffering(offeringId)||!teaching.isAssignedProfessor(offeringId,actor))throw error(HttpStatus.NOT_FOUND,"OFFERING_NOT_FOUND","This assigned course section was not found.");UUID id=UUID.randomUUID();var now=clock.instant();String title=request.title().trim();String body=request.body().trim();repository.announcement(id,title,body,actor,offeringId,now);repository.announcementAudiences(id,Set.of("STUDENT"));var roster=enrollments.roster(offeringId);for(EnrollmentScheduleDirectory.StudentSummary student:roster)notifyUser(student.id(),"COURSE_ANNOUNCEMENT",title,body,"ANNOUNCEMENT",id,request.sendEmail());audit.record(actor,"COURSE_ANNOUNCEMENT_PUBLISHED","ANNOUNCEMENT",id,"offering="+offeringId+";recipients="+roster.size()+";email="+request.sendEmail());return repository.announcement(id);}
    @Transactional(readOnly=true) public Page<Announcement> announcements(UUID user,int page,int size){checkPage(page,size);return repository.announcements(user,page,size);}
    @Transactional public void archive(UUID actor,UUID id){if(!repository.announcementExists(id))throw error(HttpStatus.NOT_FOUND,"ANNOUNCEMENT_NOT_FOUND","The announcement was not found.");repository.archiveAnnouncement(id,clock.instant());audit.record(actor,"ANNOUNCEMENT_ARCHIVED","ANNOUNCEMENT",id,null);}
    @Transactional public void archiveForOffering(UUID actor,UUID offeringId,UUID id){if(!identities.isActiveVerifiedProfessor(actor)||!teaching.isActiveOffering(offeringId)||!teaching.isAssignedProfessor(offeringId,actor))throw error(HttpStatus.NOT_FOUND,"ANNOUNCEMENT_NOT_FOUND","The announcement was not found.");if(!repository.announcementBelongsToOffering(id,offeringId))throw error(HttpStatus.NOT_FOUND,"ANNOUNCEMENT_NOT_FOUND","The announcement was not found.");repository.archiveAnnouncement(id,clock.instant());audit.record(actor,"COURSE_ANNOUNCEMENT_ARCHIVED","ANNOUNCEMENT",id,"offering="+offeringId);}

    @Transactional public int dispatchEmailBatch(int max){int sent=0;for(OutgoingEmail outgoing:repository.lockDueEmails(clock.instant(),Math.max(1,Math.min(max,50)))){try{email.send(outgoing.recipient(),outgoing.subject(),outgoing.body());repository.emailSent(outgoing.id(),clock.instant());sent++;}catch(RuntimeException exception){repository.emailFailed(outgoing.id(),outgoing.attempts(),clock.instant());log.warn("Email delivery failed for outbox event {} (attempt {}).",outgoing.id(),outgoing.attempts()+1);}}return sent;}
    private static void checkPage(int page,int size){if(page<0||size<1||size>100)throw error(HttpStatus.BAD_REQUEST,"INVALID_PAGE","Page must be non-negative and size must be between 1 and 100.");}
    private static CommunicationException error(HttpStatus status,String code,String detail){return new CommunicationException(status,code,detail);}
}
