# Architecture Decision Log (ADRs)

Every decision below is documented with its rationale, trade-offs, and **reversibility path** so Leadership/HR or Engineering can adapt as the organization evolves.

---

### ADR-001: Database-per-Service Isolation (`org_db` & `appraisal_db`)
- **Decision:** Separate PostgreSQL databases for `OrgService` (`org_db`) and `AppraisalService` (`appraisal_db`) rather than a single shared schema.
- **Rationale:** Enforces clean bounded contexts, independent migrations, and zero accidental cross-domain joins in transactional services.
- **Trade-off:** Requires cross-service HTTP/event calls (e.g., reporting-tree check) and read-only multi-DB access from `AnalyticsService`.
- **Reversibility:** Both DBs run on the same PostgreSQL 16 instance in Phase 1; schemas can be consolidated into one DB or split onto separate RDS instances via connection strings only.

### ADR-002: Internal-Only Python `AnalyticsService` Behind `.NET ApiGateway`
- **Decision:** React calls `.NET ApiGateway` exclusively; `ApiGateway` proxies `/api/analytics/*` to internal Python FastAPI (`Polars` + `SciPy`), forwarding verified identity & role headers.
- **Rationale:** Keeps auth, CORS, rate limiting, and JWT verification in one place while leveraging Python's data/statistical ecosystem (`Polars`, `SciPy`).
- **Trade-off:** One extra network hop for analytics requests (~1–3ms).
- **Reversibility:** Gateway YARP route can be pointed elsewhere or replaced by a .NET analytics endpoint without touching Frontend code.

### ADR-003: Cycle Snapshots (`cycle_employee_snapshots`) for Mid-Cycle Manager Changes
- **Decision:** Activating an `AppraisalCycle` freezes each employee's `department_id`, `l1_manager_id`, and `l2_manager_id` into `cycle_employee_snapshots`.
- **Rationale:** Prevents mid-cycle reporting-line re-orgs from breaking in-flight goal reviews or losing historical accountability.
- **Trade-off:** HR must explicitly trigger a snapshot update (or future reassignment endpoint) if a mid-cycle transfer should move review ownership.
- **Reversibility:** Reporting-tree resolver checks `cycle_employee_snapshots` first and can be toggled by policy flag to use live `employees` table if HR prefers dynamic transfers.

### ADR-004: Store Increment Percentage (`%`) Only — No Raw CTC/Salary in Appraisal Tables
- **Decision:** Phase 1–3 appraisal and compensation-recommendation modules store `increment_percentage` and promotion recommendations only, never raw CTC/salary amounts.
- **Rationale:** Minimizes blast radius of sensitive payroll PII across managers/talent reviewers and aligns with DPDP/GDPR least-privilege norms.
- **Trade-off:** Total monetary budget calculation requires multiplying `%` inside an isolated Payroll/Comp module later.
- **Reversibility:** A separate `CompensationService` with OpenBao field encryption can be added in Phase 3/4 without changing existing appraisal schemas.

### ADR-005: Hard Minimum Threshold (`>= 3`) for 360° Anonymity — superseded by ADR-019
- **Decision:** Enforce a backend minimum of 3 submitted responses per anonymous rater pool before exposing peer/upward ratings or comments to the employee.
- **Rationale:** Prevents de-anonymization in small teams and matches Lattice/Culture Amp/Leapsome safety norms.
- **Trade-off:** Employees with `< 3` peer responses won't see disaggregated peer feedback until thresholds are met.
- **Reversibility:** `min_360_respondents` is stored as a cycle configuration setting (`default = 3`).

### ADR-006: `DECIMAL(5,2)` 100.00% Goal Weightage Guard
- **Decision:** Store KRA weightages as `DECIMAL(5,2)` (`numeric(5,2)`) and enforce `SUM(weightage) == 100.00m` on `Submit` (while allowing partial weights in `Draft`).
- **Rationale:** Prevents IEEE-754 floating-point drift (e.g. `33.33 + 33.33 + 33.34`) while letting employees save work-in-progress drafts freely.
- **Trade-off:** Employees must allocate exact 100% before submitting for L1 approval.
- **Reversibility:** Cycle policy can add `allow_custom_weightage_sum` or auto-normalize weights if HR chooses later.

