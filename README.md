# PeoplePulse — Internal Performance Appraisal System (~200 Employees)

100% open-source, modular microservice platform covering all 9 appraisal capabilities (Phase 1 implemented end-to-end: **Platform Foundation + Goal Setting KRA/KPI + Manager Review + HR Operations + Python Goal Analytics**).

## Architecture Overview

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS + React Hook Form + Zod + TanStack Query + TanStack Table + Apache ECharts. Calls `ApiGateway` only (`/api/*`).
- **API Gateway (`gateway/ApiGateway/`)**: `.NET 10` YARP Reverse Proxy, Keycloak-ready OIDC JWT auth + strictly dev-only persona switcher (`DevAuth:Enabled`), header sanitization, rate limiting, CORS.
- **OrgService (`services/OrgService/`)**: `.NET 10` + PostgreSQL 16 (`org_db`) — Departments, Employees, Appraisal Cycles, frozen `CycleEmployeeSnapshots`, and internal reporting-tree verification (`/internal/reporting/*`).
- **AppraisalService (`services/AppraisalService/`)**: `.NET 10` + PostgreSQL 16 (`appraisal_db`) + FluentValidation + MassTransit/RabbitMQ — KRAs, KPIs, `100.00%` weightage guard, `Draft -> Submitted -> ChangesRequested -> Approved -> Locked` state machine, HR unlock with mandatory audit reason, append-only `audit_logs`.
- **NotificationService (`services/NotificationService/`)**: `.NET 10` Worker consuming `GoalSubmittedEvent`, `GoalReviewedEvent`, `GoalUnlockedEvent` from RabbitMQ and sending HTML emails via MailKit to Mailpit (dev) / SMTP (prod).
- **AnalyticsService (`services/AnalyticsService/`)**: `Python 3.14` + FastAPI + Polars + SciPy + `psycopg` — Internal-only `/internal/analytics/goals-summary` gated behind `ApiGateway` + role scoping.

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
   - **Web App:** `http://localhost:5173` (use the top-right **Dev QA** persona switcher to test Employee, L1 Manager, L2 Director, and HR workflows)
   - **Mailpit Email UI:** `http://localhost:8025`
   - **RabbitMQ Management:** `http://localhost:15672` (`guest` / `guest`)

Edit `.env` to change runtime settings such as appraisal scoring weights and the compensation increment cap. Recreate containers to apply changes without rebuilding images: `docker compose -f infra/docker-compose.yml up -d`. The example values and `HardcodedSwitcher` authentication mode are for local development only; disable demo seeding and replace all development credentials and the internal gateway secret before deploying elsewhere.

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
