# v1 Sync Plan — app, Stitch, repo docs, diagrams and Confluence

Audit date: 2026-12-14 · Branch: `feat/phase1-foundation-and-goals` (`8e45b32`)

**Rule for this plan: document v1 only.** Every page and doc describes what v1 *does today*.
Agreed-but-unbuilt work lives in exactly one place (the "Appraisal Rules" page, section 4) and moves
into the normal pages as each stage ships. v2 (Microsoft sign-in, Teams/Graph directory) is removed
from v1 pages; the v2 material is parked, not deleted (section 6).

## 1. Source of truth: what v1 is today

| Area | v1 today (built and running) |
|---|---|
| Sign-in | Username + password. Username is the e-mail local part (`rakesh`). One shared password in git-ignored `infra/.env`. **Sign out** in the header. No user switcher. |
| Session | Gateway JWT (15 min) kept in memory; HttpOnly refresh cookie (20 min idle, 12 h max); renewed once on 401; logout revokes. |
| Org chart | Admins: Niraj, Prangya Priyadarshini. Prangya → Shrikanth Rao → Swopna Rani → Rakesh Mandal. Prangya → Karunesh Mishra → Reshma Shaikh. |
| Demo | Cloudflare Quick Tunnel + nginx page gate (pages only; `/api/` uses the sign-in token). |
| Modules | The 9 modules as built in Phases 1–4 (goals, team alignment, self-review, manager reviews, 360°, calibration, compensation, PIP, analytics). |
| Still old behaviour (until the stages in 4 ship) | 360°: employee self-nominates peers, L1 approves, employee sees aggregate at ≥ 3. Goals: Draft → Submitted → Approved → Locked, Admin unlock only. Ratings 1–5 numbers without names, preset to 3. |

## 2. Decisions needed before syncing (blocking)

| # | Question | Recommendation |
|---|---|---|
| D1 | Is username/password **the v1 login** (also for the real 200-person rollout), or only the demo login with Cloudflare Access for production? | v1 = username/password for everyone, but **per-user passwords** (hashed, Admin reset, change on first login) before real rollout. The shared password stays demo-only. Cloudflare Access becomes an optional outer gate, not the login. |
| D2 | What happens to the v2 page and v2 code? | Keep the v2 page, move it under a new "Future (not in v1)" parent, and remove v2 text from all v1 pages. Keep the switched-off code. |
| D3 | Does Swopna report to Shrikanth (current) or directly to Prangya? | Current (Shrikanth). |
| D4 | Real people's names in Confluence and repo docs? | Yes in Confluence (internal company space) and the seed; mockups and public-facing images keep fictional names. |

## 3. Order of work

1. Decide D1–D4.
2. App stages 1–4 (section 4), each: code → tests in Docker → deploy demo → update the docs it touches.
3. Stitch (section 5) — only screens whose behaviour changed.
4. Repo docs + diagrams (sections 7–8) in the same commit as the code they describe.
5. Confluence (section 9) after the matching commit is pushed; image links pinned with `?v=<commit>`.
6. Final check: run the stale-term search in section 10 on Confluence and the repo; zero hits.

## 4. App work still to build (agreed with the manager)

| Stage | Change | Replaces |
|---|---|---|
| 1 | Named 1–5 scale (5 Outstanding · 4 Exceeds Expectations · 3 Meets Expectations · 2 Needs Improvement · 1 Unsatisfactory); no preset rating. Goal edit request: employee asks with a reason → direct manager approves/rejects → goals editable → resubmit → approve. Admin can still unlock. Manager marks a goal **Completed** and rates it. | Admin-only unlock; numeric ratings preset to 3 |
| 2 | 360°: only a manager raises a request, only for people in their reporting tree; provider can be anyone (type-ahead search); provider name shown; visible to L1, L2 and Admin only; employee never sees it and is not notified. Remove self-nomination and the employee aggregate endpoint. | Self-nomination + ≥ 3 anonymity aggregate |
| 3 | Review form per the Excel: employee info, responsibilities & goals, 9 competencies, strengths, areas for improvement, development plan link, overall named rating, comments, employee acknowledgment. Replaces the L1 screen; L2 still reviews. IDP module per the docx: employee writes, manager signs off. | Current L1 form; no IDP |
| 4 | Admin full control: create/update/delete for users, departments, cycles, competencies, goals, reviews, feedback, with a required reason in the audit log. | No department edit, no deletes |
| All | Every person picker is server-side type-ahead search (scales past 200 people). UX fixes from the review: plain labels (no "Hardcoded 5-User Switcher"), 9-box excludes not-rated people, self-hosted fonts. | Dropdowns of all users |

## 5. Stitch (project `18380257087496049862`)

