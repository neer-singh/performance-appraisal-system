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

### ADR-005: Hard Minimum Threshold (`>= 3`) for 360° Anonymity
- **Decision:** Enforce a backend minimum of 3 submitted responses per anonymous rater pool before exposing peer/upward ratings or comments to the employee.
- **Rationale:** Prevents de-anonymization in small teams and matches Lattice/Culture Amp/Leapsome safety norms.
- **Trade-off:** Employees with `< 3` peer responses won't see disaggregated peer feedback until thresholds are met.
- **Reversibility:** `min_360_respondents` is stored as a cycle configuration setting (`default = 3`).

### ADR-006: `DECIMAL(5,2)` 100.00% Goal Weightage Guard
- **Decision:** Store KRA weightages as `DECIMAL(5,2)` (`numeric(5,2)`) and enforce `SUM(weightage) == 100.00m` on `Submit` (while allowing partial weights in `Draft`).
- **Rationale:** Prevents IEEE-754 floating-point drift (e.g. `33.33 + 33.33 + 33.34`) while letting employees save work-in-progress drafts freely.
- **Trade-off:** Employees must allocate exact 100% before submitting for L1 approval.
- **Reversibility:** Cycle policy can add `allow_custom_weightage_sum` or auto-normalize weights if HR chooses later.

### ADR-007: Dev-Only Persona Switcher Behind Strict Environment Guard
- **Decision:** Provide `DevAuth:Enabled` + `X-Dev-User-Id` header ONLY when `ASPNETCORE_ENVIRONMENT=Development` and explicitly enabled, alongside full Keycloak OIDC JWT validation.
- **Rationale:** Enables zero-friction local QA across Employee, L1, L2, and HR personas without compromising production OIDC security.
- **Trade-off:** Must remain strictly disabled in staging/production (enforced in code: throws on startup if `DevAuth:Enabled` in Production).
- **Reversibility:** Disable via `DevAuth__Enabled=false` env var.

### ADR-008: Zero-Cost AndorTech-Only SSO via Microsoft 365 Business Basic (Entra ID Free)
- **Decision:** Standardize on **Microsoft Entra ID Free Single-Tenant OIDC PKCE** (included at `$0` extra cost with AndorTech's existing Microsoft 365 Business Basic license), enforced by `CompanyDomainMiddleware` (`@andortech.com` email domain + optional `tid` tenant allowlist), with Keycloak retained as local dev/self-hosted OIDC fallback.
- **Rationale:** Delivers seamless passwordless Microsoft 365 sign-in for ~200 `@andortech.com` employees while Microsoft itself blocks external/personal accounts at the tenant boundary.
- **Trade-off:** Conditional Access and automated SCIM sync are not included on Entra ID Free (not required for ~200 employees; `OrgService` manages internal reporting trees).
- **Reversibility:** Toggle `VITE_SSO_PROVIDER=keycloak` and `OIDC_AUTHORITY` to switch to self-hosted Keycloak or any OIDC IdP at any time.
