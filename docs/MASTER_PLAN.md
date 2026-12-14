# Master Plan — Performance Appraisal System (~200 Employees)

**Version:** 1.0  
**Architecture Principle:** Modular, microservice-isolated, 100% open-source, reversible business policies.

---

## 1. Phased Delivery Roadmap (All 9 Features)

| Phase | Scope | Features Covered | Status |
|---|---|---|---|
| **Phase 1** | Core Microservice Foundation + Identity/Org Snapshots + Event Bus + Analytics Pipeline + Feature 1 | **Feature 1: Goal Setting (KRA/KPI)** + Operational Goal Analytics | Implemented locally |
| **Phase 2** | Evaluation Engine + Role-Based Competencies + Sequential Manager Routing | **Feature 2: Employee Self-Appraisal**<br>**Feature 3: L1 & L2 Manager Reviews**<br>**Feature 5: Competency-Based Assessment** | Implemented; builds verified |
| **Phase 3** | Multi-Rater Anonymity + Calibration + Rewards Governance | **Feature 4: 360-Degree Feedback**<br>**Feature 6: Performance Rating & Calibration**<br>**Feature 7: Increment & Promotion Recommendations** | Implemented; builds verified |
| **Phase 4** | Structured Coaching + Statistical People Analytics | **Feature 8: PIP (Performance Improvement Plan)**<br>**Feature 9: HR Dashboard & Analytics (SciPy/Polars)** | Implemented; builds verified |

---

## 2. Detailed Phase & Task Breakdown

### Phase 1: Foundation + Feature 1 (Goal Setting — KRA/KPI)
1. **API Gateway (`gateway/ApiGateway`)**:
   - YARP reverse proxy routing `/api/org/*`, `/api/appraisals/*`, `/api/analytics/*`
   - `AuthMode`: `JwtToken` username + one shared password for all v1 users (ADR-018, the v1 sign-in), `CloudflareAccess` built but not deployed (Access JWT signature/issuer/audience/lifetime validated, email mapped to one active employee; ADR-017), `HardcodedSwitcher` persona switcher in Development only (ADR-009)
   - Injects `X-User-Id`, `X-User-Roles`, `X-Internal-Gateway-Secret` downstream; strips client-spoofed identity headers
   - Fixed-window rate limiting, CORS policy, structured correlation IDs
2. **OrgService (`services/OrgService`, `org_db`)**:
   - Entities: `Departments`, `Employees`, `AppraisalCycles`, `CycleEmployeeSnapshots`
   - Cycle lifecycle: `Draft -> Active -> Closed` (automatically creates `CycleEmployeeSnapshots` on activation)
   - Internal reporting-tree verification endpoint (`/internal/reporting/can-manage/{managerId}/{employeeId}`)
   - Seed data: 1 Active cycle (`FY 2026-27 Annual Appraisal`), HR Admin, L2 Director, 2 L1 Managers, 6 Employees across Engineering & Product
3. **AppraisalService (`services/AppraisalService`, `appraisal_db`)**:
   - Entities: `Kras`, `Kpis`, `KraReviews`, `AuditLogs` (append-only)
   - Validation (FluentValidation): 100.00% weightage required on submit (`DECIMAL(5,2)`), >=1 KPI per KRA, non-empty titles/targets
   - State machine: `Draft -> Submitted -> ChangesRequested -> Approved -> Locked`
   - HR Unlock escape hatch (`Approved/Locked -> ChangesRequested` or `Draft`) requiring non-empty audit reason
   - Outbox/MassTransit events published to RabbitMQ: `GoalSubmittedEvent`, `GoalReviewedEvent`, `GoalUnlockedEvent`
4. **NotificationService (`services/NotificationService`)**:
   - MassTransit consumers sending rich HTML emails via MailKit/SMTP (Mailpit in dev)
5. **AnalyticsService (`services/AnalyticsService`, Python 3.14 FastAPI)**:
   - Internal-only `/internal/analytics/goals-summary` protected by `X-Internal-Gateway-Secret` + role check (`HR` or `Manager`)
   - Queries `org_db` & `appraisal_db` via `psycopg` + `Polars` to compute completion funnel, weightage readiness, and department progress
6. **Frontend (`frontend/`)**:
   - Corporate SaaS shell (Left role-aware sidebar, Top bar with active cycle pill, signed-in user + Sign out; Dev User Switcher in local development only; AndorTech logo in sidebar and sign-in page)
   - My Goals (Employee): sticky 100% weightage bar, KRA cards + inline KPI rows, guided empty state, Zod validation, Submit confirmation modal, Activity & Feedback drawer
   - Team Goals (L1/L2 Manager): summary KPI cards, TanStack Table of direct reports, drill-down review with `Approve All` / `Request Changes` (mandatory comment)
   - HR Operations & Analytics: Cycle create/activate UI, Unlock Employee Goals modal (mandatory reason), Apache ECharts funnel & department chart

### Phase 2: Self-Appraisal, L1/L2 Reviews & Competencies
- **Tasks:**
  - `CompetencyFramework`, `CompetencyItems`, `SelfAppraisals`, `ManagerReviews` tables in `appraisal_db`
  - Auto-lock goals when Self-Appraisal phase opens
  - Sequential state machine: `SelfDraft -> SelfSubmitted -> L1Review -> L2Review (auto-skip if no L2) -> ReviewComplete`
  - Separate `L2PrivateNotes` access policy (hidden from Employee)
  - Side-by-side Goal + Achievement + Self/L1/L2 rating UI

