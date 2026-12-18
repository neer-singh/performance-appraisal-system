# PeoplePulse — Internal Performance Appraisal System (~200 Employees)

100% open-source, modular microservice platform covering all 9 appraisal capabilities (Phase 1 implemented end-to-end: **Platform Foundation + Goal Setting KRA/KPI + Manager Review + HR Operations + Python Goal Analytics**).

## Architecture Overview

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS + React Hook Form + Zod + TanStack Query + TanStack Table + Apache ECharts. Calls `ApiGateway` only (`/api/*`).
- **API Gateway (`gateway/ApiGateway/`)**: `.NET 10` YARP reverse proxy, Cloudflare Access JWT validation with active-employee identity mapping, strictly development-only persona switching, header sanitization, rate limiting, CORS.
- **OrgService (`services/OrgService/`)**: `.NET 10` + PostgreSQL 16 (`org_db`) — Departments, Employees, Appraisal Cycles, frozen `CycleEmployeeSnapshots`, and internal reporting-tree verification (`/internal/reporting/*`).
- **AppraisalService (`services/AppraisalService/`)**: `.NET 10` + PostgreSQL 16 (`appraisal_db`) + FluentValidation + MassTransit/RabbitMQ — KRAs, KPIs, `100.00%` weightage guard, `Draft -> Submitted -> ChangesRequested -> Approved -> Locked` state machine, HR unlock with mandatory audit reason, append-only `audit_logs`.
- **NotificationService (`services/NotificationService/`)**: `.NET 10` Worker consuming `GoalSubmittedEvent`, `GoalReviewedEvent`, `GoalUnlockedEvent` from RabbitMQ and sending HTML emails via MailKit to Mailpit (dev) / SMTP (prod).
- **AnalyticsService (`services/AnalyticsService/`)**: `Python 3.14` + FastAPI + Polars + SciPy + `psycopg` — Internal-only `/internal/analytics/goals-summary` gated behind `ApiGateway` + role scoping.

## What the product covers

Goal setting, self-review, manager and senior-manager review, 360 Degree Feedback, competency ratings, calibration, increment and promotion recommendations, improvement plans, and an HR progress board. Plus: People & Cycles (people master, CSV import, review cycles, competencies), Review Form (printable, signed by employee and manager) and Development Plan.

Note for local sign-in: start the gateway with the demo overlay so username and password sign-in works:
`docker compose -f infra/docker-compose.yml -f infra/docker-compose.demo.yml up -d --no-deps api-gateway`


## Documentation Index