### ADR-007: Dev-Only Persona Switcher Behind Strict Environment Guard (Demo superseded by ADR-018)
- **Decision:** Provide `DevAuth:Enabled` + `X-Dev-User-Id` header ONLY when `ASPNETCORE_ENVIRONMENT=Development` and explicitly enabled, alongside full Keycloak OIDC JWT validation.
- **Rationale:** Enables zero-friction local QA across Employee, L1, L2, and HR personas without compromising production OIDC security.
- **Trade-off:** Must remain strictly disabled in staging/production (enforced in code: throws on startup if `DevAuth:Enabled` in Production).
- **Reversibility:** Disable via `DevAuth__Enabled=false` env var.

### ADR-008: Zero-Cost AndorTech-Only SSO via Existing Microsoft Entra ID P1 (Superseded for Phase 1 by ADR-009)
- **Decision:** Standardize on **Microsoft Entra ID P1 Single-Tenant OIDC PKCE** (confirmed already licensed by AndorTech — `$0` incremental cost), enforced by `CompanyDomainMiddleware` (`@andortech.com` email domain + `tid` tenant allowlist), with Keycloak retained as local dev/self-hosted OIDC fallback.
- **Rationale:** Delivers seamless passwordless Microsoft 365 sign-in for ~200 `@andortech.com` employees, blocks external/personal accounts at the Microsoft tenant boundary, and unlocks Entra ID P1 **Conditional Access (MFA for HR/L2)** and **Group-Based Role Assignment** at no extra charge.
- **Trade-off:** Requires one 5-minute App Registration in `entra.microsoft.com`.
- **Reversibility:** Preserved as a plug-in option via `IUserIdentityResolver` (see ADR-009).

### ADR-009: 3-Role Model (`Admin`, `Manager`, `Employee`) + Hardcoded 5-User Pluggable Auth Seam (User roster and demo sign-in superseded by ADR-018)
- **Decision:**
  1. Simplify system roles from 4 (`Employee`, `L1Manager`, `L2Manager`, `HR`) down to **3 roles (`Admin`, `Manager`, `Employee`)**, where multi-level hierarchy happens naturally via `l1_manager_id` (a `Manager` can report under another `Manager`).
  2. Remove SSO/Keycloak/Entra/passwords from the active build and run a **hardcoded 5-user dataset** (`Prangya Mishra [Admin]`, `Niraj Singh [Manager]`, `Kavita Rao [Manager under Niraj]`, `Aarav Mehta [Employee]`, `Priya Nair [Employee]`) plus a full **Admin Portal** for managing users, roles, and reporting chains.
  3. Isolate identity resolution behind a single pluggable interface `IUserIdentityResolver` (`gateway/ApiGateway/Security/PluggableIdentityHandler.cs`) and a matching `setApiDevUserId` hook in `frontend/src/lib/api.ts`.
- **Rationale:** Leadership/Prangya prefers waiting until the product matures before seeking Microsoft Entra Admin approval. Removing Keycloak/SSO now eliminates infra complexity while keeping downstream `.NET` and `Python` microservices 100% SSO-ready (`X-User-Id` + `X-User-Roles`).
- **Trade-off:** Anyone on the local network can switch among the 5 users until an interim or SSO resolver is plugged in (must NOT be exposed directly to untrusted internet without plugging in auth).
- **Reversibility / Future Swap Path:** Swap `HeaderUserIdentityResolver` for **Passwordless Email Magic-Link / OTP**, **WebAuthn Passkeys**, or **Microsoft Entra ID OIDC** in **one Gateway file + one Frontend auth helper**, with zero changes to `OrgService`, `AppraisalService`, `AnalyticsService`, or `NotificationService`.