| Screen | State | Action |
|---|---|---|
| My Goals `3355ee50…` | New HTML pushed (fictional names) | Refresh thumbnail; re-check after stage 1 |
| Manager Review `6638e8c8…` | New HTML pushed | Re-check after stage 3 |
| 360° Feedback `c61387fa…` | New HTML pushed | Re-check after stage 2 |
| IDP `6843f910…` | New HTML pushed | Re-check after stage 3 |
| **Sign-in** | Missing | Add (matches the built page: brand card, username, password, Sign in) |
| **Header with Sign out** | Old screens show the user switcher | Replace the switcher with name + Sign out on every screen |
| Admin full control, Feedback to Give, Employee acknowledgment, mobile versions | Missing | Add before stages 3–4 |
| `design/stitch/SYNC_STATUS.md`, `STITCH_GUIDE.md`, `screens/` | Out of date | Update list, copy PNGs, record date |

## 6. v2 material

| Item | Action |
|---|---|
| Confluence "v2 Plan: Microsoft Sign-in (Entra SSO) & Graph Directory Sync" (130908202) | Move under a new parent page "Future (not in v1)"; add a banner "Not in v1". Its table "v1 today" still says `HardcodedSwitcher` — fix to username/password. |
| `docs/proposals/ENTRA_SSO_AND_GRAPH_DIRECTORY_SYNC.md` | Same banner; fix the "v1 today" row. |
| `docs/diagrams/12-entra-sso-graph-sync.*` | Keep, referenced only from the v2 page. |
| Branch `infra/entra-sso-and-environments` | Remove from v1 branch tables (home, 06). |
| Code (gateway `EntraId` mode, OrgService directory sync) | Keep, switched off; mention only in ADR-008 and the v2 page. |

## 7. Repo docs — exact changes

| File | Change |
|---|---|
| `README.md` | Replace switcher/Cloudflare login text with sign-in (username = e-mail local part, password from `infra/.env`), the 7-person roster, `infra/.env` keys (`DEMO_LOGIN_PASSWORD`, `AUTH_JWT_SIGNING_KEY`, `INTERNAL_GATEWAY_SECRET`). Remove v2 lines. |
| `.env.example` | `AUTH_MODE=JwtToken`, `FRONTEND_IDENTITY_MODE=password`, the three keys with placeholders. |
| `docs/MASTER_PLAN.md` | Auth bullet → username/password (ADR-018); add stages 1–4 as the remaining plan; drop v2 except one line. |
| `docs/DECISION_LOG.md` | Add **ADR-018: username/password sign-in for v1** (and D1 outcome); mark ADR-007/009 (switcher) **superseded by ADR-018**; ADR-017 → "optional outer gate" if D1 is accepted; ADR-006 (360° anonymity ≥ 3) **superseded** when stage 2 ships; add ADRs for the manager's rules (feedback visibility, goal edit flow, named scale). |
| `docs/ARCHITECTURE.md` | Identity section → gateway password login + sessions; remove `X-Dev-User-Id` as a demo path; seed roster. |
| `docs/UX_WIREFRAMES.md` | Sign-in screen, header Sign out; remove switcher; update 360° and review screens per stages. |
| `docs/SETUP_AND_ACCESS_LOG.md` | Record the switch to password sign-in and where secrets live (no secret values). |
| `docs/PRANGYA_HR_MEETING_SHEET.md` | Remove v2/Entra questions; add D1 and the per-user password question; mark rating-scale and 360° questions as answered by the manager. |
| `docs/SAAS_BENCHMARK_RESEARCH.md` | Note that 360° follows the manager's rule (manager-raised, named, hidden from employee), not the benchmark's anonymity model. |
| `docs/CODING_STANDARDS.md`, `docs/diagrams/README.md` | Remove switcher/v2 mentions. |
| `docs/CONFLUENCE_SYNC_2026-12-14.md` | Replace with this plan's result log after the sync. |
| `memory/PROJECT_STATE.md`, `memory/NEXT_PHASE_HANDOFF.md`, `memory/CONVERSATION_LOG.md` | Auth, roster, next stages. |
| `frontend/src/pages/AdminPortalPage.tsx` | "Hardcoded N-User Switcher (No SSO / No Password)" label → "Username & password sign-in". |

## 8. Diagrams (`docs/diagrams`, re-render at 3×, pin `?v=<commit>`)

