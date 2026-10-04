# CampusConnect

CampusConnect is a unified college operations platform for admissions, placement drives, the campus store, and queued PDF printing. It implements the workflow described in the supplied project presentation as a responsive React application backed by a secure Express API and PostgreSQL.

## What is included

- Student dashboard with current admission, placement, store, and print activity
- Digital admissions with course and fee information, document metadata, and staff review
- Placement eligibility based on CGPA and active backlogs, drive discovery, and applications
- Inventory-aware campus store ordering with counter payment and pickup tokens
- PDF upload, server-side page counting, print pricing, queue status, and pickup tokens
- Role-based staff workbench for admission, placement, store, and print operations
- HTTP-only session cookies, password hashing, rate limiting, security headers, validation, and audit logging
- Local or S3-compatible private file storage
- PostgreSQL migrations, idempotent demo seed, tests, CI, health checks, and Docker deployment

## Quick start with Docker

Requirements: Docker Desktop with Compose.

1. Create a local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Change `JWT_SECRET` and `POSTGRES_PASSWORD` in `.env`.
3. Start the complete stack:

   ```powershell
   docker compose up --build
   ```

4. Open `http://localhost:8080`.

The database migrates and the idempotent demo seed runs when the app container starts.

## Local development

Requirements: Node.js 22+, pnpm 11, and PostgreSQL 16.

```powershell
Copy-Item .env.example .env
pnpm install
pnpm db:setup
pnpm dev
```

The web app is available at `http://localhost:5173`; the API and health endpoint are at `http://localhost:4000/api` and `/api/health`.

## Demo accounts

All seeded accounts use `Campus@123` in non-production demo environments.

| Portal | Email |
| --- | --- |
| Student | `student@campusconnect.edu` |
| Admissions | `admissions@campusconnect.edu` |
| Placement | `placement@campusconnect.edu` |
| Store | `store@campusconnect.edu` |
| Super admin | `admin@campusconnect.edu` |

Set `SEED_DEMO_DATA=false` for a real deployment and provision the first administrator through an approved operational process.

## Quality commands

```powershell
pnpm typecheck
pnpm test
pnpm build
```

## Production configuration

Required:

- `DATABASE_URL`: TLS-enabled PostgreSQL connection string
- `JWT_SECRET`: at least 32 random characters; rotate it through the platform secret manager
- `COOKIE_SECURE=true`: required behind HTTPS
- `CORS_ORIGIN`: exact public origin, such as `https://campus.example.edu`
- `TRUST_PROXY=1`: when one trusted reverse proxy terminates TLS
- `SEED_DEMO_DATA=false`: prevents demo accounts and records in production

For durable documents, set `STORAGE_DRIVER=s3`, `AWS_REGION`, and `AWS_S3_BUCKET`, then provide AWS credentials through the workload identity or secret manager. Local storage remains suitable for Docker deployments with the named volume.

## Deployment model

The multi-stage Docker image builds the React client and TypeScript API into one non-root runtime image. Express serves the versioned API and the client-side application from the same origin, which keeps session cookies simple and secure. Run at least one instance behind an HTTPS reverse proxy and use managed PostgreSQL plus S3 for horizontal scaling.

Before public launch:

- Replace the demo credentials and turn off demo seeding.
- Configure database backups and S3 lifecycle/retention rules.
- Add institutional privacy, consent, retention, and acceptable-use policies.
- Connect an email/SMS provider if off-platform alerts are required.
- Run an accessibility audit, load test, dependency scan, and restore drill in the target environment.
