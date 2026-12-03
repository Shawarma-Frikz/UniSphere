# UniSphere

> A role-aware university operations platform built as a modular monolith.

UniSphere brings students, professors and university administrators into one secure digital environment for academic management, course enrollment, scheduling, campus resources, complaints and communication.

**Project status:** In active development  
**Backend:** Java 24 · Spring Boot 4.1.x · Maven
**Frontend:** React · TypeScript · Vite  
**Data & infrastructure:** PostgreSQL · Redis · Docker Compose  
**API style:** REST / JSON · `/api/v1`  
**Primary language:** English

---

## 1. Read this first (including coding agents)

Before making changes, read these project documents in order:

1. `README.md` — product context, conventions, commands and engineering rules.
2. `roadmap.html` — full scope, architecture, data domains, acceptance criteria and phased implementation plan.
3. `graphic-charter.html` — visual identity and UI implementation rules.

**The roadmap is the implementation source of truth. The graphic charter is the visual source of truth.** Do not invent a different architecture or design language without documenting and agreeing on the change.

Work in small, complete vertical slices. Inspect the repository before editing. Do not claim a feature is complete unless it runs and has been verified.

## 2. Product overview

UniSphere supports four primary roles:

| Role | Main responsibilities |
|---|---|
| `STUDENT` | Profile, course discovery, enrollment, timetable, grades, attendance, reservations, complaints and notifications |
| `PROFESSOR` | Assigned courses, student rosters, attendance, grade entry and course announcements |
| `ADMIN` | Academic catalogue, enrollment windows, schedules, rooms, reservations and complaint processing |
| `SUPER_ADMIN` | User administration, role/permission management, system configuration and audit visibility |

Role checks are not sufficient by themselves. Ownership and assignment rules must also be enforced. For example, a professor may access only courses assigned to them, and a student may access only their own private academic records. Identity authorization reloads the current active account's roles and permissions for every bearer request, so disabling an account or changing a role takes effect immediately even for a previously issued access token.

### Product boundaries

The initial release is a single-university deployment. Prioritize reliable academic and administrative workflows. Do not add microservices, service mesh, payment processing, mobile applications, biometric attendance or speculative AI features until the core roadmap is complete.

## 3. Technology choices

### Backend

- Java 24
- Spring Boot 4.1.x (use a compatible current patch release)
- Maven
- Spring Web / Spring MVC
- Spring Security
- Spring Data JPA and Hibernate
- Jakarta Bean Validation
- PostgreSQL 17
- Flyway migrations
- Redis 7 and Spring Cache
- Spring Mail (SMTP adapter)
- JWT access tokens and opaque rotating refresh tokens
- OpenAPI / Swagger
- Spring Boot Actuator
- JUnit 5, Mockito and Spring Boot Test
- Testcontainers where practical

### Frontend

- React + TypeScript + Vite
- Tailwind CSS
- React Router
- TanStack Query
- Axios
- React Hook Form + Zod
- Recharts
- Lucide React
- shadcn/ui components where useful

### Local infrastructure

- Docker Compose
- PostgreSQL
- Redis
- Optional local SMTP testing server (for example, Mailpit)

The frontend must not use Java. Java is used only for the backend.

## 4. Architecture principles

UniSphere is a **modular monolith**, not a microservice system.

The backend is one deployable Spring Boot application with clear business modules:

- `identity`
- `organization`
- `academic`
- `enrollment`
- `scheduling`
- `resources`
- `complaints`
- `communication`
- `audit`
- `security`
- `common`

Use domain-oriented package boundaries. A complex module may follow:

```text
module/
├── api/             # REST controllers and request/response DTOs
├── application/     # application services and use cases
├── domain/          # entities, enums and business rules
└── infrastructure/  # persistence and external adapters
```

Keep dependencies flowing inward:

- Controllers call application services.
- Services coordinate domain operations and repositories.
- Controllers never call repositories directly.
- DTOs are API contracts; do not serialize JPA entities directly.
- Modules must not reach into another module's internal repositories.
- Avoid circular dependencies and giant “god” services.
- Put shared code in `common` only when it is genuinely shared.