### ADR-010: Commercial SaaS Module Structure on `shadcn/ui` + Obsidian-Rail Bento UI
- **Decision:** Standardize all 10 Frontend views on **Obsidian-Rail (`#18181B`) & Tactile Bento (`#F4F5F7` / `#FFFFFF` / `#E9292D`)** using standard **`shadcn/ui`** + Tailwind CSS + Lucide + TanStack Table + Apache ECharts primitives, with an offline `UI Preview Mode` fallback in `AuthContext` when API Gateway is unreachable.
- **Rationale:** Matches commercial SaaS polish (`OKRs & Goals`, `Team Alignment`, `People & Cycles`, `Self-Review`, `Manager Reviews`, `360° Feedback`, `Calibration & 9-Box`, `Compensation & Promos`, `Growth Plans (PIP)`, `People Analytics`) while enabling rapid UI iteration and design-system consistency (`design/stitch/DESIGN.md`).
- **Trade-off:** Dual-mode components maintain `Preview*` and `Live*` handlers for Phases 3–4 screens.
- **Reversibility:** Preview helpers live cleanly in `frontend/src/lib/previewData.ts` and can be stripped with zero impact on live API routes.

### ADR-011: Phase 2–4 Governance Guards, Configurable Scoring & Database Audit Triggers
- **Decision:**
  1. Configurable composite formula (`AppraisalScoring:KraWeightPercent = 70`, `CompetencyWeightPercent = 30`, validated to sum to `100%`) with auto-lock of goals upon starting self-appraisal and automatic L2 bypass when `L2ManagerId == null`.
  2. Enforce `Compensation:MaxIncrementPercent = 11%` and two-stage distinct approval (`L1 Recommend -> L2 Manager Approve -> Admin Approve`).
  3. Enforce `30/60/90`-day PIP milestones (`CK_pip_milestones_DayNumber`), employee acknowledgement + separate HR/Admin co-sign before activation, plus PostgreSQL `BEFORE UPDATE OR DELETE` append-only triggers (`tr_calibration_audit_append_only`, `tr_pip_audit_append_only`).
- **Rationale:** Guarantees tamper-evident auditability, budget discipline, and fairness separation across managers and HR.
- **Trade-off:** Requires separate HR/Admin user to co-sign a PIP created by a manager/admin.
- **Reversibility:** Scoring split (`70/30`) and increment cap (`11%`) are config-driven (`appsettings.json` / env vars).

### ADR-012: Privacy-Preserving People Analytics Boundaries
- **Decision:** Gate manager leniency/severity `z-score` computation behind a minimum sample of `5` direct/reviewed employees (`MANAGER_MINIMUM_EMPLOYEES = 5`), expose only anonymized z-score arrays to `Admin`, compute increment utilization in `%`-points (never currency/CTC), and omit promotion-equity analytics until an approved demographic dataset is authorized.
- **Rationale:** Prevents statistical noise and re-identification in small teams (~200-employee org) and avoids storing sensitive demographic or salary PII prematurely.
- **Trade-off:** Managers with `< 5` reviewed direct reports do not receive z-score outlier stats.
- **Reversibility:** Thresholds (`MANAGER_MINIMUM_EMPLOYEES`, `budget_guideline_percent`) are configurable in `services/AnalyticsService/app/analytics.py` & `config.py`.


