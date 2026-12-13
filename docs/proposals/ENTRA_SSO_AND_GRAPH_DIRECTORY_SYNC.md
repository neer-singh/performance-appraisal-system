# v2 Plan: Microsoft Sign-in (Entra SSO) and Employee Directory Sync (Microsoft Graph / Teams)

> **Release scope:** this is **v2**, not part of v1. v1 uses Cloudflare Access login and a directory managed in the Admin Portal with access requests. Backend groundwork for v2 is in the code (commit `10900aa`) but is switched off by default and is not a v1 feature.

**Status:** v2 — awaiting IT and HR decisions · **Date:** 2026-12-14 · **Related:** ADR-008, ADR-009, ADR-017, Leadership sheet Q1, Q4–Q7, Q10

## 1. Summary

AndorTech already runs Microsoft 365, so every employee already has an Entra ID account with a name, job title, department and manager. This proposal:

1. **Signs people in with their Microsoft account** (single sign-on, MFA from the company's existing policies), replacing the demo login.
2. **Fills the employee directory and reporting hierarchy from Microsoft Graph**, so HR no longer types people, managers and leavers into PeoplePulse by hand.

Both use the existing licence; no new paid service is required for the full ~200-person rollout.

![Target design](../diagrams/12-entra-sso-graph-sync.png)

## 2. Current state (checked in code, 2026-12-14)

| Area | Today | Gap for this proposal |
| --- | --- | --- |
| Login | Gateway modes `HardcodedSwitcher` (dev), `JwtToken` (dev), `CloudflareAccess` (production) in `gateway/ApiGateway/Program.cs` | Add an Entra mode beside them; the user lookup stays swappable (ADR-008) |
| Identity match | Verified **email** → exactly one active employee | Emails change (marriage, rebrand). Match on the permanent Entra object ID instead |
| Employee record | `EmployeeCode, FullName, Email, Designation, DepartmentId, L1ManagerId, L2ManagerId, Role, IsActive, JoinedAtUtc` | No Entra object ID, no "who owns this record" source, no last-synced time |
| Hierarchy | L1 **and** L2 stored on each employee | Graph only gives the direct manager; the sync must derive L2 (manager's manager) |
| New users | Self-service access requests, Admin approves | Mostly unnecessary once everyone is synced; keep for contractors without M365 |
| Cycle snapshots | Hierarchy frozen when a cycle activates (ADR-003) | Already protects running appraisals from mid-cycle directory changes |

## 3. Sign-in options

| Option | How it works | Cost at ~200 users | Effort | Recommendation |
| --- | --- | --- | --- | --- |
| **A. Cloudflare Access with Entra as its login provider** | Users click "Sign in with Microsoft" on the Cloudflare page; our existing Cloudflare code keeps working | Free plan covers **50 users**; beyond that, a paid Zero Trust plan per user | Very low | **Pilot only** (≤ 50 users) |
| **B. Direct Entra sign-in in the app** | The SPA signs in with Microsoft (MSAL, PKCE); the gateway validates Entra tokens (issuer, audience, tenant ID, expiry) | Free (custom-app SSO is included in Entra ID; Conditional Access uses the existing P1) | Medium: new gateway mode + frontend login | **Production** |
| C. Keep Cloudflare one-time email PIN | No Microsoft link | Same 50-user limit | None | Not recommended |

**Recommendation:** B for production. A is an optional quick pilot if a stable URL exists before B is built.

Both A and B need a **stable web address** registered with Microsoft (for example `peoplepulse.andortech.com`). The free trycloudflare demo link changes on every restart, so it cannot be registered.

## 4. Directory sync design

**Source:** Microsoft Graph, application permission, OrgService background job (nightly) plus an Admin **Sync now** button.

| PeoplePulse field | Graph source | Notes |
| --- | --- | --- |
| `EntraObjectId` (new) | `id` | Permanent key for matching and sign-in |
| `FullName` | `displayName` | |
| `Email` | `mail`, else `userPrincipalName` | Lower-cased |
| `EmployeeCode` | `employeeId` | Must be populated in Entra; otherwise keep the existing code |
| `Designation` | `jobTitle` | |
| `Department` | `department` | Department created if new (name match) |
| `L1ManagerId` | `manager` (`$expand=manager($select=id)`) | |
| `L2ManagerId` | Derived: manager of the L1 manager | Computed after all users load |
| `IsActive` | `accountEnabled` | Disabled or deleted in Entra → deactivated, never deleted (audit history stays) |
| `Role` | Entra security groups (if HR chooses) **or** Admin Portal | Default proposal: Admin group from Entra, Manager inferred from having direct reports, everyone else Employee; Admin Portal can override |

**Rules**

- **Scope:** only accounts in an agreed group (for example "PeoplePulse Users") or with an `@andortech.com` mail; shared mailboxes and service accounts are excluded.
- **First run is a dry run:** a report of new, changed, deactivated and **missing-manager** people. Nothing is written until an Admin approves.
- **Matching on first run:** by email, then the Entra object ID is stored and used from then on.
- **Ownership:** synced fields are read-only in the Admin Portal (edit in Entra instead); role and PeoplePulse-only settings stay editable.
- **Active cycles:** changes update the live directory; running appraisals keep their frozen snapshot.
- **Incremental:** `GET /users/delta` after the first full load, so nightly runs are small.
- **Audit:** every sync run is logged (who triggered it, counts, errors); every changed employee gets an audit entry.

## 5. Data model changes

- `employees`: add `entra_object_id` (unique, nullable for manual/contractor records), `directory_source` (`Manual` | `Entra`), `last_synced_at_utc`.
- New `directory_sync_runs`: id, started/finished, triggered by, mode (`DryRun` | `Apply`), counts (created, updated, deactivated, skipped), error summary.
- Added the same way as the outbox tables (additive, safe on existing databases).

## 6. Security and privacy

- **Least privilege:** `User.Read.All` (application) for the sync; `GroupMember.Read.All` only if roles come from groups. Sign-in uses only `openid profile email`.
- **Secrets:** client certificate preferred over a client secret; stored in `.env.public` / GitHub `production` environment, never in Git; rotation date recorded.
- **Data minimisation:** only the fields in section 4 are stored; no photos, phone numbers, addresses or salary data.
- **Approvals:** HR/Leadership confirm that PeoplePulse may hold the directory (Leadership sheet Q1); IT grants admin consent.
- **Tokens:** the gateway checks issuer, audience, **tenant ID** (single tenant only) and lifetime, then maps the Entra object ID to one active employee; roles still come from our database, never from the client.

## 7. What we need — checklist

**From IT (Entra admin)**

- [ ] App registration in the AndorTech tenant → **Tenant ID**, **Client ID**
- [ ] **Admin consent** for `User.Read.All` (and `GroupMember.Read.All` if group-based roles)
- [ ] Client certificate (or secret) for the sync job
- [ ] A **stable hostname** (for example `peoplepulse.andortech.com`) and its redirect URI registered on the app
- [ ] Optional: security groups "PeoplePulse Users" and "PeoplePulse Admins"
- [ ] Confirmation that **`manager`, `department`, `jobTitle` and `employeeId` are maintained in Entra** (data-quality check)
- [ ] Conditional Access / MFA policy for the app (Leadership Q7)

**From HR / Leadership**

- [ ] Directory owner: Entra (sync) vs. manual (Q1)
- [ ] Roles from Entra groups vs. Admin Portal (Q6)
- [ ] Contractors and interns without M365 accounts (Q5) → keep access requests for them
- [ ] Internal-only vs. public URL (Q10)

**From us (engineering)**

- [ ] Read-only **data-quality report** against the real tenant (counts, missing managers, missing employee IDs)
- [ ] Schema changes and sync job with dry-run, behind a feature flag
- [ ] Entra sign-in mode in the gateway + "Sign in with Microsoft" in the frontend
- [ ] Tests with a fake Graph server (no tenant needed), keeping the 85% coverage gates
- [ ] Runbook, ADR-018 and Confluence updates

## 8. Delivery plan

| Step | What | Needs IT? | Done when |
| --- | --- | --- | --- |
| 0 | Approve this proposal; answer Q1, Q5, Q6, Q10 | — | Decisions recorded on the Leadership sheet |
| 1 | Build sync job, schema, dry-run report and Entra sign-in mode against a fake Graph/Entra | No | Tests pass, 85% gates green, feature flag off |
| 2 | IT creates the app registration and consent | Yes | Tenant ID, Client ID, certificate stored as secrets |
| 3 | Data-quality report on the real tenant (read-only) | Yes | HR reviews missing managers / IDs and fixes them in Entra |
| 4 | Dry-run sync, HR reviews the diff, then first Apply | Yes | Directory matches Entra; demo seed users retired |
| 5 | Enable Microsoft sign-in on the stable hostname; pilot with a small group | Yes | Pilot users sign in with MFA and see correct roles |
| 6 | Roll out to everyone; nightly sync on; manual hierarchy edits locked for synced users | — | Access requests used only for non-M365 people |

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| Entra data is incomplete (no manager, empty department) | Step 3 report; missing-manager list blocks Apply until HR fixes or overrides |
| IT consent is delayed (the reason for ADR-017) | Steps 1 and the fake-Graph tests need no tenant; demo keeps running meanwhile |
| A reorg mid-cycle | Cycle snapshots keep running appraisals stable |
| Over-broad permission | Application permission scoped to read only; group scoping; consent reviewed by IT |
| Sign-in outage | Admin break-glass account documented; access-request path still works for non-synced users |
