# System Architecture — Performance Appraisal System

## 1. High-Level Microservice Architecture

```mermaid
flowchart LR
    Browser["React + TypeScript SPA<br/>(Vite / Tailwind / ECharts)"] -->|HTTPS + OIDC JWT| GW["ApiGateway (.NET 10 YARP)<br/>Auth, Rate Limit, CORS, Claims"]
    GW -->|X-Internal-Gateway-Secret + Claims| ORG["OrgService (.NET 10)<br/>Cycles, Employees, Snapshots"]
    GW -->|X-Internal-Gateway-Secret + Claims| APP["AppraisalService (.NET 10)<br/>KRAs, KPIs, Reviews, AuditLogs"]
    GW -->|X-Internal-Gateway-Secret + Claims| ANA["AnalyticsService (Python 3.14 FastAPI)<br/>Polars + SciPy Aggregations"]
    ORG --> ORGDB[("PostgreSQL 16<br/>org_db")]
    APP --> APPDB[("PostgreSQL 16<br/>appraisal_db")]
    ANA -->|Read-Only Queries| ORGDB
    ANA -->|Read-Only Queries| APPDB
    APP -->|MassTransit Events| RMQ["RabbitMQ 3.13"]
    RMQ --> NOTIF["NotificationService (.NET 10 Worker)"]
    NOTIF -->|SMTP| MAIL["Mailpit (Dev) / Org SMTP (Prod)"]
```

### Bounded Contexts & Strict Isolation Rules
1. **Single Public Ingress (`ApiGateway`)**: React NEVER calls `OrgService`, `AppraisalService`, or Python `AnalyticsService` directly. Every downstream service enforces `X-Internal-Gateway-Secret` middleware.
2. **Database-per-Service**:
   - `org_db`: Master org structure, reporting lines, appraisal cycles, and frozen `cycle_employee_snapshots`.
   - `appraisal_db`: KRA/KPI goals, reviews, immutable `audit_logs`, and future self-appraisals, 360°, calibration, and PIPs.
   - `AnalyticsService` connects with read-only analytical queries (can be migrated later to read replicas or materialized views without altering API contracts).
3. **Asynchronous Side Effects (`shared/Contracts` + RabbitMQ)**:
   - `GoalSubmittedEvent`
   - `GoalReviewedEvent`
   - `GoalUnlockedEvent`
   - Processed out-of-band by `NotificationService` so email latency never blocks API transactions.

---

## 2. Database Schemas (Phase 1)

### `org_db` (`OrgService`)
- **`departments`**: `id (uuid PK)`, `name`, `code`, `created_at`
- **`employees`**: `id (uuid PK)`, `employee_code (unique)`, `full_name`, `email (unique)`, `designation`, `department_id (FK)`, `l1_manager_id (nullable FK)`, `l2_manager_id (nullable FK)`, `role` (`Employee`, `L1Manager`, `L2Manager`, `HR`), `is_active`, `joined_at`
- **`appraisal_cycles`**: `id (uuid PK)`, `name`, `fiscal_year`, `status` (`Draft`, `Active`, `Closed`), `goal_setting_start`, `goal_setting_end`, `min_kras`, `max_kras`, `created_by`, `activated_at`
- **`cycle_events`**: `id (uuid PK)`, `cycle_id`, `action` (`Closed`, `Reopened`), `actor_id`, `reason`, `at_utc`
- **Closing a cycle** (Admin): goals, reviews, 360° feedback, calibration and compensation become read-only for everyone (API returns 409); PIPs continue. Reopening needs a reason and is recorded.
- **`cycle_employee_snapshots`**: `id (uuid PK)`, `cycle_id (FK)`, `employee_id (FK)`, `department_id`, `department_name`, `l1_manager_id`, `l2_manager_id`, `designation`, `snapshot_at` — **Protects active evaluations from mid-cycle org re-orgs.**

### `appraisal_db` (`AppraisalService`)
- **`goal_plans`**: `id (uuid PK)`, `cycle_id`, `employee_id`, `status` (`Draft`, `Submitted`, `ChangesRequested`, `Approved`, `Locked`), `submitted_at`, `approved_at`, `approved_by`, `locked_at`, `version (xmin/rowversion)`, `updated_at`
- **`kras`**: `id (uuid PK)`, `goal_plan_id (FK)`, `title`, `description`, `weightage (decimal(5,2))`, `sort_order`
- **`kpis`**: `id (uuid PK)`, `kra_id (FK)`, `metric_name`, `target_value`, `unit`, `measurement_method`, `sort_order`
- **`kra_reviews`**: `id (uuid PK)`, `goal_plan_id (FK)`, `reviewer_id`, `reviewer_role`, `decision` (`Approved`, `ChangesRequested`, `Unlocked`), `comment`, `created_at`
- **`audit_logs`** *(Append-Only)*: `id (uuid PK)`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `cycle_id`, `employee_id`, `before_json`, `after_json`, `reason`, `correlation_id`, `created_at`

