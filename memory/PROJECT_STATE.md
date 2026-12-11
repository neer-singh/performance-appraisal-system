# Project State & Continuity Memory

**Repository:** `C:\Users\pc\.copilot_backup\repos\performance-appraisal-system`
**Active Branch:** `feat/phase1-foundation-and-goals` (never push to `main`; the user explicitly requested publishing this feature work to GitHub)
**Current Phase:** Phases 1–4 implemented locally. External Confluence/Stitch writes are unavailable in this CLI session; promotion-equity analytics need an approved demographic-data source.

---

## 1. Hardcoded 5 Users & Hierarchy (`OrgService` + `AppraisalService`)

3-role RBAC (`Admin`, `Manager`, `Employee`) where Kavita (`Manager`) reports to Niraj (`Manager`):

| Role | Name | Code | Email | Reports To (L1) | Skip-Level (L2) | GUID |
|---|---|---|---|---|---|---|
| `Admin` | Prangya Mishra | `EMP-001` | `prangya@andortech.com` | Top Level (`null`) | `null` | `22222222-2222-2222-2222-222222222201` |
| `Manager` (Eng) | Niraj Singh | `EMP-002` | `niraj@andortech.com` | Top Level (`null`) | `null` | `22222222-2222-2222-2222-222222222202` |
| `Manager` (Eng, **under Niraj**) | Kavita Rao (`Approved`) | `EMP-003` | `kavita@andortech.com` | Niraj (`...202`) | `null` | `22222222-2222-2222-2222-222222222203` |
| `Employee` (Eng) | Aarav Mehta (`Draft 80%`) | `EMP-004` | `aarav@andortech.com` | Kavita (`...203`) | Niraj (`...202`) | `22222222-2222-2222-2222-222222222204` |
| `Employee` (Eng) | Priya Nair (`Submitted`) | `EMP-005` | `priya@andortech.com` | Kavita (`...203`) | Niraj (`...202`) | `22222222-2222-2222-2222-222222222205` |

- **Active Cycle (`FY 2026-27 Annual Appraisal`):** `33333333-3333-3333-3333-333333333301`
- **Pluggable Auth Seam:** `gateway/ApiGateway/Security/PluggableIdentityHandler.cs` (`IUserIdentityResolver` -> `HeaderUserIdentityResolver`), so SSO / Magic Link / Passkeys can be swapped in cleanly later. `gateway/ApiGateway/appsettings.Development.json` explicitly scopes `/api/org/users-switcher` (`org-users-route`) to `Anonymous` in `Development` only so first-time browsers bootstrap the live 5-user switcher without falling back to UI Preview Mode, while `Production` (`appsettings.json`) keeps `"AuthenticatedUser"`.
- **Note on Existing Docker DB Volume:** Because `OrgSeedData` seeds on database init + removes legacy users when running against an existing Postgres volume, check `OrgSeedData.cs` / reset volume (`docker compose -f infra/docker-compose.yml down -v`) if switching from old 10-user DB state.

---

## 2. Verified Windows Host Constraints & Container Verification Status
1. **Windows Smart App Control / WDAC:** Blocks unsigned local `.dll`, `.pyd`, and `.node` binaries on the host (`0x800711C7`).
   - **Frontend solution:** Uses `@rollup/wasm-node` (`overrides.rollup` in `frontend/package.json`) and pure-JS `tailwindcss@^3.4.17` (`postcss` + `autoprefixer`) — runs `tsc`, `eslint`, `prettier`, `jest` (`ts-jest`), and `vite build` natively on Windows with zero `.node` files.
   - **Docker container verification (Latest):** Full 9-container stack running cleanly (`infra/docker-compose.yml`); `.NET 10` xUnit (`22/22` passed in `mcr.microsoft.com/dotnet/sdk:10.0`, `0` NuGet vulnerabilities), Python `AnalyticsService` (`8/8` passed in `analytics-service` container), and Frontend (Axios + React Query + React Hook Form + Zod v4, ESLint `@typescript-eslint/no-explicit-any: error` `0` errors/warnings, Prettier `0` diffs, `tsc --noEmit` `0` errors, Jest `10/10` passed, `vite build` succeeded, `npm audit` `0 vulnerabilities`) all verified green with Husky + `lint-staged` pre-commit hook enabled.
2. **PowerShell on Windows:** Use `npm.cmd` (not `npm.ps1` due to script execution policy) and `-p:UseSharedCompilation=false --disable-build-servers -m:1` if building `.NET` on host inside sandbox.
3. **EF Core <-> Python Column Names:** `OrgService` & `AppraisalService` use EF Core default PascalCase column names inside snake_case tables (`cycle_employee_snapshots`, `goal_plans`, `kras`) — `AnalyticsService` SQL queries must keep double-quoted `"CycleId"`, `"EmployeeId"`, `"DepartmentName"`, etc.

---

## 3. Execution & Testing Rule (User Preference)
- Run targeted tests/builds when the user requests completion/verification or when the task requires it; do not run Docker commands or start the runtime stack without explicit need/approval.
- Never send email as part of this project work unless the user specifically asks.

## 4. Standard Verification Commands (Run Only When User Asks)
```powershell
# .NET 10 unit + integration tests
docker run --rm -v "${PWD}:/src" -w /src mcr.microsoft.com/dotnet/sdk:10.0 bash -c "dotnet restore PerformanceAppraisal.sln && dotnet test PerformanceAppraisal.sln --verbosity normal"

# Python AnalyticsService tests
docker compose -f infra/docker-compose.yml run --rm --no-deps -v "${PWD}/services/AnalyticsService/tests:/app/tests:ro" analytics-service python -m pytest tests -v

# Frontend checks
Set-Location frontend; npm.cmd run lint; npm.cmd run format:check; npm.cmd run typecheck; npm.cmd test; npm.cmd run build; npm.cmd audit

# Full Runtime Stack
docker compose -f infra/docker-compose.yml up --build -d
```