### Repository layout

The tree below describes the intended layout as the roadmap is implemented. Domain and frontend feature folders are added with their real code; do not create empty package trees or placeholder classes. See [the repository layout guide](docs/architecture/repository-layout.md) for what exists today and the package-boundary rules.

```text
UniSphere/
├── backend/
│   ├── pom.xml
│   └── src/
│       ├── main/
│       │   ├── java/com/unisphere/
│       │   └── resources/
│       │       ├── application.yml
│       │       └── db/migration/
│       └── test/java/com/unisphere/
├── frontend/
│   ├── package.json
│   └── src/
│       ├── app/
│       ├── components/
│       ├── features/
│       ├── layouts/
│       ├── lib/
│       ├── routes/
│       ├── styles/
│       └── types/
├── infrastructure/
│   ├── docker-compose.yml
│   └── .env.example
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── decisions/
├── roadmap.html
├── graphic-charter.html
└── README.md
```

Preserve this layout unless there is a clear engineering reason to adjust it. If it changes, update the documentation.

## 5. Core domain capabilities

Implement the following in roadmap order:

1. Identity: registration, email verification, login, logout, JWT, refresh rotation, password recovery, account status.
2. User administration: profiles, roles, permissions and account lifecycle.
3. Organization: faculties and departments.
4. Academics: academic years, semesters, courses, course offerings and professor assignments.
5. Enrollment: registration windows, prerequisites, capacity, credit limits and duplicate prevention.
6. Scheduling: classrooms, class sessions, timetable and conflict detection.
7. Attendance: professor recording and student self-view.
8. Resources: rooms, laboratories, equipment and reservations with approval workflow.
9. Complaints: ticket creation, assignment, comments, status history and resolution.
10. Communication: announcements, in-app notifications and SMTP email.
11. Audit and analytics: traceable sensitive actions, operational statistics and reports.
12. Infrastructure: caching, rate limiting, health, metrics and structured logging.

See `roadmap.html` for the full requirements and acceptance criteria.

## 6. Security requirements

Security is a backend responsibility. Frontend route guards are for user experience only and must never be treated as authorization.

### Authentication

- Hash passwords using BCrypt or Argon2. Never store plaintext passwords.
- Use short-lived signed JWT access tokens.
- Use high-entropy opaque refresh tokens; store only their hashes.
- Rotate refresh tokens on use and detect reuse.
- Revoke refresh sessions on logout.
- Keep secrets out of source control.
- Prefer HttpOnly, Secure, SameSite cookies for refresh tokens; apply CSRF protection to cookie-authenticated state-changing endpoints.
- Avoid storing long-lived refresh tokens in browser localStorage.

### OTP and email

- Generate OTPs using a cryptographically secure random generator.
- Store a hash of the OTP, never its plaintext.
- Enforce expiry, single-use, attempt limits and resend cooldown.
- Invalidate previous active OTPs when a new one is issued.
- Rate-limit OTP send and verify endpoints.
- Never log OTP values.
- Use SMTP through configuration/environment variables. Do not commit provider credentials.

### Authorization

- Use role-based access control and granular permissions where appropriate.
- Use method-level authorization for sensitive operations.
- Enforce ownership and assignment checks in the backend service layer.
- Return 401 for missing/invalid authentication and 403 for authenticated users lacking permission.
- Never trust user IDs, roles or ownership values sent by the browser.

### Other protections

- Validate all incoming data.
- Use restrictive CORS origins.
- Limit request and upload sizes.
- Do not leak stack traces, SQL or internal details to clients.
- Rate-limit login, OTP, password reset and expensive endpoints.
- Do not log passwords, tokens, authorization headers, OTPs or sensitive personal information.

## 7. API conventions

- Prefix application endpoints with `/api/v1`.
- Use resource-oriented nouns and correct HTTP methods.
- Use DTOs for input and output.
- Paginate collection endpoints. Default page size should be 20 and maximum size should be bounded (for example, 100).
- Validate sort fields against an allowlist.
- Document endpoints and security schemes with OpenAPI.
- Use consistent response conventions across the API.

