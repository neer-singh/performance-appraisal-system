# Implementation Handoff — Phases 1–4

## Status
- Phase 1 goal setting, org snapshots, gateway, and goals analytics are implemented.
- Phase 2 self-appraisal, competency ratings, L1/L2 reviews, private L2 notes, scoring, and review state transitions are implemented.
- Phase 3 360 nominations/approval/responses, threshold-gated anonymous aggregates, calibration sessions/adjustments/audit, and percentage-only compensation approvals are implemented.
- Phase 4 confidential PIPs (30/60/90-day milestones, employee acknowledgement, separate HR/Admin co-sign, check-ins, audited transitions) and scoped SciPy people analytics are implemented.
- Frontend live workflows are connected for self/manager reviews, 360 feedback, calibration, compensation, PIPs, and analytics. Preview data is isolated to preview mode.

- Public demo auth: Cloudflare Access JWT validation + email→employee mapping; self-service access requests with Admin approval (role, department, manager).
- Transactional outbox (MassTransit EF Core, Postgres) for AppraisalService events.
- Shared UI library (`components/ui`, Radix primitives), CSS-variable theme tokens, layout shells; no native form/table elements or hex colours in pages.

## Verification (2026-12-14, HEAD `55b043a`)
- .NET: 127 tests, Coverlet 85% line/branch/method gates pass in all four projects (run in the .NET 10 SDK container; WDAC blocks local test DLLs).
- Frontend: 70 Jest tests, 85% coverage gates, lint/format/typecheck/build, `npm audit` 0.
- Python: 23 tests, 100% coverage.
- Live Compose stack: outbox → RabbitMQ → Mailpit delivery and Postgres email lookup verified.
- GitHub Actions: workflow registered and active but 0 runs ever; Actions is most likely disabled in repo Settings → Actions → General (user to enable).

## Synced Integrations
- **GitHub:** `feat/phase1-foundation-and-goals` pushed through `55b043a`; `develop` and the phase/infra tracking branches fast-forwarded to it; `main` untouched.
- **Confluence (`PAS`):** **Synced 2026-12-14** with repo `55b043a` via the Atlassian MCP: 11 pages updated in place (Home, Roadmap, ADRs, RBAC/SSO, Microservices, Database, Component Tokens, People & Cycles, Docker Runbook, Testing, Audit Log) and new page `Access Requests & Onboarding` (id `131104769`) under 05 Feature Specs. Source: `docs/CONFLUENCE_SYNC_2026-12-14.md`. Atlassian MCP uses the deprecated V1 endpoint (removed 2027-03-01); move to `https://mcp.atlassian.com/v2/mcp`.
- **Diagrams:** 11 Mermaid diagrams in `docs/diagrams/` (`.mmd` source + PNG), embedded in 14 Confluence pages via raw.githubusercontent.com URLs on the feature branch. To change one: edit the `.mmd`, re-render the PNG (Mermaid in Chrome via playwright-core), commit; Confluence picks up the new PNG.
- **Google Stitch:** not editable from Claude Code (no connector); gaps recorded in `design/stitch/SYNC_STATUS.md`. 20 screens + 7 access-request/dropdown screens (2026-12-11) at `https://stitch.google.com/projects/18380257087496049862`.

## Next Steps
1. Decide: wire the frontend to the `/api/auth/*` session layer (logout, idle timeout) or remove it.
2. Keep Confluence `PAS` in sync after each pushed milestone (Home page has an info panel: edit it as HTML, not markdown).
3. Add Postgres-backed integration tests (Testcontainers) to CI.
4. Route-level code splitting (main bundle 671 kB).
- Stitch backlog: collapsible KRA accordion, Lock Calibration, analytics Export Report; update Stitch with app-only screens (see `design/stitch/SYNC_STATUS.md`).
5. Free demo: `docker compose -f infra/docker-compose.yml -f infra/docker-compose.demo.yml up -d`; URL from `docker logs pas-quick-tunnel` (changes on restart).
6. Production deploy: Cloudflare Tunnel + Access app (needs a domain), `.env.public` secrets, self-hosted runner; merge to `main` triggers the gated deploy job.

## Remaining Constraints
- No approved demographic-data source exists, so promotion-equity analysis is intentionally not computed.
- Compensation analytics are increment-percent-points, not salary-weighted, because raw salary/CTC data is not stored.
- Do not send email or push to `main` without explicit approval.
