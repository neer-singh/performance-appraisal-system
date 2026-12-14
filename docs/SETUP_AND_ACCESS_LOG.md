# Setup and Access Audit Log

> **Policy:** Every service/website accessed or logged into, every open-source tool/CLI/package (NuGet, npm, pip, Docker image) installed, and every local URL, port, and dev-only credential created is recorded here. Raw production passwords or real secret tokens are **NEVER** logged.

---

## 1. External Services & Web Research Log

| Date/Time (IST) | Service / Resource | Account / Auth Used | Purpose | Notes |
|---|---|---|---|---|
| 2026-12-10 16:25 | Public SaaS Docs & Product Tours (Lattice, Culture Amp, 15Five, Leapsome, Darwinbox, Keka, BambooHR, Workday) | Public Web Search (no login needed) | Stage 1 SaaS Benchmark Research across all 9 appraisal features | No Gmail login required; public docs & reviews yielded full workflow/privacy details |
| 2026-12-10 16:25 | Open-Source HRMS Docs (Frappe HR, Horilla, OrangeHRM) | Public Web Search (no login needed) | Reference open-source goal/KRA, appraisal formula, and competency architectures | Verified MIT / open-source licenses |
| 2026-12-10 17:20 | AndorTech Official Website (`https://www.andortech.com`) | Public HTTPS fetch (no login needed) | Extract official vector SVG brand logo (`frontend/public/andortech-logo.svg`, `design/figma/assets/andortech-logo.svg`) and verify `andortech.com` domain | Verified official AndorTech logo & domain |
| 2026-12-11 00:02 | Google Stitch (`https://stitch.google.com/settings`) | `neersingh0510@gmail.com` (user-signed Chrome via `chrome-devtools` `--autoConnect`) | Navigate to Stitch Settings and click **Create key** for Stitch API access | Raw API key intentionally NOT read or logged in files/transcripts |

---

## 2. Installed Tools, SDKs & Runtime Environment (Pre-existing + Added)

### Host Tools & SDKs
| Tool / Runtime | Version | License | Source / Status |
|---|---|---|---|
| Git | `git` (`C:\Program Files\Git\cmd\git.exe`) | GPLv2 | Pre-installed on host |
| .NET SDK | `10.0.101` (`net10.0`) | MIT | Pre-installed on host |
| Node.js | `v25.2.1` / `npm 11.7.0` | MIT | Pre-installed on host |
| Python | `3.14.0` / `pip 25.2` | PSF License | Pre-installed on host |
| Docker Desktop | `29.1.3` | Apache 2.0 (CLI/Moby) | Pre-installed on host; started for container verification |

### NuGet Packages (.NET 10)
| Package | Version | License | Project(s) |
|---|---|---|---|
| `Yarp.ReverseProxy` | `2.3.0` | MIT | `ApiGateway` |
| `Microsoft.AspNetCore.Authentication.JwtBearer` | `10.0.0` | MIT | `ApiGateway` |
| `Npgsql.EntityFrameworkCore.PostgreSQL` | `10.0.0` | PostgreSQL License | `OrgService`, `AppraisalService` |
| `Microsoft.EntityFrameworkCore.Design` | `10.0.0` | MIT | `OrgService`, `AppraisalService` |
| `Microsoft.EntityFrameworkCore.InMemory` | `10.0.0` | MIT | `OrgService`, `AppraisalService`, Tests |
| `FluentValidation.DependencyInjectionExtensions` | `11.11.0` | Apache 2.0 | `OrgService`, `AppraisalService` |
| `MassTransit.RabbitMQ` | `8.4.0` | Apache 2.0 | `AppraisalService`, `NotificationService` |
| `MailKit` | `4.16.0` | MIT | `NotificationService` |
| `System.Security.Cryptography.Pkcs` | `10.0.16` | MIT | `OrgService`, `AppraisalService`, `NotificationService` (patched advisory baseline) |
| `xunit` / `xunit.runner.visualstudio` | `2.9.3` / `3.0.2` | Apache 2.0 | Test projects |
| `FluentAssertions` | `7.0.0` | Apache 2.0 | Test projects |
| `Microsoft.AspNetCore.Mvc.Testing` | `10.0.0` | MIT | Test projects |

### npm Packages (`frontend/`)
| Package | Version | License | Purpose |
|---|---|---|---|
| `react` / `react-dom` | `^19.0.0` | MIT | UI runtime |
| `typescript` / `vite` | `^5.7.3` / `^6.1.0` | Apache 2.0 / MIT | TypeScript & bundler |
| `tailwindcss` / `postcss` / `autoprefixer` | `^3.4.17` / `^8.5.3` / `^10.4.20` | MIT | Styling (pure-JS CSS pipeline) |
| `@rollup/wasm-node` | `^4.34.0` | MIT | Rollup WASM runtime (compatible with Windows WDAC) |
| `react-hook-form` / `@hookform/resolvers` / `zod` | `^7.54.2` / `^4.1.3` / `^3.24.2` | MIT | Form state & schema validation |
| `@tanstack/react-query` / `@tanstack/react-table` | `^5.66.0` / `^8.21.2` | MIT | Data caching & manager table |
| `echarts` | `^5.6.0` | Apache 2.0 | Goal funnel & department analytics charts |
| `lucide-react` / `clsx` / `tailwind-merge` / `class-variance-authority` | `^0.475.0` / `^2.1.1` / `^3.0.1` / `^0.7.1` | ISC / MIT / Apache 2.0 | Icons & shadcn/ui styling utilities |
| `@radix-ui/react-select` / `react-dialog` / `react-tabs` | `^2.4.4` / `^1.3.4` / `^1.2.4` | MIT | Accessible primitives under `components/ui` Select, Modal/Sheet, Tabs (ADR-016) |
| `jest` / `ts-jest` / `jest-environment-jsdom` | `^30.5.2` / `^29.4.15` / `^30.5.2` | MIT | Frontend test runner with 85% coverage gates |
| `@testing-library/react` / `user-event` / `jest-dom` | `^16.2.0` / `^14.6.1` / `^6.6.3` | MIT | Component interaction tests |