---

## 3. Security Architecture & RBAC / ABAC Matrix

### Authentication & Pluggable Identity Seam
- **Single Pluggable Seam (`IUserIdentityResolver`):** `ApiGateway` isolates identity lookup inside `gateway/ApiGateway/Security/PluggableIdentityHandler.cs`. All downstream services (`OrgService`, `AppraisalService`, `AnalyticsService`) remain completely auth-mechanism-agnostic and only trust Gateway-forwarded headers (`X-User-Id`, `X-User-Roles`, `X-Internal-Gateway-Secret`).
- **Current v1 Modes:** Local development uses the persona switcher (`HardcodedSwitcher`, `X-Dev-User-Id`). v1 signs everyone in with a username and one shared password (`AuthMode=JwtToken`, ADR-018, decided 2026-12-14): `POST /api/auth/login` maps `username` to `username@andortech.com`, checks the shared password in constant time, and issues an in-memory access token plus an HttpOnly refresh cookie; `/api/auth/refresh` and `/api/auth/logout` complete the session. Cloudflare Access (ADR-017) is built but not deployed.
- **Future Swap (Zero Service Rewrites):** Replace `HeaderUserIdentityResolver` with Passwordless Email OTP/Magic-Link, WebAuthn Passkeys, or Microsoft Entra ID OIDC JWT validation when ready.

### Authorization (3 Roles + Recursive Hierarchy ABAC)

- **Mandatory Manager Assignment:** Every `Employee` MUST have an assigned `L1ManagerId` (must be a `Manager` or `Admin`; an `Employee` cannot be assigned as a manager).
- **Strict Subtree & Isolation Rule:** Employees can never see Manager or peer data. Managers see direct and skip-level reports in their own reporting chain (including subordinate Managers who report to them), while peer/unrelated Managers and upward Managers remain strictly isolated (`403 Forbidden`).

| Action | Employee | Manager (incl. Manager-under-Manager) | Admin |
|---|---|---|---|
| Read/Edit Own `Draft` or `ChangesRequested` Goals | Allow | Allow (own) | Allow (own) |
| Submit Own Goals (`100.00%` weightage) | Allow | Allow (own) | Allow (own) |
| View Another User's Goals | **Deny (403)** | Allow **for direct (L1) & indirect (L2+) subtree** | Allow (org-wide) |
| Approve / Request Changes on Goals | **Deny (403)** | Allow **for direct (L1) & indirect (L2+) subtree** | Allow / Govern |
| Admin Portal: Manage Users, Roles & Manager Tree | **Deny (403)** | **Deny (403)** | Allow |
| Create / Activate Cycle | **Deny (403)** | **Deny (403)** | Allow |
| Unlock `Approved` / `Locked` Goals | **Deny (403)** | **Deny (403)** | Allow (mandatory reason + audit log) |
| Goal Analytics Summary | **Deny (403)** | Scoped to reporting subtree | Org-wide |

### Defense-in-Depth Controls
- **IDOR Prevention:** `AppraisalService` never trusts `employeeId` alone; for manager actions it calls `OrgService` `/internal/reporting/can-manage/{actorId}/{targetEmployeeId}` using `cycle_employee_snapshots` (falling back to live `employees` if needed).
- **Secrets Management:** `.env.example` documents all secrets; production integrates OpenBao / Vault CSI or KMS; no secrets committed to git.
- **Transport & Edge:** TLS termination + WAF (Nginx/Cloudflare/Envoy in prod), strict CORS allowlist, Gateway rate limiting (`100 req/min` per user/IP), non-root Docker containers.
- **Future Field Encryption (Phase 3):** Increment % and sensitive PIP/notes columns support application-level envelope encryption (AEAD AES-256-GCM) via OpenBao Transit engine.

---

## 4. CI / DevSecOps Pipeline (`.github/workflows/ci.yml`)
1. **Build & Test:** `.NET 10` (`dotnet build` + `dotnet test`), `React` (ESLint + Prettier + `tsc --noEmit` + Jest with 85% coverage gates + `npm run build` + `npm audit`), `Python 3.14` (`pytest`).
2. **SAST & Secret Scanning:** `gitleaks` (secret detection), `semgrep` OSS rules (`p/csharp`, `p/typescript`, `p/python`, `p/owasp-top-ten`).
3. **Container/Dependency Scan:** `trivy` filesystem & dependency vulnerability check (`CRITICAL,HIGH`).
