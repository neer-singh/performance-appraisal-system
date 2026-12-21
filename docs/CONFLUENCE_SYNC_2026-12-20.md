Confluence `PAS` update pack, 20 Dec 2026

**Source of truth:** branch `feat/phase1-foundation-and-goals`, commit `563f2a3` (GitHub `neer-singh/performance-appraisal-system`). Put "Synced with commit 563f2a3" in every page footer.
**Status:** the app matches this pack and passed local checks (tests, lint, build, 85% coverage). Not deployed. This file replaces `CONFLUENCE_SYNC_2026-12-14.md` as the latest pack.
**Published 22 Dec 2026 (UTC) through the Atlassian connector:** 31 pages in space PAS edited to match commit `563f2a3` (ADR page now has ADR-020 to ADR-022 and the 20 Dec row; Calibration page renamed to Rating & Calibration; Access Requests page kept as history, marked removed; Testing page has the new results). **Pictures:** diagrams 02, 03, 04, 05, 06, 09, 11 were re-rendered and the Confluence pages now point to them (commit `e009317`; the "older picture" notes were removed). **New pages created:** "Appraisal Rules (agreed)" (under 01 Vision) and "Future (not in v1)" (under Home); 360° Feedback was read and already correct. **Review pass 22 Dec 2026:** ADR-006 marked removed; Leadership sheet weightage row marked removed; v2 Plan no longer mentions access requests; Benchmark matrix says 9 competencies; Screen Inventory has mobile Feedback and IDP, Review Form and Notifications rows; Testing page records the gitleaks run (96 commits, no leaks; semgrep and trivy not run); 04 Design page says 29 screen files. All picture links on the pages with diagrams now use `?v=3eaee61` (the latest editorial renders).

## A. What changed since the 14 Dec pack (the reason for the update)
1. Screens rebuilt to the agreed Stitch design; same components on phone and desktop.
2. Tabs: the nine requirement topics plus Admin (Admin sees 10).
3. Goals: 0 to 50 per person, start and end dates, progress status with dates, edit request after approval.
4. Reviews: manager can start without self-appraisal (reason shown), send back with reason, second-level review, final rating cards, split by project or team (hidden under 3 rated).
5. Calibration: one rating 1 to 5 with a reason; session and history; 9-box removed.
6. Increment: no cap; budget per cycle set by Admin; HR Dashboard shows budget used.
7. Improvement plan: steps with own dates; Admin approval; 48-hour auto acknowledgement.
8. Development Plan includes skills; manager can send it back; prints to PDF.
9. Admin can see, change, delete and restore everything except own record.
10. Removed: evidence links, goal plan unlock, access requests, 9-box, separate skills page.
11. Sign-in: username and one shared password (ADR-018). Cloudflare Access is built but not deployed.

## B. Page by page (36 pages)

**Rewrite now**

| Page | Change |
|---|---|
| Home | Sign-in note, role list, demo URL note, link to Appraisal Rules; no v2 bullet |
| 01 Product Vision & Roadmap | v1-only scope; stages 1 to 4 implemented; remove access-request and unlock lines; status "built, not deployed" |
| 03 System Architecture & Security | Identity = password sign-in (ADR-018); events: remove `GoalUnlockedEvent`; add review flow, delete and restore (trash), audit; no v2 section (one link to Future page) |
| RBAC & Org Hierarchy | Retitle "(v1)"; roster tree (Admins, Shrikanth > Swopna > Rakesh, Karunesh > Reshma); Admin rule; 360 visibility: employee never sees feedback about self |
| ADRs | Add ADR-018 and the 20 Dec decisions; mark unlock and access-request decisions "removed 20 Dec"; mark switcher and Cloudflare ADRs as not the v1 sign-in |
| Docker & Deployment Runbook | Sign-in keys in `infra/.env`; frontend proxy re-finds the gateway after restart; demo overlay needed for gateway |
| 05 Feature Specifications | Replace access-request text with the 11 points in section A |
| Access Requests & Onboarding | Mark "Removed on 20 Dec 2026" (keep for history) |
| Screen Inventory | 10 tabs, sign-in screen, notifications list, Review Form, Development Plan; remove 9-box and skills screens |
| OKRs & Goals; Team Alignment; Phase 1 | Goal dates, 0 to 50, edit request flow, team skill filter, no unlock |
| Self-Review & Competency; Manager Reviews; Phase 2 | Skip self-appraisal, send back, second-level queue, final rating cards, Development Plan with skills |
| People & Cycles (Admin) | Cycle type, review period, increment budget, delete and restore, project list, CSV import; no access requests |
| Calibration (was Calibration & 9-Box) | Rename; one rating 1 to 5, sessions, history, send back; no 9-box |
| Compensation & Promotions | No cap, budget per cycle, new job title, reject then recommend again |
| Growth & PIP; Phase 4 | Own-date steps, Admin approval, 48-hour acknowledgement |
| 360 Degree Feedback; Phase 3 | Manager asks anyone about a team member; employee never sees it; replace "nominates peers, 3 or more" |
| 04 Design System & UX Screens | Same components on phone and desktop; flex and grid only; shared fonts, gaps, radius |
| Leadership & HR Alignment Sheet | Mirror `docs/PRANGYA_HR_MEETING_SHEET.md` (unlock, cap and PIP rows updated); mark decided items |
| 06 Engineering Setup, QA & Operations; Automated Testing | Test counts: .NET 15, 63, 57, 50; frontend 157; analytics 25; every-route and every-screen tests; 85% gates |
| Database Design & Audit Logs | New tables for deleted records, review flow columns, goal dates; v2 columns "unused" |
| v2 Plan; SaaS Benchmark Matrix | v2 Plan under "Future (not in v1)"; benchmark: note our 360 rule differs |