### ADR-013: Strict Role Visibility & Pre-Calibration / Pre-Approval Redaction Gates
- **Decision:**
  1. **Reviews (`AppraisalReviewService.GetReviewAsync`):** While `Status` is `SelfDraft`, `SelfSubmitted`, `L1Submitted`, or `L2Submitted`, uncalibrated L1/L2 KRA/competency ratings, manager strengths/growth comments, and composite scores are **redacted** (`null` / empty arrays) from the target Employee (`actorId == employeeId`) until `Admin` finalizes **Calibration** (`Calibrated`). `L2PrivateNotes` remain permanently inaccessible to Employees and L1 Managers (`403 Forbidden`).
  2. **Compensation (`Phase3Service`):** Employees only see their own compensation recommendation once `Status == Approved`; speculative `PendingManager`, `PendingAdmin`, and `Rejected` records are withheld from the Employee (`404` / omitted). Zero raw salary/CTC figures are stored anywhere (`%` only).
  3. **Calibration & 9-Box / People Analytics:** Strictly hidden from Employees (`403 Forbidden`). Scoped to direct/subtree reports for Managers and org-wide for Admin.
  4. **Growth Plans (PIP):** Employees see and acknowledge **only their own** cycle PIPs inside `Growth Plans (PIP)` (`AppShell` visible to all roles, backend enforces self/L1/L2/Admin confidentiality). Admin-created PIPs auto-stamp HR co-sign (`HrCosigned`) to prevent solo-Admin dead-ends while Manager-created PIPs still enforce separate HR co-sign.
- **Rationale:** Prevents premature anxiety or friction from uncalibrated scores and draft increment discussions while ensuring complete self-service access to released feedback and confidential PIP acknowledgements.
- **Reversibility:** Redaction rules are centralized in `AppraisalReviewService.ToDto(..., redactManagerFeedback)` and `Phase3Service.GetCycleCompensationAsync`.

### ADR-014: Role-Targeted Notification Routing & Privacy Rules (Phases 1–4)
- **Decision:** Route notifications strictly to actionable next-step actors while suppressing sensitive or privacy-breaking events:
  - **Goals:** Submitted → `L1 Manager` | Approved/Changes Requested/Unlocked → `Employee`
  - **Reviews:** Self-Review Submitted → `L1 Manager` | L1 Submitted → `L2 Skip-Level Manager` (or `HR/Admin` if no L2) | L2 Submitted → `HR/Admin` (**never** include `L2PrivateNote` text in any notification) | Calibrated → `Employee`
  - **360° Feedback:** Nominations Submitted → `L1 Manager` | Approved → `Peer Reviewer` (**never** notify on Reject; **never** send per-response notifications to protect 360 anonymity)
  - **Compensation:** Recommended → `L2 Manager` | L2 Approved (`PendingAdmin`) → `HR/Admin` | Final `Approved` → `Employee` (percentage decision ready, zero raw CTC)
  - **PIP (Confidential):** Created → `Employee` (+ `HR/Admin` co-sign alert when Manager creates) | Activated → `Employee` + `L1 Manager`
- **Rationale:** Keeps every workflow moving without exposing confidential notes, pending comp negotiations, or peer rater identities.

### ADR-015: Dual-Channel Notifications via MassTransit RabbitMQ + ASP.NET Core SignalR + MailKit
- **Decision:** Upgrade `NotificationService` to an ASP.NET Core web + SignalR host (`NotificationHub` at `/api/notifications/hub`, REST inbox at `/api/notifications/me`), proxied through YARP (`/api/notifications/*`) and Nginx WebSocket upgrade headers (`proxy_http_version 1.1` + `Upgrade`/`Connection`). Every RabbitMQ event consumer (`Goal*Consumer`, `AppraisalNotificationConsumer`) simultaneously pushes a live **SignalR** toast/badge update to the recipient's active browser session AND delivers an HTML email via **MailKit** (`Mailpit` in local Docker).
- **Rationale:** Zero duplicated publishing logic in business services (`AppraisalService` publishes once to RabbitMQ), instant UI reactivity + persistent unread badge + automatic email fallback.
- **Reversibility:** SignalR transport and `MailKit` SMTP are decoupled inside `NotificationService`; removing either leaves `AppraisalService` untouched.