Recommended endpoints include:

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Register |
| POST | `/api/v1/auth/verify-email` | Verify email OTP |
| POST | `/api/v1/auth/staff-invitation/complete` | Accept a staff invitation and set a password |
| POST | `/api/v1/admin/users/invitations` | Super Admin creates and emails an ADMIN/PROFESSOR invitation (`USER_CREATE`) |
| POST | `/api/v1/auth/login` | Login |
| POST | `/api/v1/auth/refresh` | Refresh session |
| POST | `/api/v1/auth/logout` | Revoke session |
| GET / PUT | `/api/v1/admin/system-settings` | Super Admin reads and updates runtime settings (`SYSTEM_CONFIGURATION_MANAGE`) |
| GET | `/api/v1/system/settings` | Public registration and maintenance status |
| GET | `/api/v1/users/me` | Current profile |
| GET | `/api/v1/catalogue/courses` | Search course catalogue |
| GET | `/api/v1/enrollments/eligible-offerings` | Current student's eligible offerings |
| POST | `/api/v1/enrollments` | Enroll current student |
| GET | `/api/v1/enrollments/me` | Current student's enrollment history |
| GET | `/api/v1/timetable/me` | Current timetable |
| GET | `/api/v1/resources` | Search active rooms, labs and equipment |
| POST | `/api/v1/sessions` | Schedule an assigned course session in an available room/lab |
| GET | `/api/v1/sessions/{id}/roster` | Assigned professor or authorized administrator reads a session roster |
| POST | `/api/v1/sessions/{id}/attendance` | Assigned professor records enrolled students' attendance |
| GET | `/api/v1/attendance/me` | Student reads their own attendance history |
| POST | `/api/v1/reservations` | Request reservation |
| GET | `/api/v1/reservations/me` | List own reservation requests |
| POST | `/api/v1/reservations/{id}/cancel` | Cancel own pending/approved reservation |
| GET | `/api/v1/admin/reservations` | Review pending requests (permission required) |
| PUT | `/api/v1/admin/reservations/{id}/decision` | Approve or reject a pending request |
| POST | `/api/v1/complaints` | Submit complaint |
| GET | `/api/v1/notifications` | Current notifications |

### Organization and academic catalogue

The catalogue API is available under `/api/v1/catalogue`. Collection reads and individual record reads are public; collection parameters use zero-based `page` (default `0`), `size` (default `20`, maximum `100`), `q` for text search, and the relevant relationship IDs for filtering.

| Resource | Collection path | Admin create/update/archive |
|---|---|---|
| Faculties | `GET /api/v1/catalogue/faculties` | `POST`, `PUT /{id}`, `DELETE /{id}` |
| Departments | `GET /api/v1/catalogue/departments` (`facultyId`) | `POST`, `PUT /{id}`, `DELETE /{id}` |
| Academic years | `GET /api/v1/catalogue/academic-years` | `POST`, `PUT /{id}`, `DELETE /{id}` |
| Semesters | `GET /api/v1/catalogue/semesters` (`academicYearId`) | `POST`, `PUT /{id}`, `DELETE /{id}` |
| Courses | `GET /api/v1/catalogue/courses` (`departmentId`, `q`) | `POST`, `PUT /{id}`, `DELETE /{id}` |
| Course offerings | `GET /api/v1/catalogue/offerings` (`courseId`, `semesterId`, `q`) | `POST`, `PUT /{id}`, `DELETE /{id}` |

Creation returns `201` with a `Location` header; updates and archives return `204`. The V3 Flyway migration grants `CATALOGUE_WRITE` and `CATALOGUE_ARCHIVE` to `ADMIN` and `SUPER_ADMIN`; the backend checks both the role and matching permission for writes. Archive is a soft delete, and active children must be archived first. Courses support prerequisite links and offerings support professor assignments to active, verified accounts with the `PROFESSOR` role. Semester dates must fit inside the selected academic year. Duplicate codes/sections, invalid relationships, cyclic prerequisites and invalid page bounds are rejected with safe Problem Details responses.

