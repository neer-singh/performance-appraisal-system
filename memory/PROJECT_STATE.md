# Project State & Continuity Memory

**Repository:** `C:\Users\pc\.copilot\repos\performance-appraisal-system`  
**Active Branch:** `feat/phase1-foundation-and-goals` (do NOT push to `main` or remote without explicit user approval)  
**Current Phase:** Phase 1 Complete (Foundation + Feature 1: Goal Setting KRA/KPI + Manager Review + HR Cycle/Unlock + Python Goal Analytics)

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
- **Pluggable Auth Seam:** `gateway/ApiGateway/Security/PluggableIdentityHandler.cs` (`IUserIdentityResolver` -> `HeaderUserIdentityResolver`), so SSO / Magic Link / Passkeys can be swapped in cleanly later.
- **Note on Existing Docker DB Volume:** Because `OrgSeedData` seeds on database init + removes legacy users when running against an existing Postgres volume, check `OrgSeedData.cs` / reset volume (`docker compose -f infra/docker-compose.yml down -v`) if switching from old 10-user DB state.

---

## 2. Verified Windows Host Constraints & Proven Workarounds
1. **Windows Smart App Control / WDAC:** Blocks unsigned local `.dll`, `.pyd`, and `.node` binaries on the host (`0x800711C7`).
   - **Frontend solution:** Uses `@rollup/wasm-node` (`overrides.rollup` in `frontend/package.json`) and pure-JS `tailwindcss@^3.4.17` (`postcss` + `autoprefixer`) — runs `tsc`, `vitest`, and `vite build` natively on Windows with zero `.node` files.
   - **.NET & Python test solution:** Run `dotnet test` in `mcr.microsoft.com/dotnet/sdk:10.0` Linux container and `pytest` in the `analytics-service` Linux container.
2. **PowerShell on Windows:** Use `npm.cmd` (not `npm.ps1` due to script execution policy) and `-p:UseSharedCompilation=false --disable-build-servers -m:1` if building `.NET` on host inside sandbox.
3. **EF Core <-> Python Column Names:** `OrgService` & `AppraisalService` use EF Core default PascalCase column names inside snake_case tables (`cycle_employee_snapshots`, `goal_plans`, `kras`) — `AnalyticsService` SQL queries must keep double-quoted `"CycleId"`, `"EmployeeId"`, `"DepartmentName"`, etc.

---

## 3. Execution & Testing Rule (User Preference)
- **DO NOT** run tests (`dotnet test`, `pytest`, `vitest`) or Docker commands (`docker compose`, `docker run`, container rebuilds) automatically after every change.
- **Wait for explicit user instruction** before running test suites or Docker builds/containers.

## 4. Standard Verification Commands (Run Only When User Asks)
```powershell
# .NET 10 unit + integration tests
docker run --rm -v "${PWD}:/src" -w /src mcr.microsoft.com/dotnet/sdk:10.0 bash -c "dotnet restore PerformanceAppraisal.sln && dotnet test PerformanceAppraisal.sln --verbosity normal"

# Python AnalyticsService tests
docker compose -f infra/docker-compose.yml run --rm --no-deps -v "${PWD}/services/AnalyticsService/tests:/app/tests:ro" analytics-service python -m pytest tests -v

# Frontend checks
Set-Location frontend; npm.cmd run typecheck; npm.cmd run test -- --run; npm.cmd run build

# Full Runtime Stack
docker compose -f infra/docker-compose.yml up --build -d
```
