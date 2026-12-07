package com.unisphere.communication.api;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import jakarta.validation.Valid;
import com.unisphere.communication.api.CommunicationDtos.*;
import com.unisphere.communication.application.CommunicationService;
import com.unisphere.communication.application.CourseMaterialService;
import com.unisphere.communication.domain.CommunicationModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name="Complaints communication",description="Private notifications and role-targeted campus announcements")
public class CommunicationController {
    private final CommunicationService service;
    private final CourseMaterialService materials;
    public CommunicationController(CommunicationService service,CourseMaterialService materials){this.service=service;this.materials=materials;}
    private static UUID id(Authentication auth){return UUID.fromString(auth.getName());}

    @GetMapping("/api/v1/notifications/me") @PreAuthorize("isAuthenticated()")
    public PageResponse<NotificationResponse> notifications(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.myNotifications(id(auth),page,size),NotificationResponse::from);}
    @GetMapping("/api/v1/notifications/me/unread-count") @PreAuthorize("isAuthenticated()") public java.util.Map<String,Integer> unread(Authentication auth){return java.util.Map.of("count",service.unreadCount(id(auth)));}
    @PatchMapping("/api/v1/notifications/{notificationId}/read") @PreAuthorize("isAuthenticated()") public ResponseEntity<Void> read(Authentication auth,@PathVariable UUID notificationId){service.markRead(id(auth),notificationId);return ResponseEntity.noContent().build();}
    @GetMapping("/api/v1/notifications/preferences") @PreAuthorize("isAuthenticated()") public PreferenceResponse preference(Authentication auth){return PreferenceResponse.from(service.preference(id(auth)));}
    @PutMapping("/api/v1/notifications/preferences") @PreAuthorize("isAuthenticated()") public PreferenceResponse preference(Authentication auth,@RequestBody PreferenceRequest request){return PreferenceResponse.from(service.updatePreference(id(auth),request.inAppEnabled(),request.emailEnabled()));}

    @GetMapping("/api/v1/announcements") @PreAuthorize("isAuthenticated()") @Operation(summary="List published announcements addressed to the current user's roles")
    public PageResponse<AnnouncementResponse> announcements(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.announcements(id(auth),page,size),AnnouncementResponse::from);}
    @PostMapping("/api/v1/admin/announcements") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('ANNOUNCEMENT_MANAGE')")
    public ResponseEntity<AnnouncementResponse> publish(Authentication auth,@Valid @RequestBody AnnouncementRequest request){Announcement value=service.publish(id(auth),request);return ResponseEntity.created(URI.create("/api/v1/announcements/"+value.id())).body(AnnouncementResponse.from(value));}
    @DeleteMapping("/api/v1/admin/announcements/{id}") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('ANNOUNCEMENT_MANAGE')") public ResponseEntity<Void> archive(Authentication auth,@PathVariable UUID id){service.archive(id(auth),id);return ResponseEntity.noContent().build();}
    @PostMapping("/api/v1/professor/offerings/{offeringId}/announcements") @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<AnnouncementResponse> publishForOffering(Authentication auth,@PathVariable UUID offeringId,@Valid @RequestBody CourseAnnouncementRequest request){Announcement value=service.publishForOffering(id(auth),offeringId,request);return ResponseEntity.created(URI.create("/api/v1/announcements/"+value.id())).body(AnnouncementResponse.from(value));}
    @DeleteMapping("/api/v1/professor/offerings/{offeringId}/announcements/{announcementId}") @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> archiveForOffering(Authentication auth,@PathVariable UUID offeringId,@PathVariable UUID announcementId){service.archiveForOffering(id(auth),offeringId,announcementId);return ResponseEntity.noContent().build();}

    @GetMapping("/api/v1/offerings/{offeringId}/materials") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')")
    public java.util.List<CourseMaterialResponse> materials(Authentication auth,@PathVariable UUID offeringId){return materials.list(id(auth),offeringId).stream().map(CourseMaterialResponse::from).toList();}
    @PostMapping(path="/api/v1/professor/offerings/{offeringId}/materials",consumes=MediaType.MULTIPART_FORM_DATA_VALUE) @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<CourseMaterialResponse> uploadMaterial(Authentication auth,@PathVariable UUID offeringId,@RequestParam String title,@RequestParam(defaultValue="") String description,@RequestPart("file") MultipartFile file){var material=materials.upload(id(auth),offeringId,title,description,file);return ResponseEntity.created(URI.create("/api/v1/course-materials/"+material.id()+"/download")).body(CourseMaterialResponse.from(material));}
    @DeleteMapping("/api/v1/professor/offerings/{offeringId}/materials/{materialId}") @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> archiveMaterial(Authentication auth,@PathVariable UUID offeringId,@PathVariable UUID materialId){materials.archive(id(auth),offeringId,materialId);return ResponseEntity.noContent().build();}
    @GetMapping("/api/v1/course-materials/{materialId}/download") @PreAuthorize("hasAnyRole('STUDENT','PROFESSOR')")
    public ResponseEntity<Resource> downloadMaterial(Authentication auth,@PathVariable UUID materialId){var download=materials.download(id(auth),materialId);return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).contentLength(download.material().sizeBytes()).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(download.material().originalFilename(),StandardCharsets.UTF_8).build().toString()).body(new FileSystemResource(download.path()));}

    private static <T,R> PageResponse<R> page(Page<T> value,java.util.function.Function<T,R> mapper){return new PageResponse<>(value.content().stream().map(mapper).toList(),value.page(),value.size(),value.totalElements(),value.totalPages());}
}