### Python Packages (`services/AnalyticsService`)
| Package | Version | License | Purpose |
|---|---|---|---|
| `fastapi` / `uvicorn` | `0.166.0` (`>=0.115.0`) / `0.56.0` (`>=0.32.0`) | MIT / BSD-3-Clause | Internal analytics HTTP API |
| `polars` | `2.2.0` (`>=1.20.0`) | MIT | Fast columnar goal funnel & department aggregations |
| `scipy` | `1.18.1` (`>=1.14.0`) | BSD-3-Clause | Statistical metrics (`scipy.stats.tmean`, future z-scores) |
| `psycopg[binary]` | `3.3.10` (`>=3.2.0`) | LGPL-3.0 | PostgreSQL read-only analytics queries |
| `pydantic-settings` | `2.16.4` (`>=2.6.0`) | MIT | Typed environment configuration |
| `pytest` / `httpx` | `9.2.0` / `0.29.0` | MIT / BSD-3-Clause | Analytics test suite |

### Docker Images (`infra/docker-compose.yml`)
| Image | Tag | License | Purpose |
|---|---|---|---|
| `postgres` | `16-alpine` | PostgreSQL License | Database-per-service (`org_db`, `appraisal_db`) |
| `rabbitmq` | `3.13-management-alpine` | MPL 2.0 | Event bus for MassTransit |
| `axllent/mailpit` | `v1.21` | MIT | Local SMTP capture & webmail UI |
| `mcr.microsoft.com/dotnet/sdk:10.0` / `aspnet:10.0` | `10.0` | MIT | .NET 10 service build & runtime |
| `python` | `3.14-slim` | PSF License | Python AnalyticsService container |
| `node` / `nginxinc/nginx-unprivileged` | `22-alpine` / `1.27-alpine` | MIT / BSD-2-Clause | Frontend build & unprivileged web server |

---

## 3. Local URLs, Ports & Dev-Only Credentials

> **Security Note:** All credentials below are strictly **development-only** placeholders for local testing (`DevAuth:Enabled=true` or local Docker Compose). Production deployments MUST disable dev auth bypass and inject secrets via OpenBao / environment secret managers.

| Component | Local URL / Host:Port | Dev Credentials / Header | Notes |
|---|---|---|---|
| Frontend (Vite / Nginx) | `http://localhost:5173` | Local: persona switcher. Demo: username + password sign-in page (7 seeded users, shared password in `infra/.env`) | Calls API Gateway only via `/api`; includes Admin Portal |
| API Gateway (YARP `.NET 10`) | `http://localhost:5000` | Local: `X-Dev-User-Id`. Demo: Bearer token from `POST /api/auth/login` (`AuthMode=JwtToken`) | Single ingress for Frontend |
| OrgService (`.NET 10`) | `http://localhost:5001` (internal) | `X-Internal-Gateway-Secret: dev-gateway-secret-change-in-prod` | Direct browser calls rejected without secret |
| AppraisalService (`.NET 10`) | `http://localhost:5002` (internal) | `X-Internal-Gateway-Secret: dev-gateway-secret-change-in-prod` | Direct browser calls rejected without secret |
| AnalyticsService (`Python FastAPI`) | `http://analytics-service:8000` (internal) | `X-Internal-Gateway-Secret: dev-gateway-secret-change-in-prod` | Internal-only; never exposed directly |
| NotificationService (`.NET 10 Worker`) | Background worker (no HTTP ingress) | Consumes RabbitMQ events | Sends HTML emails to Mailpit |
| PostgreSQL 16 | `localhost:5432` | User: `postgres` / Pass: `postgres_dev_only` | Databases: `org_db`, `appraisal_db` |
| RabbitMQ AMQP / Management UI | `localhost:5672` / `http://localhost:15672` | User: `guest` / Pass: `guest` | Local dev broker only |
| Mailpit SMTP / Web UI | `localhost:1025` / `http://localhost:8025` | No auth (local dev) | Inspect transactional appraisal emails |
| Global MCP Config (`~/.gemini/config/mcp_config.json`) | Remote (`mcp.figma.com/mcp`, `stitch.googleapis.com/mcp`) + Local Stdio (`chrome-devtools-mcp@latest`, `@playwright/mcp@latest` via Apache 2.0) | Figma OAuth / `STITCH_API_KEY` env var | Configured for Figma, Google Stitch, Chrome DevTools, & Playwright MCPs on next session reload |
| Global Frontend Antigravity Skills (`~/.gemini/config/skills/`) | `browser-ui-inspector`, `react-ui-craft`, `stitch-to-figma-workflow` | Markdown skill packs (`SKILL.md`) | Available across all projects on this machine on next session reload |
