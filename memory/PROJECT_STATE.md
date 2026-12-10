# Project State & Continuity Memory

**Repository:** `C:\Users\pc\.copilot\repos\performance-appraisal-system`  
**Active Branch:** `feat/phase1-foundation-and-goals` (do NOT push to `main` or remote without explicit user approval)  
**Current Phase:** Phase 1 Complete (Foundation + Feature 1: Goal Setting KRA/KPI + Manager Review + HR Cycle/Unlock + Python Goal Analytics)

---

## 1. Seeded Deterministic IDs & Dev Personas (`OrgService` + `AppraisalService`)

| Role | Name | Code | Email | GUID |
|---|---|---|---|---|
| `HR` | Meera Krishnan | `EMP-001` | `meera.hr@andortech.com` | `22222222-2222-2222-2222-222222222201` |
| `L2Manager` | Prangya Mishra | `EMP-002` | `prangya.director@andortech.com` | `22222222-2222-2222-2222-222222222202` |
| `L1Manager` (Eng) | Niraj Singh | `EMP-003` | `niraj.l1@andortech.com` | `22222222-2222-2222-2222-222222222203` |
| `L1Manager` (Prod) | Kavita Rao | `EMP-004` | `kavita.l1@andortech.com` | `22222222-2222-2222-2222-222222222204` |
| `Employee` (Eng) | Aarav Mehta (`Submitted`) | `EMP-005` | `aarav.mehta@andortech.com` | `22222222-2222-2222-2222-222222222205` |
| `Employee` (Eng) | Priya Nair (`Approved`) | `EMP-006` | `priya.nair@andortech.com` | `22222222-2222-2222-2222-222222222206` |
| `Employee` (Eng) | Rohan Kulkarni (`Draft 80%`) | `EMP-007` | `rohan.kulkarni@andortech.com` | `22222222-2222-2222-2222-222222222207` |
| `Employee` (Eng) | Vikram Desai (`ChangesRequested`) | `EMP-008` | `vikram.desai@andortech.com` | `22222222-2222-2222-2222-222222222208` |
| `Employee` (Prod) | Sneha Iyer (`NotStarted`) | `EMP-009` | `sneha.iyer@andortech.com` | `22222222-2222-2222-2222-222222222209` |
| `Employee` (Prod) | Ananya Sharma (`NotStarted`) | `EMP-010` | `ananya.sharma@andortech.com` | `22222222-2222-2222-2222-222222222210` |

- **Active Cycle (`FY 2026-27 Annual Appraisal`):** `33333333-3333-3333-3333-333333333301`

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
