package com.unisphere.system.api;

import java.time.Instant;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class SystemSettingsDtos {
    private SystemSettingsDtos() {}

    public record SettingsResponse(
            boolean studentRegistrationEnabled,
            boolean maintenanceMode,
            String maintenanceMessage,
            Instant updatedAt) {}

    public record UpdateSettingsRequest(
            @NotNull Boolean studentRegistrationEnabled,
            @NotNull Boolean maintenanceMode,
            @NotBlank @Size(max = 500) String maintenanceMessage) {}
}
