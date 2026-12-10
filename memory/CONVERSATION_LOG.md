# Conversation & Decision Log

- **2026-12-10:** Initialized ~200-employee Performance Appraisal System on `feat/phase1-foundation-and-goals`.
- **2026-12-10:** Completed Stage 1 SaaS Benchmark Research across 9 features + open-source HRMS (Frappe HR, Horilla, OrangeHRM). All business policies documented as **Proposed Default — Reversible** in `docs/SAAS_BENCHMARK_RESEARCH.md`, `docs/DECISION_LOG.md`, and `docs/PRANGYA_HR_MEETING_SHEET.md`.
- **2026-12-10:** Completed Stage 2 Docs (`MASTER_PLAN.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `UX_WIREFRAMES.md`).
- **2026-12-10:** Implemented Phase 1 end-to-end (`ApiGateway`, `OrgService`, `AppraisalService`, `NotificationService`, Python `AnalyticsService`, `shared/Contracts`, React Frontend, `infra/docker-compose.yml`, `.github/workflows/ci.yml`).
- **2026-12-10:** Mitigated Windows WDAC `.node` binary block in Frontend by adopting `@rollup/wasm-node` + Tailwind CSS v3 pure-JS pipeline; frontend `typecheck`, `vitest`, and `vite build` passed.
- **2026-12-10:** User opened Docker Desktop and requested a dedicated `memory/` directory for all carry-forward memory files. Created `memory/`.
- **2026-12-10:** Executed full Docker verification loop:
  - Fixed EF Core child-collection replacement (`ValueGeneratedNever()` + explicit `db.Kras.Add`/`db.Kpis.Add`), Minimal API `Results.Json` 401/403 responses, YARP `/api/org/dev-users` route `Order: -1`, `.dockerignore` build isolation, and downgraded `FluentAssertions` to `7.0.0` (Apache 2.0).
  - Verified `.NET 10` tests (8/8 passed in `mcr.microsoft.com/dotnet/sdk:10.0`), Python `AnalyticsService` `pytest` (5/5 passed in container), Frontend `tsc`/`vitest` (2/2 passed)/`vite build`, and live 9-container Docker Compose stack + Gateway + Postgres + RabbitMQ + Mailpit email delivery + Python analytics smoke tests.
- **2026-12-10:** Implemented Andotech-Only Company SSO (`CompanyDomainMiddleware` enforcing `@andotech.com` / `@andortech.com`, Keycloak `andotech-realm.json` with Google Workspace `hd` template, React PKCE SSO flow + domain-restricted UI), generated Figma-importable SVG artboards + Design Tokens JSON (`design/figma/`), and configured global Figma & Google Stitch MCP in `~/.gemini/config/mcp_config.json`.
