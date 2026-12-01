package com.unisphere.communication.api;

import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import com.unisphere.communication.api.CommunicationDtos.*;
import com.unisphere.communication.application.CommunicationService;
import com.unisphere.communication.domain.CommunicationModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name="Complaints communication",description="Private notifications and role-targeted campus announcements")
public class CommunicationController {
    private final CommunicationService service;
    public CommunicationController(CommunicationService service){this.service=service;}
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

    private static <T,R> PageResponse<R> page(Page<T> value,java.util.function.Function<T,R> mapper){return new PageResponse<>(value.content().stream().map(mapper).toList(),value.page(),value.size(),value.totalElements(),value.totalPages());}
}
