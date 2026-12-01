package com.unisphere.complaints.api;

import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import com.unisphere.complaints.api.ComplaintDtos.*;
import com.unisphere.complaints.application.ComplaintService;
import com.unisphere.complaints.domain.ComplaintModels.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name="Complaints",description="Private ticket intake, staff processing, comments and status history")
public class ComplaintController {
    private final ComplaintService service;
    public ComplaintController(ComplaintService service){this.service=service;}
    private static UUID user(Authentication auth){return UUID.fromString(auth.getName());}
    private static boolean staff(Authentication auth){return auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("COMPLAINT_PROCESS"));}

    @PostMapping("/api/v1/complaints") @PreAuthorize("hasRole('STUDENT')") @Operation(summary="Submit a complaint as the authenticated student")
    public ResponseEntity<ComplaintResponse> create(Authentication auth,@Valid @RequestBody CreateRequest request){Complaint c=service.create(user(auth),request);return ResponseEntity.created(URI.create("/api/v1/complaints/"+c.id())).body(ComplaintResponse.from(c));}
    @GetMapping("/api/v1/complaints/me") @PreAuthorize("hasRole('STUDENT')") public PageResponse<ComplaintResponse> mine(Authentication auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.mine(user(auth),page,size),ComplaintResponse::from);}
    @GetMapping("/api/v1/complaints/{id}") @PreAuthorize("hasAnyRole('STUDENT','ADMIN','SUPER_ADMIN')") public DetailResponse detail(Authentication auth,@PathVariable UUID id){return DetailResponse.from(service.detail(user(auth),id,staff(auth)));}
    @PostMapping("/api/v1/complaints/{id}/comments") @PreAuthorize("hasAnyRole('STUDENT','ADMIN','SUPER_ADMIN')") public ResponseEntity<Void> comment(Authentication auth,@PathVariable UUID id,@Valid @RequestBody CommentRequest request){service.comment(user(auth),id,request.body(),request.internalNote(),staff(auth));return ResponseEntity.noContent().build();}

    @GetMapping("/api/v1/admin/complaints") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('COMPLAINT_PROCESS')") public PageResponse<ComplaintResponse> queue(@RequestParam(required=false) String status,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return page(service.queue(status,page,size),ComplaintResponse::from);}
    @PutMapping("/api/v1/admin/complaints/{id}/assignment") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('COMPLAINT_PROCESS')") public ComplaintResponse assign(Authentication auth,@PathVariable UUID id,@RequestBody AssignmentRequest request){return ComplaintResponse.from(service.assign(user(auth),id,request.assigneeUserId()));}
    @PatchMapping("/api/v1/admin/complaints/{id}/status") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('COMPLAINT_PROCESS')") public ComplaintResponse status(Authentication auth,@PathVariable UUID id,@Valid @RequestBody StatusRequest request){return ComplaintResponse.from(service.changeStatus(user(auth),id,request.status()));}
    @PostMapping("/api/v1/admin/complaints/{id}/comments") @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN') and hasAuthority('COMPLAINT_PROCESS')") public ResponseEntity<Void> staffComment(Authentication auth,@PathVariable UUID id,@Valid @RequestBody CommentRequest request){service.comment(user(auth),id,request.body(),request.internalNote(),true);return ResponseEntity.noContent().build();}

    private static <T,R> PageResponse<R> page(Page<T> value,java.util.function.Function<T,R> mapper){return new PageResponse<>(value.content().stream().map(mapper).toList(),value.page(),value.size(),value.totalElements(),value.totalPages());}
}