Do not implement routes that are not connected to working business logic.

### Enrollment workflow

Students use `/api/v1/enrollments` with a valid `STUDENT` access token. Eligibility is based on an open, non-cancelled registration window for the semester, unarchived offerings, remaining credits, completed prerequisites and no existing enrollment in that course/semester. Eligibility results are advisory; the enrollment request rechecks every rule inside a transaction. The student's ID is always taken from the authenticated principal.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/enrollments/eligible-offerings?q=&page=0&size=20` | List offerings the current student can enroll in |
| POST | `/api/v1/enrollments` | Enroll in `{ "offeringId": "…" }`; returns `201` and a receipt |
| GET | `/api/v1/enrollments/me` | List only the current student's enrollments |
| GET | `/api/v1/enrollments/{id}` | Read an enrollment only when it belongs to the current student |
| GET | `/api/v1/enrollments/notifications/me` | Read persisted enrollment confirmations for the current student |
| GET / POST | `/api/v1/admin/enrollment-windows` | List/create windows; requires `ENROLLMENT_WINDOW_MANAGE` |
| PUT / DELETE | `/api/v1/admin/enrollment-windows/{id}` | Edit/cancel a window; cancellation is retained as a record |

Enrollment records and confirmations are committed together. PostgreSQL atomically increments `seats_taken` only while it is below capacity; the database check and unique student/course/semester constraint protect against overselling and duplicate sections. Prerequisites count only courses recorded with `COMPLETED` status; this phase validates that history but does not add a grading/completion workflow. Confirmation is an in-app enrollment receipt.

### Timetable, attendance and resources

Rooms, labs and equipment are managed by administrators. Administrators can schedule sessions; an assigned professor can schedule only their own course sessions. Scheduling rejects overlapping use of a room, professor, or enrolled student, and also checks active reservations. Resource-row and identity-row locks serialize competing requests. Students and professors can read only timetables derived from their own enrollment/teaching assignments. An assigned professor records attendance for currently enrolled students; students can read only their own attendance. Reservation requests start in `PENDING`; an administrator with `RESERVATION_REVIEW` can approve or reject, and the requester can cancel their own pending or approved request. Conflicts are checked again when approving, so pending requests do not reserve a slot permanently.

The schedule/resource/reservation schema is added by Flyway V5 and can be applied from an empty database. The feature is API-first; role-based screens are planned for the later frontend phase. Automated workflow and concurrency tests pass on H2. The local PostgreSQL 17 database migrated from V4 to V5 successfully, and the backend started against it with Hibernate schema validation enabled. Reservation-lock concurrency is covered by the H2 integration test; a separate PostgreSQL concurrency test is not yet configured.

### Complaints, communication and audit

Students can submit categorized complaints, see their own tickets and public conversation, and track status history. Staff with `COMPLAINT_PROCESS` can filter the queue, assign tickets to active verified admins, change status through allowed transitions, and add public replies or internal notes. Students cannot read staff-only notes or another student's complaint. Closed tickets reject additional comments.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/complaints` | Student creates a complaint |
| GET | `/api/v1/complaints/me?page=0&size=20` | List the current student's tickets |
| GET | `/api/v1/complaints/{id}` | Read an owned ticket, public comments and status history |
| POST | `/api/v1/complaints/{id}/comments` | Add a public reply to an owned ticket |
| GET | `/api/v1/admin/complaints?status=&page=0&size=20` | Staff complaint queue (`COMPLAINT_PROCESS`) |
| PUT / PATCH / POST | `/api/v1/admin/complaints/{id}/assignment`, `/status`, `/comments` | Assign, transition or comment on a ticket |
| GET | `/api/v1/notifications/me` | List only the current user's notifications |
| GET | `/api/v1/notifications/me/unread-count` | Current user's unread count |
| PATCH | `/api/v1/notifications/{id}/read` | Mark an owned notification as read |
| GET / PUT | `/api/v1/notifications/preferences` | Read/update in-app and email preferences |
| GET | `/api/v1/announcements?page=0&size=20` | List published announcements matching the user's roles |
| POST / DELETE | `/api/v1/admin/announcements`, `/api/v1/admin/announcements/{id}` | Publish/archive role-targeted notices (`ANNOUNCEMENT_MANAGE`) |
| GET | `/api/v1/admin/audit-events?entityType=&entityId=&limit=50` | Search safe audit events (`AUDIT_EVENT_READ`, super-admin only) |

