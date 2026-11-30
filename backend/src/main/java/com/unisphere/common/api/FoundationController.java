package com.unisphere.common.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Foundation", description = "Versioned API foundation endpoints")
public class FoundationController {
    @GetMapping
    @Operation(summary = "Get API foundation status")
    public FoundationStatusResponse root() {
        return new FoundationStatusResponse("UniSphere", "ready");
    }

    public record FoundationStatusResponse(String application, String status) {}
}
