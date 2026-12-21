> Old plan of 19 Dec 2026, kept for history. Current loop plan: `LOOP_PLAN.md`; current menu and controls: `DESIGN.md`.

# Stitch sync plan (2026-12-19)

Order (user's decision): 1. bring Stitch up to the requirements, 2. make the app match, 3. loop analyze → plan → execute → review → test until clean.

Source: the 12 desktop PNGs in `screens/` compared with the product decisions. Live Stitch not read (no access yet); mobile PNGs not opened.

## Every screen

- One shell: dark sidebar grouped `Goals & Development` / `Reviews & Talent`, labels exactly as in `AppShell.tsx` (`My Goals`, `My Skills`, `Team Alignment`, `People & Cycles`, `Self-Review`, `Review Form`, `Development Plan`, `Manager Reviews`, `360 Degree Feedback`, `Calibration & Talent Grid`, `Compensation & Promotions`, `Improvement Plans`, `People Analytics`). Today two different shells exist (01, 05, 11, 12 vs the rest).
- Header: cycle, user type, notification bell, name, Sign out.
- No KPIs, weightage, targets or units anywhere. Rating scale 1–5: Unsatisfactory, Needs Improvement, Meets Expectations, Exceeds Expectations, Outstanding.
- Fictional names only. Mobile (390 px) version of each changed or new screen.

## Screen by screen

| Screen | Change in Stitch |
| --- | --- |
| 00 Sign In | No change found in the decisions |
| 01 My Goals | Goal = title, category (Objective, Behaviour, Innovative, Personal development), description. Remove KPI table, weightage and KPI cards. Add Results: approved goals with Not started → In progress → Completed, forward only. Keep edit request |
| 02 Team Alignment | Goal cards without weights; add Date of joining |
| 03 People & Cycles | Tabs People, Review cycles, Goal plans, Competencies; Access Requests. Employee ID, job title, project/team, manager, date of joining, key responsibilities, designation pick list, CSV import. Cycle: review dates, goal-setting dates, Mid-year or Final-year. Remove "Zero Password" banner |
| 04 Self-Review | No weights; the 9 form competencies, not 4 invented ones |
| 05 Manager Reviews | Remove weight column |
| 06 360 Degree Feedback | Replace: self-nomination and employee-visible scores break the manager-only rule. Use screen 11's request flow plus rating analytics |
| 07 Calibration | Ratings named on the 1–5 scale; one calibrated rating (9-box removed 20 Dec 2026); no `Lock Calibration` (not a requirement) |
| 08 Compensation | Match the app's approval stages (check `CompensationPage.tsx`) |
| 09 Improvement Plans | Match the app (check `GrowthPipPage.tsx`) |
| 10 People Analytics | Keep `Export Report`; final rating split by project or team, hidden when fewer than 3 rated |
| 11 Feedback to give / request | Title `360 Degree Feedback` |
| 12 Development Plan | Employee writes and signs, manager signs off |
| New: Review Form | Employee info, responsibilities, goals, competencies, strengths, areas, development plan, suggested overall rating (manager can change), one signature each |
| New: My Skills | Name, years, 1–5 rating |
| New: Request Access, Notification Center, Activity & Feedback drawer | Draw from the app |

## Then the app (first two built 2026-12-19)

- `Lock Calibration`: dropped, not a requirement.
- `Export Report` on People Analytics.
- Collapsible goal list on My Goals, department progress and leadership progress on analytics: compare after Stitch is updated.