Complaint, announcement and notification data is persisted by Flyway V6. Email is queued in a database outbox and sent asynchronously through the configured SMTP server (Mailpit in local Compose); delivery retries are bounded. Set `COMMUNICATION_EMAIL_DISPATCH_ENABLED=false` to pause delivery while retaining the outbox. Audit metadata contains action context only and excludes complaint text, comment bodies, passwords, OTPs and tokens. The slice is API-first; user-facing complaint and notification screens are part of the later frontend phase. Attachments are not supported because the project does not yet have file storage.

## 8. Error contract

Use RFC 9457 Problem Details (Spring `ProblemDetail`) as the base error format, with stable application-specific error codes and safe extension fields.

Example:

```json
{
  "type": "about:blank",
  "title": "Resource not found",
  "status": 404,
  "detail": "The requested course was not found.",
  "code": "COURSE_NOT_FOUND",
  "instance": "/api/v1/courses/42",
  "timestamp": "2026-11-30T10:15:30Z",
  "requestId": "correlation-id",
  "fieldErrors": []
}
```

Handle relevant cases deliberately:

- `400` malformed input and validation errors
- `401` unauthenticated/invalid token
- `403` insufficient permissions
- `404` missing route or resource
- `405` unsupported method
- `409` duplicate/conflicting state
- `413` request too large
- `415` unsupported media type
- `422` domain/business rule violation
- `429` rate limit exceeded
- `500` unexpected server failure
- `503` required service unavailable

Use `@RestControllerAdvice` for application exceptions and validation. Security filter-chain errors require an `AuthenticationEntryPoint` and `AccessDeniedHandler`; they do not reach controller advice. Proxy-level statuses such as 502/504 belong to infrastructure when a proxy exists, not arbitrary controller handlers.

Every error must be safe, consistent and testable. Include a request ID. Do not return stack traces.

## 9. Database and migrations

- PostgreSQL is the source of truth; Redis is not persistent business storage.
- Use Flyway versioned migrations.
- Set Hibernate schema mode to `validate` in normal development.
- Do not use `ddl-auto=update`.
- Add foreign keys, unique constraints and indexes deliberately.
- Model many-to-many relationships explicitly when the relationship has attributes or lifecycle.
- Use transactions for enrollment, reservation and other multi-step operations.
- Consider concurrency: database constraints/locking must protect capacity and overlapping reservations.
- Use UTC timestamps.
- Define deletion/archival behavior for academic records.

## 10. Redis caching and rate limiting

Cache only data where caching is justified:

- Public course catalogue
- Faculty/department reference data
- Public announcements
- Selected aggregate dashboard statistics

For each cache define:

- Cache name and key
- TTL
- Owner module
- Invalidation trigger
- Behavior when Redis is unavailable

Invalidate cache after successful writes, ideally after transaction commit. Never place OTPs, JWTs, private grades or sensitive user-specific data in shared caches.

Protect login, OTP, password reset and expensive search endpoints with a Redis-backed rate limiter. Return `429` and `Retry-After`.

Do not claim performance gains without measuring them.

The backend caches public catalogue pages in Redis only. Cache names and TTLs are: `catalogue-faculties` (10 minutes), `catalogue-departments` (10 minutes), `catalogue-years` (10 minutes), `catalogue-semesters` (5 minutes), `catalogue-courses` (5 minutes) and `catalogue-offerings` (2 minutes). Keys include normalized filters and pagination and are hashed before storage. Catalogue writes advance one cache generation after PostgreSQL commits, invalidating all six groups. Private account, grade, OTP and token data are never cached.

