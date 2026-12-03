package com.unisphere.system.api;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import com.unisphere.system.api.SystemSettingsDtos.SettingsResponse;
import com.unisphere.system.application.SystemSettingsService;

@RestController
public class SystemSettingsController {
    private final SystemSettingsService service;

    public SystemSettingsController(SystemSettingsService service) {
        this.service = service;
    }

    @GetMapping("/api/v1/system/settings")
    public SettingsResponse publicSettings() {
        return service.getSettings();
    }
}