- [SaaS Benchmark Research](docs/SAAS_BENCHMARK_RESEARCH.md)
- [Master Plan](docs/MASTER_PLAN.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [UX Wireframes](docs/UX_WIREFRAMES.md)
- [Architecture Decision Log (ADRs)](docs/DECISION_LOG.md)
- [Coding Standards](docs/CODING_STANDARDS.md)
- [Executive HR Meeting Sheet](docs/PRANGYA_HR_MEETING_SHEET.md)
- [Setup & Access Audit Log](docs/SETUP_AND_ACCESS_LOG.md)

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` in the repository root.
2. Start all services:
   ```bash
   docker compose -f infra/docker-compose.yml up --build
   ```
3. Open:
   - **Web App:** `http://localhost:5173` (local development uses the **Dev QA** persona switcher; the shared demo uses username + password sign-in, see below)
   - **Mailpit Email UI:** `http://localhost:8025`
   - **RabbitMQ Management:** `http://localhost:15672` (`guest` / `guest`)

Edit `.env` to change runtime settings such as appraisal scoring weights and the compensation increment cap. Recreate containers to apply changes without rebuilding images: `docker compose -f infra/docker-compose.yml up -d`. The example values and `HardcodedSwitcher` authentication mode are for local development only; disable demo seeding and replace all development credentials and the internal gateway secret before deploying elsewhere.

## Protected Public Demo Deployment

The public profile routes traffic through Cloudflare Tunnel to the frontend; application, database, and broker ports bind to loopback only. It uses a separate Compose project, container prefix, and database volume from local development. People sign in with their username and one shared password (`AuthMode=JwtToken`, ADR-018); set `LOGIN_SHARED_PASSWORD` and `AUTH_JWT_SIGNING_KEY` in `.env.public`. Cloudflare Access can optionally protect the hostname as an outer gate (ADR-017). The development persona switcher and `X-Dev-User-Id` header are not used in production.

1. Create a remotely managed Cloudflare Tunnel and configure its public hostname to route to `http://frontend:8080`. Create a Cloudflare Access self-hosted application for that hostname and an allow policy limited to approved email addresses; email one-time PIN can be used if no external identity provider is available.
2. Copy `infra\.env.public.example` to `.env.public` in the repository root. Set the tunnel token, team issuer, Access application's audience tag, database/broker credentials, URL-safe random passwords, a random `INTERNAL_GATEWAY_SECRET` (at least 32 characters), and `DEMO_SEED_ADMIN_EMAIL` to an email explicitly allowed by the Access policy. Do not commit `.env.public`.
3. Start the demo manually from the repository root with `docker compose --env-file .env.public --profile public -f infra\docker-compose.yml -f infra\docker-compose.public.yml up -d --build`. The public override forces Production mode and Cloudflare Access authentication. The demo seed assigns the configured admin email to the seeded administrator. Keep the Access allow policy restricted; all records are synthetic demo data.
4. For automatic deploys, install a Windows x64 GitHub self-hosted runner on the always-on host, label it `self-hosted`, `windows`, `x64`, and ensure the runner account can use Docker Compose. Create a GitHub Environment named `production` and set the matching secrets listed in `.github/workflows/ci.yml`. The deploy job runs only on `main` after .NET line/branch/method, Python statement/branch/function, frontend statement/branch/function/line, security, and Compose checks pass. Require those checks in branch protection before merging to `main`. CI uses open-source Coverlet, pytest-cov/coverage.py, and Jest and uploads downloadable Cobertura, Python HTML/JSON, and Jest HTML reports as 30-day workflow artifacts.

The pipeline is configured but has not deployed this application: a Cloudflare tunnel, Access application, production secrets, and the self-hosted runner must be created by the account owner. The sample SMTP host is Mailpit for demo capture, not an outbound email provider; configure an SMTP relay if real email delivery is needed.

## Local Verification Commands

```bash
# .NET 10 Build & Tests
dotnet build PerformanceAppraisal.sln
dotnet test PerformanceAppraisal.sln

# Python Analytics Tests
cd services/AnalyticsService
pytest tests -v

# Frontend Typecheck, Tests & Production Build
cd frontend
npm run typecheck
npm run test -- --run
npm run build
```

## Free public demo (no domain, no cost)

Shares the local stack on a random `https://*.trycloudflare.com` URL through a Cloudflare Quick Tunnel, behind an nginx password gate. Demo seed data with username + password sign-in (`AuthMode=JwtToken`, ADR-018); the URL changes on every tunnel restart and works only while this machine and Docker are running.

1. Create the git-ignored password gate (once):
   ```bash
   mkdir -p infra/demo-auth
   PW=$(openssl rand -base64 12 | tr -d '/+=')
   printf 'demo:%s\n' "$(openssl passwd -apr1 "$PW")" > infra/demo-auth/.htpasswd
   printf 'auth_basic "PeoplePulse demo";\nauth_basic_user_file /etc/nginx/conf.d/auth/.htpasswd;\n' > infra/demo-auth/auth.conf
   echo "user demo / password $PW"
   ```
2. Start: `docker compose -f infra/docker-compose.yml -f infra/docker-compose.demo.yml up -d --build`
3. Public URL: `docker logs pas-quick-tunnel 2>&1 | grep trycloudflare.com`
4. Stop sharing: `docker compose -f infra/docker-compose.yml -f infra/docker-compose.demo.yml stop quick-tunnel`

For a protected production deployment with Cloudflare Access, see the public Compose profile above.

**Shared demo (`infra/docker-compose.demo.yml`):** sign in with a username (`niraj`, `prangya`, `shrikanth`, `swopna`, `rakesh`, `karunesh`, `reshma`) and the shared demo password from `infra/.env` (`DEMO_LOGIN_PASSWORD`, never committed). Use **Sign out** in the header to switch users.