### ADR-016: shadcn/ui Pattern With Radix Primitives and Central Theme Tokens
- **Context:** ADR-010 named `shadcn/ui`, but the shadcn CLI was never run: `components/ui` was hand-written, pages used native `<select>`/`<input>`/`<table>` with ~10 divergent styles, and ~290 hex colours were hard-coded. Hand-written `Modal`/`Drawer`/mobile menu lacked focus trapping, focus return, scroll lock, and accessible names.
- **Decision:** Keep `frontend/src/components/ui` as our shadcn-style component layer (source owned in-repo). Interactive overlays and widgets are built on the same Radix primitives shadcn uses: `@radix-ui/react-select` (`Select`/`FormSelect`), `@radix-ui/react-dialog` (`Modal`, `Sheet`/`Drawer`, mobile navigation), `@radix-ui/react-tabs` (`SegmentedTabs`). Static elements (`Button`, `Card`, `Input`, `Textarea`, `Checkbox`, `Label`, `FormField`, `Table*`, `PageShell`/`Section`/`Stack`) stay plain Tailwind wrappers. All colours come from CSS variables in `src/index.css` exposed as Tailwind tokens; charts use `themeColor()`.
- **Rationale:** Accessibility behaviour (focus management, keyboard navigation, ARIA) is delegated to maintained primitives; one theme file controls every component and chart.
- **Reversibility:** Pages import only `@/components/ui`; a primitive can be swapped inside one file without page changes. The shadcn CLI can be adopted later by pointing `components.json` at the same folder and tokens.

### ADR-017: Cloudflare Access as Production Identity (Supersedes Planned Keycloak/Entra OIDC for the Demo) — built, not deployed; v1 sign-in is ADR-018
- **Context:** ADR-008 planned Entra ID OIDC and the Phase 1 plan mentioned Keycloak; ADR-009 deferred SSO in favour of a development persona switcher. A protected public demo was then required without an in-house IdP or Entra admin approval.
- **Decision (as originally planned; superseded for v1 by ADR-018 — production runs `AuthMode=JwtToken` with one shared password, Cloudflare Access is an optional outer gate):** Production runs `AuthMode=CloudflareAccess`. Cloudflare Access protects the whole hostname; the gateway validates the `Cf-Access-Jwt-Assertion` JWT (HTTPS JWKS signature, issuer, audience, lifetime), then maps the verified email to exactly one active employee via OrgService. Unknown or inactive users get the access-request flow; an Admin approves and assigns role, department, and manager. The persona switcher and `X-Dev-User-Id` remain Development-only. Spoofed identity, secret, and token headers are stripped before proxying.
- **Rationale:** Zero-cost SSO (email OTP or any IdP Cloudflare supports) with roles still owned by our database.
- **Reversibility:** Identity resolution is isolated in the gateway's authentication scheme; Entra ID OIDC can replace it later without downstream service changes.

### ADR-018: Username + One Shared Password Sign-In for v1
- **Context:** The demo exposed a persona switcher, so anyone with the link could act as any user. Stakeholders asked for real sign-in and sign-out with the agreed AndorTech org chart.
- **Decision:** v1 runs `AuthMode=JwtToken` with `Auth:SharedPassword` for all users. `POST /api/auth/login` maps the username to `username@andortech.com` (`Auth:LoginEmailDomain`), compares the password in constant time, returns a generic 401 on failure, and issues a short-lived access token (kept in memory) plus an HttpOnly refresh cookie. The frontend (`PAS_IDENTITY_MODE=password`) shows a sign-in page, restores sessions via `/api/auth/refresh`, retries once on 401, and offers Sign out (`/api/auth/logout`). The switcher endpoint requires authentication in this mode. Seeded roster: Niraj and Prangya Priyadarshini (Admin); Shrikanth Rao and Karunesh Mishra (Manager, L1 = Prangya); Swopna Rani (Manager, L1 = Shrikanth, L2 = Prangya); Rakesh Mandal (Employee, L1 = Swopna, L2 = Shrikanth); Reshma Shaikh (Employee, L1 = Karunesh, L2 = Prangya).
- **Rationale:** Per-user identity for the demo without an IdP; the password lives only in git-ignored `infra/.env`.
- **Decided (2026-12-14, D1):** v1 keeps one shared password for all users. Per-user passwords are not planned for v1. The password must stay out of the repo and docs and be shared privately; rotating it means changing `DEMO_LOGIN_PASSWORD` and restarting the gateway.