If Redis is unavailable, catalogue reads go directly to PostgreSQL and cache failures are counted; writes still succeed against PostgreSQL. An invalidation failure can leave an old cache generation usable until its maximum TTL expires. Rate-limited requests fail closed with `503` while Redis is down. The Redis limiter uses an atomic Lua sliding-window script and Redis server time. Account and source-IP buckets are checked and charged together; stricter per-account limits protect individual accounts, while deliberately higher per-IP limits reduce lockouts for people sharing campus or home networks. Registration, verification resend and password-reset requests allow 3 per account and 30–60 per source IP per 15 minutes; verification and reset confirmation allow 10 per account and 300 per IP; login allows 8 per account and 600 per IP. Text searches across the public catalogue are limited to 120 requests per source IP per minute. A deployment behind a reverse proxy must configure a trusted client-IP strategy before relying on source-IP limits; forwarded headers are not trusted automatically. Limits return a safe Problem Details response, `429`, and `Retry-After`.

The default backend suite keeps Redis optional. To verify the limiter against the real Redis service, start the Compose Redis service and run from `backend/`: `mvn -s .maven-settings.xml -Predis-integration -Dtest=RedisIdentityRateLimiterRedisIntegrationTest test`. The integration checks the sliding-window boundary and concurrent requests against Redis.

HTTP request latency and status counts are recorded as `http.server.requests`; cache hits, misses, invalidations, cache failures, rate-limit decisions and dependency errors have `unisphere.*` metrics. `/actuator/metrics` is restricted to `SUPER_ADMIN`; health remains public with details hidden. Console logs use ECS JSON and include the validated/generated `requestId`, HTTP method, status and duration. Request bodies, query strings, authorization headers, passwords, OTPs and tokens are not included in request logs.

## 11. Frontend rules

- Follow `graphic-charter.html` as the visual source of truth.
- Use TypeScript; avoid `any` unless justified and isolated.
- Use a shared Axios client and typed API services.
- Use TanStack Query for server state.
- Use React Hook Form and Zod for form handling.
- Implement loading, empty, success and error states.
- Implement role-aware navigation and route guards, but rely on backend authorization.
- Use accessible labels, semantic HTML, keyboard support and visible focus states.
- Build responsive layouts for desktop, tablet and mobile.
- Do not hardcode fake dashboard statistics when real API data exists.
- Any placeholder/demo data must be clearly isolated and identified.

## 12. Local development setup

### Prerequisites

- Java 24
- Maven (or use the Maven wrapper generated with the backend)
- Node.js LTS and npm
- Docker Desktop / Docker Engine with Compose
- Git

### Start infrastructure

From the repository root:

Copy `infrastructure/.env.example` to `infrastructure/.env`, adjust local values if needed, then run:

```bash
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d
```

Check containers:

```bash
docker compose -f infrastructure/docker-compose.yml ps
```

### Backend

```powershell
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:JWT_SECRET = [Convert]::ToBase64String($bytes)
$env:APP_CORS_ALLOWED_ORIGINS = "http://localhost:5173"
cd backend
mvn spring-boot:run
```

The backend includes versioned Flyway migrations and exposes health at `/actuator/health` (including readiness/liveness probe paths). The `/api/v1` root is a public status endpoint; protected `/api/**` endpoints require a valid HS256 bearer JWT. Swagger UI is available at `/swagger-ui.html` and the OpenAPI document at `/v3/api-docs`.

Identity endpoints are implemented under `/api/v1/auth`: registration and email verification, resend verification, login, refresh rotation, logout, password-reset request/confirmation, and staff invitation acceptance. Accounts may use ordinary personal email addresses, including Gmail. New registrations receive only the `STUDENT` role; administrators grant additional roles. Refresh tokens are returned only as HttpOnly cookies, while login/refresh responses contain a short-lived access token. Cookie-authenticated state-changing requests require the CSRF token returned by `GET /api/v1/auth/csrf` in the `X-XSRF-TOKEN` header.

