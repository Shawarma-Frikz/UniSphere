# Repository layout

UniSphere keeps the web client, Spring Boot application, and local infrastructure in separate top-level directories. This keeps their build tools and runtime concerns independent while preserving a single deployable backend.

## Current structure

- `backend/src/main/java/com/unisphere` contains the Spring Boot entry point and the current `common/api` foundation endpoint.
- `backend/src/main/resources` contains application configuration and versioned Flyway migrations.
- `backend/src/test/java/com/unisphere` mirrors the backend package root for tests.
- `frontend/src` contains the React app, route, and styles. Frontend source does not live in the Java tree.
- `infrastructure` contains Docker Compose and the safe environment template.
- `docs/architecture` contains architecture and repository guidance. Add `docs/database`, `docs/api`, or `docs/decisions` when those documents are introduced.

## Backend package convention

Add a business module when its implementation begins. For a complex module, keep `api`, `application`, `domain`, and `infrastructure` responsibilities inside that module. Small modules may use fewer packages, but controllers must still call application services, domain rules should remain independent of web and persistence frameworks where practical, and modules must not access another module's repositories or entities directly.

Do not add empty package trees or placeholder classes just to make the repository resemble the planned layout. The roadmap's full tree is the target organization; concrete folders should arrive with their real implementation.

## Local files and generated output

Keep credentials and machine-specific configuration in ignored local environment files. Commit only safe templates such as `infrastructure/.env.example`. Maven and frontend build outputs, dependency caches, editor state, and local database volumes are excluded by the root `.gitignore`.
