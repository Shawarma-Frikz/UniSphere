package com.unisphere;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/test")
class SecurityTestController {
    @GetMapping("/protected")
    String protectedEndpoint() { return "authenticated"; }

    @GetMapping("/admin")
    String adminEndpoint() { return "admin"; }

    @PostMapping("/validated")
    String validated(@Valid @RequestBody ValidationRequest request) { return request.name(); }

    @GetMapping("/failure")
    String failure() { throw new IllegalStateException("database password must never leak"); }

    record ValidationRequest(@NotBlank String name) {}
}
