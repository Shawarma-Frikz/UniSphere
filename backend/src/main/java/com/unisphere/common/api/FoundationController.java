package com.unisphere.common.api;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class FoundationController {
    @GetMapping
    public Map<String, String> root() {
        return Map.of("application", "UniSphere", "status", "ready");
    }
}
