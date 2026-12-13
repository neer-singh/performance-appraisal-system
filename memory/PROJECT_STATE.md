# Project State & Continuity Memory

**Repository:** `C:\Users\pc\.copilot_backup\repos\performance-appraisal-system`
**Active Branch:** `feat/phase1-foundation-and-goals` (never push to `main`; the user explicitly requested publishing this feature work to GitHub)
**Current Phase:** Phases 1–4 implemented; public-demo auth (Cloudflare Access), access-request flow, transactional outbox, shared UI library and theme tokens done and pushed (2026-12-14). Free public demo live from this PC via Cloudflare Quick Tunnel (random `*.trycloudflare.com` URL, nginx password gate in git-ignored `infra/demo-auth/`); the Cloudflare Access production deploy is still pending (needs a domain). Confluence `PAS` synced with repo `55b043a` on 2026-12-14 via the Atlassian MCP (V1 endpoint, deprecated 2027-03-01). Promotion-equity analytics still need an approved demographic-data source.

---

## 1. Hardcoded 5 Users & Hierarchy (`OrgService` + `AppraisalService`)

3-role RBAC (`Admin`, `Manager`, `Employee`) where Kavita (`Manager`) reports to Niraj (`Manager`):

| Role | Name | Code | Email | Reports To (L1) | Skip-Level (L2) | GUID |
|---|---|---|---|---|---|---|
| `Admin` | Prangya Mishra | `EMP-001` | `prangya@andortech.com` | Top Level (`null`) | `null` | `22222222-2222-2222-2222-222222222201` |
| `Manager` (Eng) | Niraj Singh | `EMP-002` | `niraj@andortech.com` | Top Level (`null`) | `null` | `22222222-2222-2222-2222-222222222202` |
| `Manager` (Eng, **under Niraj**) | Kavita Rao (`Approved`) | `EMP-003` | `kavita@andortech.com` | Niraj (`...202`) | `null` | `22222222-2222-2222-2222-222222222203` |
| `Employee` (Eng) | Aarav Mehta (`Draft 80%` in seed; local Docker DB now `Submitted` after 2026-12-14 smoke test) | `EMP-004` | `aarav@andortech.com` | Kavita (`...203`) | Niraj (`...202`) | `22222222-2222-2222-2222-222222222204` |
| `Employee` (Eng) | Priya Nair (`Submitted`) | `EMP-005` | `priya@andortech.com` | Kavita (`...203`) | Niraj (`...202`) | `22222222-2222-2222-2222-222222222205` |

- **Active Cycle (`FY 2026-27 Annual Appraisal`):** `33333333-3333-3333-3333-333333333301`
- **Pluggable Auth Seam:** `gateway/ApiGateway/Security/PluggableIdentityHandler.cs` (`IUserIdentityResolver` -> `HeaderUserIdentityResolver`), so SSO / Magic Link / Passkeys can be swapped in cleanly later. `gateway/ApiGateway/appsettings.Development.json` explicitly scopes `/api/org/users-switcher` (`org-users-route`) to `Anonymous` in `Development` only so first-time browsers bootstrap the live 5-user switcher without falling back to UI Preview Mode, while `Production` (`appsettings.json`) keeps `"AuthenticatedUser"`.
- **Note on Existing Docker DB Volume:** Because `OrgSeedData` seeds on database init + removes legacy users when running against an existing Postgres volume, check `OrgSeedData.cs` / reset volume (`docker compose -f infra/docker-compose.yml down -v`) if switching from old 10-user DB state.

---

## 2. Verified Windows Host Constraints & Container Verification Status
1. **Windows Smart App Control / WDAC:** Blocks unsigned local `.dll`, `.pyd`, and `.node` binaries on the host (`0x800711C7`).
   - **Frontend solution:** Uses `@rollup/wasm-node` (`overrides.rollup` in `frontend/package.json`) and pure-JS `tailwindcss@^3.4.17` (`postcss` + `autoprefixer`) — runs `tsc`, `eslint`, `prettier`, `jest` (`ts-jest`), and `vite build` natively on Windows with zero `.node` files.
   - **Verification (2026-12-14, HEAD `3bb6536`):** .NET CI sequence run in `mcr.microsoft.com/dotnet/sdk:10.0` (local `dotnet test` is blocked by WDAC): `dotnet format` + style (`--severity info`) clean, Release build 0 warnings, **127 tests** pass with Coverlet 85% line/branch/method gates met per project (Gateway 95.5/88.8/100, Org 95.8/87.4/99.5, Appraisal 94.4/85.2/95.4, Notification 96.7/86.7/100). Frontend: ESLint, Prettier, `tsc`, **66 Jest tests** (94.2/85.9/88.6/95.0 coverage, 85% gates), `vite build`, `npm audit` 0 vulnerabilities. Python AnalyticsService: 23 pytest, 100% coverage.
   - **Live stack smoke test (2026-12-14):** rebuilt the 9-container Compose stack on the existing `infra_pgdata` volume; outbox tables were added in place; goal submit → `OutboxMessage` → RabbitMQ → NotificationService → Mailpit email to the L1 manager verified; mixed-case email lookup verified on real Postgres.