**No change:** 02 SaaS Benchmark & Leadership Decisions, Obsidian-Rail tokens, Environment & Access Audit Log, the three templates; Microservices & Event Contracts (add `/api/auth/login` row, remove unlock event).

**New pages:** "Appraisal Rules (agreed)" under 01; "Sign-in & Sessions (v1)" under 03; "Future (not in v1)".

## C. Repo docs fixed in this pass (so the pack and the repo agree)
`MASTER_PLAN.md` (unlock route, unlock event, unlock modal), `UX_WIREFRAMES.md` (unlock button, evidence links, 30/60/90), `PRANGYA_HR_MEETING_SHEET.md` (cap, PIP, unlock rows), `DESIGN_SYSTEM.md` (Locked note), `ARCHITECTURE.md` (decision list).

## D. Done check (after publishing)
CQL `space = PAS AND text ~ "<term>"` and `git grep -i` for: `switcher`, `X-Dev-User-Id`, `unlock`, `evidence`, `access request`, `9-box`, `11%`, `30/60/90`, `nominat`, `Entra` / `v2` (v2 only on the Future page and ADR-008). Zero hits outside history notes.

---
Content below is the page text to paste.

## Menu
| Page | Employee | Manager | Admin |
|---|---|---|---|
| Goal Setting | yes | yes, with Team goals | yes |
| Self-Appraisal | yes | yes | yes |
| Manager Reviews | no | yes | yes |
| 360 Degree Feedback | give only | ask, read, give | yes |
| Competency Assessment & Development Plan | yes | yes | yes |
| Rating & Calibration | no | yes | yes |
| Increment & Promotion | no | yes | yes |
| Performance Improvement Plan (PIP) | own plan | yes | yes |
| Human Resources (HR) Dashboard | no | yes | yes |
| Admin | no | no | yes |

## Flow by role

### Employee
1. Add goals (0 to 50) with Focus Area, Performance Measure, start and end date; submit.
2. After approval goals are locked; a change needs an edit request with a reason.
3. Move progress forward: Not started, In progress, Completed (date recorded).
4. Rate self from 1 to 5 and submit; fix and resubmit if sent back.
5. Write and sign the Development Plan (includes skills); fix and sign again if sent back.
6. Give 360 feedback when asked. Never sees feedback about self.
7. After calibration: see final rating and manager comments, then sign. After final approval: see increment and promotion.

### Manager (direct)
1. Approve goals or ask for changes; approve or reject edit requests; set any progress status; close goals and rate them.
2. Ask anyone for 360 feedback about a team member; read it.
3. Review and rate each person (with a reason, can start without a self-appraisal); send back if needed; sign after the employee.
4. Sign off the Development Plan or send it back with a reason.
5. Recommend increment and promotion for people with a final rating.
6. Create improvement plans; log check-ins; close or cancel with a reason.

### Senior manager (second level)
1. Sees "Second-level reviews waiting for you".
2. Changes ratings if needed, adds a private note, submits or sends back to the manager.
3. Approves or rejects increment recommendations with a reason.

### Admin
1. Manages people (including CSV import), review cycles with increment budget, competencies, project list.
2. Calibrates ratings (1 to 5, with a reason); finalized reviews cannot be re-rated.
3. Gives final approval for increments; approves improvement plans.
4. Can see, change, delete and restore every record except their own. Every change is recorded.

## Rules decided on 20 Dec 2026
- Improvement plan steps have their own dates; no reply from the employee counts as acknowledged after 48 hours.
- Removed: evidence links, goal plan unlock, access requests, 9-box grid, separate skills page.
- No upper limit on the recommended increment.
- A manager can start a review without a self-appraisal; the employee sees that it was skipped and why.
- A send-back reason between managers is not shown to the employee.
- Printing: the Development Plan, the Review Form and the HR Dashboard report print without menus and input forms (save as PDF).