### Phase 3: 360° Feedback, Rating Calibration & Increment/Promotion
- **Tasks:**
  - Persisted peer nominations, L1 approval, reviewer response inbox, and a hard aggregate threshold of three responses; raw free-text responses are never exposed in reviewee aggregates.
  - Calibration sessions, audited performance/potential adjustments, and a live 9-Box workspace.
  - Compensation recommendations store percentages and promotion flags only (no raw CTC); workflow is L1 recommendation, assigned L2 decision, then Admin decision.

### Phase 4: PIP & Full Python HR Analytics
- **Tasks:**
  - `PipPlans`, `PipMilestones`, and confidential `PipCheckIns`, with employee acknowledgement and separate HR/Admin co-sign before activation.
  - Python SciPy analytics for manager rating calibration, calibrated rating distribution, PIP completion, and percentage-point compensation utilization.
  - Promotion-equity analysis remains unavailable until the system has an approved demographic-data source; no protected attributes are inferred or collected for this report.

---

## 3. Core API Contracts (Phase 1)

| Route (via `ApiGateway`) | Downstream Service | Roles | Purpose |
|---|---|---|---|
| `GET /api/org/me` | `OrgService` | All authenticated | Current user profile & active role |
| `GET /api/org/dev-users` | `OrgService` | Dev mode only | List seeded personas for QA switcher |
| `GET /api/org/cycles` / `POST /api/org/cycles` | `OrgService` | All / `HR` | List or create appraisal cycles |
| `POST /api/org/cycles/{id}/activate` | `OrgService` | `HR` | Activate cycle & freeze employee snapshots |
| `GET /api/org/team` | `OrgService` | `Manager`, `Admin` | Direct/subtree reports for active cycle |
| `GET /api/appraisals/cycles/{cycleId}/goals/me` | `AppraisalService` | `Employee`+ | Fetch own KRAs, KPIs, status, reviews |
| `PUT /api/appraisals/cycles/{cycleId}/goals/me` | `AppraisalService` | `Employee`+ | Save draft KRAs/KPIs (`Draft` or `ChangesRequested`) |
| `POST /api/appraisals/cycles/{cycleId}/goals/me/submit` | `AppraisalService` | `Employee`+ | Validate 100.00% weightage & transition to `Submitted` |
| `GET /api/appraisals/cycles/{cycleId}/goals/team` | `AppraisalService` | `Manager`, `Admin` | Team goal status list |
| `GET /api/appraisals/cycles/{cycleId}/goals/employee/{empId}` | `AppraisalService` | Owner, L1/L2 (verified), `HR` | View specific employee goal sheet & timeline |
| `POST /api/appraisals/cycles/{cycleId}/goals/employee/{empId}/review` | `AppraisalService` | `Manager` (verified L1/L2) | `Approve` or `RequestChanges` (comment required) |
| `POST /api/appraisals/cycles/{cycleId}/goals/employee/{empId}/unlock` | `AppraisalService` | `HR` | Unlock `Approved`/`Locked` goals with audit reason |
| `GET /api/analytics/goals-summary?cycleId={id}` | `AnalyticsService` | `Admin`, `Manager` | Funnel counts + department progress (scoped by role) |

---

## 4. Test & Verification Strategy
- **Unit Tests (.NET xUnit + FluentAssertions):** Weightage sum precision (`100.00%`), invalid state transitions, RBAC/IDOR checks, FluentValidation rules.
- **Integration Tests (.NET WebApplicationFactory):** End-to-end API pipeline with isolated DB & mocked event bus verifying 403 on IDOR, 400 on !=100% submit, audit log insertion, and event publishing.
- **Python Tests (`pytest` + FastAPI `TestClient`):** Gateway secret enforcement (401/403 without secret), role enforcement, Polars funnel & department aggregation math.
- **Frontend Tests (Jest + React Testing Library, 85% statement/branch/function/line gates):** 100% weightage submit button lock/unlock, Zod validation messages, KRA/KPI add/remove, L1 review modal comment enforcement.
- **CI Security Gates:** Gitleaks (secret scan), Semgrep OSS (SAST), Trivy (FS/image vulnerability scan).

## 5. Current Implementation & Verification Notes
- Roles follow ADR-009 (`Admin`, `Manager`, `Employee`); older `HR`/`L1Manager`/`L2Manager` names in this plan were mapped accordingly.
- Frontend: ESLint, Prettier, typecheck, production build pass; 66 Jest tests pass with coverage above the 85% gates. UI uses the `components/ui` shadcn-pattern layer with Radix primitives and CSS-variable theme tokens (ADR-016).
- Backend: the .NET solution builds with zero warnings. Local test execution is blocked by Windows Application Control (`0x800711C7`), so tests are run in the `mcr.microsoft.com/dotnet/sdk:10.0` container: 127 tests pass (Gateway 45, Notification 16, Org 27, Appraisal 39). Hosted CI is the gate of record.
- Analytics: 23 pytest tests pass with 100% statement/branch/function coverage.
- Transactional outbox: AppraisalService uses the MassTransit EF Core bus outbox on Postgres; events are written in the same transaction as the state change and delivered to RabbitMQ by a background service (at-least-once). Tests use the in-memory bus without the outbox.
- Backend Coverlet gates (85% line/branch/method per test project) pass: Gateway 95.5/88.8/100, Org 95.8/87.4/99.5, Appraisal 94.4/85.2/95.4, Notification 96.7/86.7/100 (127 tests, run in the .NET 10 SDK container).
- Public deployment (Cloudflare Tunnel + Access, self-hosted runner) is configured in CI/Compose but not yet live.