2. **PowerShell on Windows:** Use `npm.cmd` (not `npm.ps1` due to script execution policy) and `-p:UseSharedCompilation=false --disable-build-servers -m:1` if building `.NET` on host inside sandbox.
3. **EF Core <-> Python Column Names:** `OrgService` & `AppraisalService` use EF Core default PascalCase column names inside snake_case tables (`cycle_employee_snapshots`, `goal_plans`, `kras`) — `AnalyticsService` SQL queries must keep double-quoted `"CycleId"`, `"EmployeeId"`, `"DepartmentName"`, etc.

---

## 2a. Current Architecture Facts (added 2026-12-14)
- **Auth:** `AuthMode=CloudflareAccess` in production (ADR-017): gateway validates `Cf-Access-Jwt-Assertion`/`CF_Authorization`, maps verified email to one active employee; unknown users get the access-request flow. Development uses `HardcodedSwitcher` + `X-Dev-User-Id`.
- **Open decision:** the gateway/Org session-token layer (`/api/auth/*`: access JWT, rotating refresh cookie, idle/absolute timeout, logout/revocation) is implemented and tested but **not used by the frontend**; user must choose to wire it in (adds logout + idle timeout) or remove it.
- **Events:** AppraisalService uses the MassTransit EF Core bus outbox (Postgres); publish happens before `SaveChanges`. Tests use the in-memory bus/DB, which cannot catch Postgres translation issues: avoid `string.Equals(..., StringComparison)` in EF queries (use `ToLower()` against normalised values).
- **UI (ADR-016):** all UI from `frontend/src/components/ui` (shadcn pattern; Radix Select/Dialog/Tabs); colours only from CSS-variable tokens in `src/index.css` (`themeColor()` for charts); Button variants instead of className restyling; `Card`/`Section`/`PageShell`; `@apply` utilities `text-eyebrow`/`text-caption`/`text-metric`.
- **Line endings:** `.gitattributes` pins `*.cs`/`*.csproj`/`*.sln` to CRLF (required by `.editorconfig` + `dotnet format` in Linux CI).

## 3. Execution & Testing Rule (User Preference)
- Run targeted tests/builds when the user requests completion/verification or when the task requires it; do not run Docker commands or start the runtime stack without explicit need/approval.
- Never send email as part of this project work unless the user specifically asks.

## 4. Standard Verification Commands (Run Only When User Asks)
```powershell
# .NET 10 unit + integration tests
# (copy the tree into the container to avoid host bin/obj; CI-equivalent coverage gate)
docker run --rm -v "${PWD}:/src:ro" mcr.microsoft.com/dotnet/sdk:10.0 bash -c "mkdir /w && cd /src && tar cf - --exclude=node_modules --exclude=bin --exclude=obj --exclude=.git . | (cd /w && tar xf -) && cd /w && dotnet test PerformanceAppraisal.sln -c Release -p:CollectCoverage=true -p:Threshold=85 -p:ThresholdType=line%2cbranch%2cmethod -p:ThresholdStat=total"

# Python AnalyticsService tests
docker compose -f infra/docker-compose.yml run --rm --no-deps -v "${PWD}/services/AnalyticsService/tests:/app/tests:ro" analytics-service python -m pytest tests -v

# Frontend checks
Set-Location frontend; npm.cmd run lint; npm.cmd run format:check; npm.cmd run typecheck; npm.cmd test; npm.cmd run build; npm.cmd audit

# Full Runtime Stack
docker compose -f infra/docker-compose.yml up --build -d
```