### ADR-019: Manager-Raised, Named 360° Feedback (Supersedes ADR-005)
- **Decision:** Only the employee's L1/L2 manager or Admin requests feedback. Answers are named and visible only to them; the employee sees nothing. Self-nomination, L1 approval and the anonymous aggregate are removed, with their tables and data.
- **Rationale:** The manager's v1 appraisal rules.
- **Also:** Admin may act on anyone's record except their own.

### ADR-020: People Master, Cycles and CSV Import First
- **Context:** The offline Excel review form and development plan are filled from the same people data, and the HR mail asked for about 200 employees.
- **Decision:** Admin keeps one People master (employee ID, job title, project or team as department, manager, user type, date of joining, responsibilities). Review cycles have a type (Mid-year or Final-year) and a review period. People can be added one by one or imported from a CSV file (managers listed above their team; bad rows are skipped with a reason, good rows are created). Review Form and Development Plan fill themselves from this data.
- **Reversibility:** Import is additive only; nothing is deleted by it.

### ADR-021: Review Form, Overall Rating and Two-Sided Sign-Off
- **Decision:** The Review Form mirrors the Excel sheet: key responsibilities, goals with manager rating, 9 competencies (admin can rename, add or remove), strengths, areas for improvement, development plan, overall rating, comments. The overall rating is suggested from the score and the manager can change it. The employee signs only after calibration, then the manager signs. The employee sees manager ratings and comments only after calibration (reverses the earlier "never visible" rule).
- **Rationale:** Matches how HR works offline today and removes the second spreadsheet.

### ADR-022: Development Plan (IDP) and Cycle Progress Board
- **Decision:** The Development Plan has career goals, skills assessment, activities, support needed and progress. The employee writes and signs it, then the manager signs it off. Admins and managers get a "Who is waiting on what" board (People Analytics) with seven steps per person and a CSV download. Improvement plans: a manager-created plan needs Admin approval before the employee sees it; the employee acknowledges, and a background sweep acknowledges plans left unanswered for 48 hours.

## 20 Dec 2026 — Changes from the product owner

- A goal plan stays editable until the manager approves it. A goal added after approval stays editable until the manager approves that goal. Approved goals need an approved edit request.
- Calibration uses one calibrated rating from 1 to 5 with a reason. It replaces performance, potential and the 9-box grid. A finalized review cannot be re-rated.
- There is no upper limit on the recommended increment. This replaces the earlier 11% cap.
- A manager can fill their review on the Review Form page as well as on Manager Reviews.

## 20 Dec 2026: design decisions on items without a written requirement (built in the app the same day)

- Keep: send back for reviews, manager review without self-review (with reason), self-ratings visible to the manager, recommend again after a rejected increment, 360 feedback on Manager Reviews and Calibration, waiting list with download, calibration history.
- Goals: start and end date; record the date the employee marks done and the date the manager closes. No late-goal permission. 0 to 50 goals per person.
- Improvement plans: steps with their own start and end dates instead of 30/60/90; Admin approval stays.
- Remove: evidence links, goal plan unlock, access requests. Add a notifications list.
- Skills are not a separate page: they move into the Development Plan, section 2 (Skills assessment).
- Tabs are the nine requirement topics plus one Admin tab (Admin sees 10). Team goals sit inside Goal Setting, the review form inside Self-Appraisal and Manager Reviews, the development plan inside Competency Assessment.

- 20 Dec 2026: Admin sets the increment budget (average % per person) on each review cycle; the HR Dashboard shows how much of it is used (replaces the fixed 8% in code).
- 20 Dec 2026: the manager can send the development plan back to the employee with a reason; the employee edits and signs again.
