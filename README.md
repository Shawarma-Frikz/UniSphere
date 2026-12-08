# UniSphere

<p align="center">
  <img src="frontend/src/assets/unisphere-logo.jpg" alt="UniSphere logo" width="112" />
</p>

<h3 align="center">One connected campus.</h3>

<p align="center">
  A role-aware university operations platform for students, professors, administrators, and super administrators.
</p>

<p align="center">
  <strong>React · TypeScript · Spring Boot · PostgreSQL · Redis · Docker Compose</strong>
</p>

UniSphere brings academic information and everyday campus workflows into one application. Students can discover courses, enroll, follow their schedules, check attendance and grades, reserve resources, and contact campus staff. Professors manage their assigned teaching work, while administrators maintain the academic catalogue and campus operations.

> **Project status:** Active development. The implementation checklist and delivery milestones live in [`roadmap.html`](roadmap.html); the product and visual direction are described in [`graphic-charter.html`](graphic-charter.html).

## Contents

- [What you can do](#what-you-can-do)
- [Technology](#technology)
- [Architecture](#architecture)
- [Run locally](#run-locally)
- [Useful links](#useful-links)
- [Checks](#checks)
- [Security and local data](#security-and-local-data)

## What you can do

### Students

- Create an account with a personal email address, including Gmail, and verify it with a one-time code.
- Browse the academic catalogue, check offering eligibility, and enroll during an open registration window.
- Review personal enrollments, timetable, attendance, grades, and campus notifications.
- Submit and follow complaints, see course communications, and request campus resource reservations.

### Professors

- Accept a staff invitation and set up an account.
- Work with assigned courses and rosters, record attendance and grades, and share course announcements or materials within their teaching scope.

### Administrators

- Manage faculties, departments, academic years, semesters, courses, and course offerings.
- Configure enrollment windows, schedules, rooms, and campus resources.
- Process reservations and complaints and manage campus workflows according to assigned permissions.

### Super administrators

- Invite professors and administrators, manage role and permission assignments, and oversee account status and system settings.
- Review security and audit activity within the platform.

Students self-register; staff accounts are invitation-based. Access is enforced by the backend using roles, permissions, ownership, and assignment rules.

## Technology

| Area | Stack |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios |
| Backend | Java 24, Spring Boot 4, Spring MVC, Spring Security, Spring Data JPA |
| Data and services | PostgreSQL, Flyway, Redis, SMTP-compatible email provider |
| Local development | Docker Compose, Maven, npm |

The application is a **modular monolith**: one Spring Boot backend organized around business domains, with a separately built React client. See [`docs/architecture/repository-layout.md`](docs/architecture/repository-layout.md) for repository conventions.

## Architecture

```text
frontend/       React and TypeScript web application
backend/        Spring Boot API, domain modules, migrations, and tests
infrastructure/ Docker Compose and local environment template
docs/           Architecture and project guidance
roadmap.html    Product and delivery milestones
graphic-charter.html  Visual identity and interface direction
```

The backend is organized into modules including identity, catalogue, enrollment, scheduling, grading, complaints, communication, audit, and system management. Controllers call application services; modules use their public APIs rather than reaching into one another's persistence internals.

## Run locally

### Requirements

- Docker Desktop with Docker Compose
- Java 24
- Maven
- Node.js and npm

### 1. Configure local environment

From the repository root, copy the safe template:

```powershell
Copy-Item infrastructure/.env.example infrastructure/.env
```

Open `infrastructure/.env` and set `JWT_SECRET` to a private random value with at least 32 random bytes. In PowerShell, generate a 32-byte value with:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Copy the result into `JWT_SECRET`. You can also set `APP_BOOTSTRAP_SUPER_ADMIN_EMAIL` and `APP_BOOTSTRAP_SUPER_ADMIN_PASSWORD` if you want a bootstrap super-admin account. Keep this file private; it is ignored by Git.

### 2. Start PostgreSQL, Redis, and Mailpit

From the repository root:

```powershell
docker compose --env-file infrastructure/.env -f infrastructure/docker-compose.yml up -d --wait
```

### 3. Start the backend

In a new terminal:

```powershell
Set-Location backend
mvn -s .maven-settings.xml spring-boot:run
```

Flyway applies database migrations when the backend starts. The API listens on port `8080` by default.

### 4. Start the frontend

In another terminal:

```powershell
Set-Location frontend
npm install
$env:VITE_API_BASE_URL = "http://localhost:8080/api/v1"
npm run dev
```

Open the local address printed by Vite (normally `http://localhost:5173`).

### 5. View local email

During local development, Mailpit captures verification codes and invitation or password-reset messages. Open [http://localhost:8025](http://localhost:8025) to view them; messages are not sent to real recipients by this local setup.

## Useful links

| Service | Local address |
| --- | --- |
| UniSphere frontend | [http://localhost:5173](http://localhost:5173) |
| Backend health | [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health) |
| API documentation (Swagger UI) | [http://localhost:8080/swagger-ui.html](http://localhost:8080/swagger-ui.html) |
| OpenAPI specification | [http://localhost:8080/v3/api-docs](http://localhost:8080/v3/api-docs) |
| Mailpit inbox | [http://localhost:8025](http://localhost:8025) |

## Checks

Run frontend checks from `frontend/`:

```powershell
npm test
npm run typecheck
npm run build
```

Run backend tests from `backend/`:

```powershell
mvn -s .maven-settings.xml test
```

Some integration checks require Docker services. Start the Compose stack first when a test reports that PostgreSQL, Redis, or another container dependency is unavailable.

## Security and local data

- Do not commit `infrastructure/.env`, credentials, JWT secrets, or real user data.
- The example environment values are for local development only; replace passwords and secrets before using any shared environment.
- The local email service is Mailpit. Configure a real SMTP provider only in a private environment file when you intentionally want external email delivery.
- UniSphere is under active development and is not presented as a production-hardened or compliance-certified service.