For local email testing, start the Compose services including Mailpit and open `http://localhost:8025` to read verification, password-reset, and staff-invitation codes. Mailpit captures messages locally and does not deliver them to the recipient's inbox. Configure a real SMTP provider through environment variables only when real email delivery is needed.

Current identity API routes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/auth/csrf` | Obtain the CSRF cookie and request token |
| POST | `/api/v1/auth/register` | Create a pending student account and send a verification code |
| POST | `/api/v1/auth/verify-email` | Activate the account using the email code |
| POST | `/api/v1/auth/verification/resend` | Resend verification code with cooldown/rate limits |
| POST | `/api/v1/auth/login` | Authenticate and set refresh cookie |
| POST | `/api/v1/auth/refresh` | Rotate refresh cookie and return a new access token |
| POST | `/api/v1/auth/logout` | Revoke the refresh-token family |
| POST | `/api/v1/auth/password-reset/request` | Request a reset code without account enumeration |
| POST | `/api/v1/auth/password-reset/confirm` | Change password and revoke active refresh sessions |
| POST | `/api/v1/auth/staff-invitation/complete` | Verify a one-time staff invitation code and set the invited user's password |
| GET / PUT | `/api/v1/users/me` | Read/update the authenticated user's own profile |
| GET / PUT | `/api/v1/admin/**` | Permission-protected user, role, status and security-event administration |
| POST | `/api/v1/admin/users/invitations` | Super Admin invites an `ADMIN` or `PROFESSOR`; the recipient sets their own password |
| POST | `/api/v1/admin/users/{userId}/invitation/resend` | Resend an invitation for a pending staff account |
| GET / PUT | `/api/v1/admin/system-settings` | Super Admin reads and updates student-registration and maintenance settings |
| GET | `/api/v1/system/settings` | Public runtime settings used to show registration and maintenance availability |

Staff invitation codes are one-time, expiring, attempt-limited, and stored only as hashes. New student registration can be disabled independently; maintenance mode blocks normal application requests while preserving Super Admin controls, authentication/recovery endpoints, health checks, and public system status.

The admin user list is paginated with `page` (default `0`) and `size` (default `20`, maximum `100`); its response contains `content`, `page`, `size`, `totalElements`, and `totalPages`.

The API should be available at:

```text
http://localhost:8080
```

Swagger UI should be exposed at the configured springdoc path, normally:

```text
http://localhost:8080/swagger-ui/index.html
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite normally serves the frontend at:

```text
http://localhost:5173
```

Configure the frontend API base URL through an environment variable (for example, `VITE_API_BASE_URL`) and keep it consistent with the backend CORS configuration.

### Environment variables

Compose reads `infrastructure/.env` for its container settings. The backend also imports `infrastructure/.env` when started with `mvn spring-boot:run` from either the repository root or `backend/`; variables set in the process environment still take priority. Keep the file private and untracked. Typical configuration names are:

```dotenv
DB_URL=jdbc:postgresql://localhost:5432/unisphere_db
DB_USERNAME=unisphere_user
DB_PASSWORD=change-me-locally
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=
JWT_ISSUER=unisphere
JWT_AUDIENCE=unisphere-api
JWT_ACCESS_TOKEN_MINUTES=10
JWT_REFRESH_TOKEN_DAYS=30
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=no-reply@unisphere.local
SMTP_AUTH=false
SMTP_STARTTLS=false
APP_COOKIE_SECURE=false
APP_BOOTSTRAP_SUPER_ADMIN_EMAIL=
APP_BOOTSTRAP_SUPER_ADMIN_PASSWORD=
APP_CORS_ALLOWED_ORIGINS=http://localhost:5173
```

`JWT_SECRET` is required and the backend rejects values shorter than 32 bytes. Keep the generated value private and out of Git. Validation, authorization, and unexpected server errors use RFC 9457 Problem Details with a safe error code, timestamp, and request ID. Responses include the `X-Request-ID` header; callers may supply a 1–64 character safe request ID, otherwise the server generates one. CORS accepts the explicit comma-separated origins in `APP_CORS_ALLOWED_ORIGINS`.

The checked-in Compose file provides PostgreSQL 17, Redis 7 and Mailpit with persistent database/cache volumes and container health checks. The frontend now includes public, authentication and role-specific screens for the documented student, professor, admin and super-admin workflows. This does not mean every roadmap acceptance criterion is complete: use Phase 08 and the screen/API implementations to track remaining integration gaps, and do not present unsupported backend operations as working UI.

For direct backend startup, set the SMTP values above (or copy the matching values into your shell) so registration messages reach local Mailpit. Open `http://localhost:8025` to read verification and reset codes. These messages are captured locally and are not delivered to your Gmail inbox. To create the first administrator, set both `APP_BOOTSTRAP_SUPER_ADMIN_EMAIL` and `APP_BOOTSTRAP_SUPER_ADMIN_PASSWORD` before the first backend start; no default administrator credentials are committed.

### Phase 00 implementation note

The backend uses Spring Boot 4.1.3 and Java 24. Boot 4's modular starter changes are reflected in the Maven dependencies; the baseline intentionally includes no domain tables, and each domain phase owns its versioned migrations.

These are variable names and local examples, not production secrets. Never commit real `.env` files, passwords, API keys or signing secrets.

## 13. Testing and quality gates

Before marking a backend task complete:

```bash
cd backend
./mvnw test
./mvnw verify
```

Before marking a frontend task complete:

```bash
cd frontend
npm run test
npm run typecheck
npm run build
```

Keep these commands aligned with the scripts defined in `frontend/package.json`. Report the exact commands and results. Add tests for business rules, security, validation, error responses and critical workflows.

A task is not done merely because it compiles. It must satisfy its acceptance criteria and have relevant tests.

## 14. Coding-agent operating protocol

The coding agent must follow this workflow for every task:

1. Read this README, `roadmap.html` and `graphic-charter.html`.
2. Inspect the current repository and git status before editing.
3. Identify the current roadmap phase and its unfinished acceptance criteria.
4. State a concise implementation plan and files expected to change.
5. Implement the smallest complete vertical slice.
6. Add or update tests alongside the implementation.
7. Run relevant tests, type checks and builds.
8. Fix failures rather than hiding, skipping or weakening tests.
9. Update docs and roadmap status when verified.
10. Report what changed, what was tested, known gaps and the next task.

### Non-negotiable agent rules

- Do not overwrite working code without inspecting it.
- Do not invent features, test results or integration success.
- Do not add unnecessary dependencies.
- Do not introduce microservices.
- Do not expose JPA entities directly from controllers.
- Do not bypass service-layer business rules.
- Do not put secrets in source code.
- Do not use frontend checks as a replacement for backend security.
- Do not mark a phase complete while its exit criteria fail.
- Do not replace real functionality with hardcoded demo responses without clearly labelling the limitation.
- If a requirement is ambiguous but not blocking, choose the simplest safe option and record the decision.
- If a requirement is genuinely blocking or affects security/data integrity, ask before making an irreversible assumption.

### Required end-of-task report

```text
## Summary
What was implemented.

## Files changed
List of created/modified files.

## Verification
Exact commands run and their results.

## Security and data considerations
Relevant authorization, validation, transaction and privacy notes.

## Remaining gaps
Anything incomplete or mocked.

## Next roadmap item
The next acceptance criterion to implement.
```

## 15. Definition of done

A feature is complete only when:

- Its acceptance criteria are satisfied.
- Its backend behavior is implemented and validated.
- Authorization and ownership rules are enforced server-side.
- Success, invalid input, missing resource and forbidden cases are handled.
- Relevant automated tests pass.
- Database changes are represented by migrations.
- Frontend loading, empty, error and success states are implemented where applicable.
- Documentation is updated.
- No secrets or sensitive data leak into logs or responses.

## 16. Project delivery principle

**Build fewer things completely rather than many things superficially.**

The aim is a coherent, secure and demonstrable university management system with engineering decisions that can be explained and defended. The roadmap defines the order; the tests prove behavior; the documentation explains the design.

---

*UniSphere · Product & Engineering Specification · Version 1.0*
