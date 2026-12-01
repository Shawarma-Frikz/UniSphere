package com.unisphere.catalogue.api;

import java.util.List;
import java.util.UUID;

/** Public catalogue queries required by scheduling and assignment authorization. */
public interface CatalogueTeachingDirectory {
    boolean isAssignedProfessor(UUID offeringId, UUID professorId);
    boolean isActiveOffering(UUID offeringId);
    List<UUID> assignedOfferings(UUID professorId);
}
