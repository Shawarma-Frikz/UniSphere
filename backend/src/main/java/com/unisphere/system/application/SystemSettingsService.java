package com.unisphere.system.application;

import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.unisphere.common.api.AuditTrail;
import com.unisphere.system.api.SystemSettingsDtos.SettingsResponse;
import com.unisphere.system.api.SystemSettingsDtos.UpdateSettingsRequest;
import com.unisphere.system.infrastructure.SystemSettingsRepository;
import com.unisphere.system.infrastructure.SystemSettingsRepository.RuntimeSettings;

@Service
public class SystemSettingsService {
    private final SystemSettingsRepository repository;
    private final AuditTrail auditTrail;
    private final Clock clock;

    public SystemSettingsService(SystemSettingsRepository repository, AuditTrail auditTrail, Clock clock) {
        this.repository = repository;
        this.auditTrail = auditTrail;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public SettingsResponse getSettings() {
        return response(repository.get());
    }

    @Transactional(readOnly = true)
    public RuntimeSettings getRuntimeSettings() {
        return repository.get();
    }

    @Transactional
    public SettingsResponse updateSettings(UUID actorId, UpdateSettingsRequest request) {
        String message = request.maintenanceMessage().trim();
        repository.update(request.studentRegistrationEnabled(), request.maintenanceMode(),
                message, actorId, clock.instant());
        auditTrail.record(actorId, "SYSTEM_CONFIGURATION_UPDATED", "SYSTEM_CONFIGURATION", null,
                "studentRegistrationEnabled=" + request.studentRegistrationEnabled()
                        + ";maintenanceMode=" + request.maintenanceMode());
        return response(repository.get());
    }

    private static SettingsResponse response(RuntimeSettings settings) {
        return new SettingsResponse(settings.studentRegistrationEnabled(), settings.maintenanceMode(),
                settings.maintenanceMessage(), settings.updatedAt());
    }
}
