# Confluence `PAS` Sync Pack — changes since 2026-12-11

Space: `Performance Appraisal System` (`PAS`) — https://andortech.atlassian.net/wiki/spaces/PAS/overview
Source of truth: branch `feat/phase1-foundation-and-goals` at `46d2580` (GitHub: `neer-singh/performance-appraisal-system`).
Last Confluence sync: 2026-12-11 (31 pages, Antigravity). Everything below is new or changed since then.

Apply section by section. Each item names the pillar, what to change, and the repo file that holds the full text.

---

## 1. Vision & Roadmap

**Update the roadmap/status page** (source: `docs/MASTER_PLAN.md` §1 and §5)
- Phases 1–4: implemented and verified.
- New since last sync:
  - Public demo authentication via Cloudflare Access (see ADR-017).
  - Self-service access requests: a signed-in user without an employee record requests a role; an Admin approves and assigns role, department and manager.
  - Transactional outbox for appraisal events.
  - Shared UI library and central theme.
- Status: all quality gates green; **not yet deployed** (needs Cloudflare Tunnel + Access app, `.env.public` secrets, self-hosted runner).
- Open decision: wire the frontend to the gateway session layer (logout, idle timeout) or remove that layer.

## 2. Benchmark & Decisions

**Add two ADR pages** (source: `docs/DECISION_LOG.md`)
- **ADR-016 — shadcn/ui pattern with Radix primitives and central theme tokens.** ADR-010 named shadcn/ui but it was never installed; components were hand-written and pages used native controls. Decision: `frontend/src/components/ui` is our shadcn-style layer; interactive widgets wrap Radix (`Select`, `Dialog`/`Sheet`, `Tabs`); static elements stay Tailwind wrappers; all colours come from CSS variables in `src/index.css`.
- **ADR-017 — Cloudflare Access as production identity.** Supersedes the planned Keycloak/Entra OIDC for the demo. Gateway validates the Access JWT (signature via HTTPS JWKS, issuer, audience, lifetime) and maps the verified email to exactly one active employee; unknown users get the access-request flow. Dev persona switcher stays Development-only.

**Update the ADR index** to list ADR-016 and ADR-017; mark ADR-010 as "clarified by ADR-016" and ADR-008/009 auth plans as "superseded for the demo by ADR-017".

## 3. Architecture & Security

**Update the architecture page** (source: `docs/ARCHITECTURE.md`, `README.md`)
- Gateway auth modes: `CloudflareAccess` (production), `HardcodedSwitcher` (Development only). Spoofed identity/secret/token headers are stripped before proxying.
- Transactional outbox: AppraisalService uses the MassTransit EF Core bus outbox on Postgres. Events are written in the same transaction as the state change, then delivered to RabbitMQ by a background service (at-least-once). Tables `InboxState`, `OutboxState`, `OutboxMessage` are created additively on existing databases.
- Public deployment topology: Cloudflare Tunnel → frontend (Nginx) → gateway; app, database and broker ports bound to loopback; separate Compose project and volume (`infra/docker-compose.public.yml`).

**Add a security note — fixed defects**
- OrgService queries used `string.Equals(..., StringComparison)` inside EF queries, which Postgres cannot translate; Cloudflare login, access requests, employee creation and pending-session promotion would have thrown in production. Fixed with `lower()`/`upper()` comparisons against normalised values; regression test added.
- Gateway: empty name claims now fall back to the email address.

## 4. Design System & UX

**Update the design-system page** (source: `docs/DESIGN_SYSTEM.md` §1)
- Replace the old slate palette table with the theme token table (`background`, `foreground`, `primary` #E9292D, `secondary` #4338CA, `muted`, `accent`, `border`, `sidebar`, chart tokens, …). Single source: `:root` in `frontend/src/index.css`; charts use `themeColor()`.
- Neutral greys: `zinc` only.

**Add a "UI component library" page** (source: `docs/CODING_STANDARDS.md` §5 Frontend Styling)
- Components:
  - Form: `Select`/`FormSelect` (Radix), `Input`, `Textarea`, `Checkbox`, `Label`, `FormField`.
  - Data and surfaces: `Table*`, `Card`, `Section`, `PageShell`, `Stack`, `FormGrid`, `FormActions`.
  - Overlays and tabs: `Modal`, `Sheet`/`Drawer` (Radix Dialog), `SegmentedTabs` (Radix Tabs).
- Button variants: `primary`, `secondary`, `success`, `success-soft`, `warning`, `amber`, `danger`, `danger-ghost`, `link`, `ghost`, `inverse`, `cobalt`; sizes `sm`, `default`, `lg`, `icon`.
- Typography utilities (`@apply`): `text-eyebrow`, `text-caption`, `text-metric`.
- Rules:
  - No native form or table elements in pages.
  - No hex colours.
  - `className` on components is for layout only.
  - `gap-*`, not `space-y-*`, on flex containers.

**Link the Stitch screens** for the access-request flow and the custom dropdown (7 screens added 2026-12-11 in project `18380257087496049862`).

## 5. Feature Specs

**Add / update "Access & Onboarding"**
1. A user signs in through Cloudflare Access.
2. If no active employee matches their verified email, they see the access-request screen.
3. They submit the role they need and a reason.
4. An Admin approves (assigning role, department and L1 manager; every Employee needs a manager) or denies, with a note.
5. On approval, their next session refresh promotes them to the employee identity.

**Update the notifications spec:** events now go through the transactional outbox (no event is lost if RabbitMQ is briefly down).

## 6. Engineering & QA

**Update the quality/CI page** (source: `.github/workflows/ci.yml`, `docs/MASTER_PLAN.md` §5)
| Area | Gate | Result (2026-12-14) |
|---|---|---|
| .NET | `dotnet format` + style (info), Release build, Coverlet 85% line/branch/method per project | 127 tests; Gateway 95.5/88.8/100, Org 95.8/87.4/99.5, Appraisal 94.4/85.2/95.4, Notification 96.7/86.7/100 |
| Frontend | ESLint, Prettier, `tsc`, Jest 85% gates, build, `npm audit` | 66 tests; 94.2/85.9/88.6/95.0; 0 vulnerabilities |
| Python | pytest + coverage | 23 tests; 100% |
| Security | Gitleaks, Semgrep, Trivy | configured |

- CI fixes:
  - `.gitattributes` pins C# files to CRLF, as `dotnet format` requires on Linux.
  - Coverlet `ThresholdType` commas are escaped (`%2c`); before this, the coverage gate never ran.
- Live stack smoke test passed: goal submit → outbox → RabbitMQ → NotificationService → email to the L1 manager.
- Known gaps:
  - Backend tests use EF in-memory. Add Postgres Testcontainers tests.
  - The main JS bundle is 671 kB. Add route-level code splitting.

**Update coding standards page** from `docs/CODING_STANDARDS.md` (new frontend styling and Button/Card/typography rules).