| Diagram | Change |
|---|---|
| 01 System architecture | Browser → nginx → gateway `/api/auth/login`; remove Cloudflare Access as the login box (keep as optional gate per D1); remove v2 nodes. |
| 02 Appraisal lifecycle | Add goal edit-request loop, manager-raised feedback, IDP, employee acknowledgment (as stages ship). |
| 03 Goal plan states | Add `EditRequested` → `Editable` → `Submitted` loop and goal `Completed` (stage 1). |
| 04 Review states | Add acknowledgment step (stage 3). |
| 06 Login & access flow | Redraw: sign-in form → `/api/auth/login` → session + refresh cookie → `/refresh` → `/logout`. Access requests only if kept under D1. |
| 08 Deployment topology | `infra/.env` secrets; nginx gate pages-only. |
| 09 Data model | Edit requests, feedback requests (requester, provider, subject), IDP tables, audit reason (as stages ship). Remove Entra columns from the v1 view or grey them. |
| 11 Role visibility | 360°: employee cannot see feedback about themselves; L1/L2/Admin can. |
| 12 Entra/Graph | v2 page only. |

## 9. Confluence (space PAS) — all 36 pages checked

**Must change now (stale against v1 today):**

| Page (id) | Stale content | Change |
|---|---|---|
| Home (129171632) | "v1 login: Cloudflare Access"; v2 bullet; v2 branch row | Sign-in + roster + demo URL note; remove v2 bullet/row; link to Appraisal Rules page |
| 01 Product Vision & Roadmap (129269761) | Release Scope v1/v2 table; "v1 login (Cloudflare Access)"; v2 status row | v1-only scope; status rows: password sign-in Implemented, stages 1–4 Planned |
| 03 System Architecture & Security (129335318) | "v1 identity (ADR-017) Cloudflare Access"; whole "v2" section | Identity = gateway password sign-in (ADR-018); delete v2 section, one link to Future page |
| RBAC, Org Hierarchy & SSO Plan (129531905) | "5-user switcher and X-Dev-User-Id"; Cloudflare login section; v2 section; 360° row "aggregate when ≥ 3" | Retitle "RBAC & Org Hierarchy (v1)"; roster tree; sign-in section; 360° row per stage 2 when shipped |
| ADRs (129433601) | ADR-007/009 switcher current; ADR-008 v2; ADR-017 as v1 login; ADR-006 ≥ 3 | Add ADR-018; mark superseded ones; move ADR-008 note to Future |
| Docker & Deployment Runbook (129499158) | "Local 5-user QA switcher"; "demo user switcher"; v2 row | Sign-in, `infra/.env` keys, gate pages-only, roster |
| 06 Engineering Setup, QA & Operations (129531947) | v2 infra branch; v2 bullet | Remove; add login test coverage note |
| Database Design & Audit Logs (129400854) | v2 groundwork columns bullet | Mark "unused, not in v1" or remove |
| Leadership & HR Alignment Sheet (129466369) | Section B v2 Entra questions; 360° anonymity and rating rows | Replace B with D1; mark manager's answers |
| 360° Peer Feedback (129630230) | "Employee nominates 3–6 peers + L1 approval; ≥ 3" | Rewrite when stage 2 ships (until then add "being replaced — see Appraisal Rules") |
| Phase 3 page (129138711) | Same 360° text | Same |
| SaaS Benchmark Research Matrix (129400833) | 360° anonymity as our rule | Note our rule differs |
| Screen Inventory (129400875) | "Anonymity-Gated Peer Input"; no sign-in screen | Add sign-in; update 360° row at stage 2 |
| 05 Feature Specifications (129400896) | Access requests "signing in through Cloudflare Access" | Per D1 |
| Access Requests & Onboarding (131104769) | Built around Cloudflare Access sign-in | Per D1 (keep only if Cloudflare stays) |
| v2 Plan (130908202) | "v1 today: HardcodedSwitcher" | Section 6 |

**Change when the matching stage ships:** OKRs & Goals (129597441), Team Alignment (129630209),
Phase 1 (129302529), Self-Review & Competency (129400917), Manager Reviews (129368086),
Phase 2 (129138690), People & Cycles (Admin) (129531926), Calibration & 9-Box (129662977),
04 Design System & UX Screens (129564673).

**New pages:** "Appraisal Rules (agreed, in progress)" under 01; "Sign-in & Sessions (v1)" under 03;
"Future (not in v1)" holding the v2 page.

**No change needed:** 02 SaaS Benchmark & Leadership Decisions, Obsidian-Rail tokens,
Compensation & Promotions, Growth & PIP, Phase 4, Microservices & Event Contracts (add `/api/auth/login`
row only), Automated Testing checklist (add login tests row only), Environment & Access Audit Log,
the three templates.

## 10. Done check

Search Confluence (CQL `space = PAS AND text ~ "<term>"`) and the repo (`git grep -i`) for:
`switcher`, `X-Dev-User-Id`, `Kavita`, `Aarav`, `Priya Nair`, `Prangya Mishra`, `Niraj Singh`,
`nominat`, `Entra` / `v2` (allowed only on the Future page, ADR-008, the proposal and diagram 12).
Every page footer: "Synced with commit `<sha>`".
