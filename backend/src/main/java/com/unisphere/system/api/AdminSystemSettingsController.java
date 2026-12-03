package com.unisphere.system.api;

import java.util.UUID;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.unisphere.system.api.SystemSettingsDtos.SettingsResponse;
import com.unisphere.system.api.SystemSettingsDtos.UpdateSettingsRequest;
import com.unisphere.system.application.SystemSettingsService;

@RestController
@RequestMapping("/api/v1/admin/system-settings")
public class AdminSystemSettingsController {
    private final SystemSettingsService service;

    public AdminSystemSettingsController(SystemSettingsService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasRole('SUPER_ADMIN') and hasAuthority('SYSTEM_CONFIGURATION_MANAGE')")
    public SettingsResponse settings() {
        return service.getSettings();
    }

    @PutMapping
    @PreAuthorize("hasRole('SUPER_ADMIN') and hasAuthority('SYSTEM_CONFIGURATION_MANAGE')")
    public SettingsResponse update(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateSettingsRequest request) {
        return service.updateSettings(UUID.fromString(jwt.getSubject()), request);
    }
}
