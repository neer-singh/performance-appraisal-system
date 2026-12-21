# Loop log (20 December 2026, start 05:32 IST, at least until 08:32)

Every finished piece of work is noted here with its end time. "Checked" says what was really run or looked at.

| End time | Work | Checked |
|---|---|---|
| before 05:32 | Design: shared shapes (PANEL, BOX, CONTROL), fonts 12/14/16/24, pushed to Stitch | 27 match, 27 previews same, 84 checks pass |
| before 05:32 | App: one scale for gap, padding, text size, radius; third font removed; Goal Setting uses common header | type check, lint, 108 tests pass (live screens checked before the header change) |
| 05:37 | Design: one responsive HTML for desktop and mobile (no mobile-only components), pushed to Stitch | 14 pairs identical HTML, 27 match, 27 previews same, no overflow |
| 05:41 | Design: notification menu/header/list, PIP admin note, wide tables stay as rows below 1280 (found by new 360/768/1024/1280 check) | 14 screens x 4 widths no overflow, 27 match, 84 checks pass |
| 05:42 | Design loop: round with zero gaps (menu/header/title), DESIGN.md and loop plan updated | 14 screens checked by script |
| 05:45 | App: menu matches design (10 entries), Team goals and Review form are tabs, skills inside Competency Assessment, titles and wording as design | type check, lint, 108 tests; screenshots at 1440 and 390, no overflow |
| 05:47 | App: long menu names wrap; checked 1024 and 768 width | no overflow, no new console errors |
| 05:53 | App gap 1: goal start/end date, done-on and closed-on, new "Closed" step for manager, up to 50 goals (backend + app) | 108 frontend, 45 appraisal, 53 org tests; services rebuilt, DB columns present, live goal screen seen |
| 05:54 | App gap 2: manager can send the development plan back with a reason | 108 frontend, 45 appraisal tests |
| 05:59 | App gap 3: increment budget on each review cycle, HR Dashboard uses it | 108 frontend, 53 org, 45 appraisal, 25 analytics tests; rebuilt; dashboard seen at 1440 and 390 |
| 06:04 | App gap 4: removed evidence links, goal plan unlock and access requests (old database data kept) | 105 frontend, 45 appraisal, 51 org, 15 notification tests; rebuilt; admin and employee sign in, no errors |
| 06:07 | App gap 5: Improvement Plan has own steps with start and end dates (1 to 12), old 30/60/90 plans still work | 105 frontend, 45 appraisal tests; rebuilt; database upgraded; form seen at 1440 and 390 (nothing saved) |
| 06:10 | App gap 6: Team goals can be filtered by skill, years and rating | 106 frontend, 51 org tests; rebuilt; filter tried as manager at 1440 and 390 |
| 06:15 | App gap 7: Admin can delete (with reason) and restore people, draft cycles, goals, reviews, ratings, feedback, development plans, pay and improvement plans | 106 frontend, 46 appraisal, 52 org tests; rebuilt; delete then restore run on the real database with a scratch goal; screen seen at 1440 and 390 |
| 06:18 | App gap 8: notification list shows New, how long ago, and a click opens the matching page | 109 frontend tests; bell opened at 1440 and 390 (inbox was empty after restart, click covered by test) |
| 06:26 | App gap 9: Manager Reviews shows where each review stands, second-level waiting list, review without self-appraisal, send back to employee and to manager | 111 frontend, 47 appraisal tests; rebuilt; screen seen at 1440 and 390; send back and skip were tested in the service test, not run on real people |
| 06:29 | App gaps 10 and 11: final rating and increment cards on Self-Appraisal; pay page has a Recommend increment card, new job title, clear waiting stages, recommend again after a rejection | 111 frontend, 47 appraisal tests; rebuilt; pay page seen at 1440 and 390; final-rating cards not seen live (no person has a calibrated rating) |
| 06:31 | App gap 12: calibration shows 360 average, History button, Send back, Finalize | 111 frontend tests; rebuilt; page seen at 1440 and 390; send back covered by the service test |
| 06:33 | App gap 13: competency ratings table on the development plan page | 111 frontend tests; rebuilt; section seen at 1440 and 390 |
| 06:36 | App gap 14: project or team list (add, delete only when empty) and "view and change anything" card on the Admin page | 112 frontend, 53 org tests; rebuilt; seen at 1440 and 390; Open tried for a real person (read only) |
| 06:38 | App gap 15: goal comments on the manager review, 360 feedback card beside it (hidden from the employee), notification button wording | 112 frontend, 47 appraisal tests; rebuilt |
| 06:55 | Check round: dotnet format applied (44 C# files, line endings and spacing only), admin and flow tests added; all services rebuilt | frontend 117, gateway 63, appraisal 48, notification 15, org 53, analytics 25 pass; format clean; frontend statement coverage 87% (branches 78% and functions 76% were already below the 85% limit before this work); every page of 4 users at 3 widths: no overflow |
| 07:11 | Separate test stack with its own database: full flow (goals to increment, send back, skip self-appraisal, calibration, PIP, delete and restore, closed cycle) run and then removed; fixed from it: skipped self-appraisal shown as "Submitted", sent-back message wording, chart star labels, Admin calibration hint, PIP empty text | all steps pass; frontend 117, appraisal 48 pass |
| 07:12 | Permission review of the new routes: a send-back reason between managers was in the employee's own API reply; now only a reason addressed to the employee is returned | appraisal 48 pass, rebuilt |
| 07:17 | Tablet width: Admin table no longer breaks words; PDF print: development plan 6 to 4 pages, no skill form or tabs on paper; new loop plan and Confluence draft updated | frontend 117 pass, rebuilt |
| 07:22 | Failed server calls show an error on every page; keyboard: "Skip to content" is now the first stop | 117 pass, rebuilt, no overflow |
| 07:22 | Documents updated: decisions marked built, removed goal unlock taken out of architecture and README | docs only |
| 07:39 | CI .NET steps: style, format and Release build now pass (old commit had 31 style errors); tests added for delete and restore; gateway 63, appraisal 49, notification 15, org 54, frontend 117 pass. Branch coverage in OrgService and AppraisalService is below 85% in CI, as before this work; frontend branches and functions too | all services rebuilt, no overflow |
| 07:45 | Login broke after rebuilding the gateway because the frontend kept its old address; nginx now looks it up again (proved by giving the gateway a new address) | signed in without restarting the frontend |
| 07:49 | CI .NET steps pass in full: all four projects above 85% line, branch and method; new test calls every API route as every role with empty input, no crashes | 15 + 63 + 57 + 50 pass |
| 07:57 | Fixed: a failed Save draft or Submit on Goals showed the message but left an unhandled error | screen test, 0 errors |
| 08:04 | Full CI checks pass locally: frontend lint, format, types, coverage (statements 92.7, branches 85.1, functions 88.2), build; new test drives every screen as all three roles, including failed saves and loads | 157 pass |
| 08:16 | Two repeat runs of all tests give the same result; live read routes (51) as four users give no server errors; no secrets found in repo files | probe, scan |
| 08:24 | Real app, four users, desktop and 390 px: every button pressed with saves aborted in the browser; no crashes, no console errors, nothing wider than the screen | press script |
| 03:27 | Confluence pack rewritten (page by page, 563f2a3); stale terms fixed in 5 repo docs; old 14 Dec pack removed | not published: no Confluence access |
| 22 Dec | Confluence updated through the connector: 31 pages synced to 563f2a3; diagram sources fixed in repo (02-06, 09, 11) | PNG re-render and 2 new pages pending |
