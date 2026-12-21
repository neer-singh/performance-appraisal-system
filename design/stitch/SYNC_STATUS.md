# Stitch ↔ App Sync Status

## 2026-12-20 (design ahead of the app)

**Latest (user's decisions, supersedes the paragraphs below where they differ):** goals have start/end, done-on and closed-on dates (0–50 per person, no late-goal permission); improvement plan steps have their own dates; evidence links, goal unlock and access requests removed; notifications list added; My Skills merged into the Development Plan. 27 screens match the generator. None of this is in the app yet.

Pushed to Stitch and re-download checked: the Team Alignment goal rating pre-fills Manager Reviews, goal window and min/max goals, send back for reviews, review without self-review, 360 feedback on Manager Reviews and Calibration, recommend again after a rejected increment. Later the same day a full review added the missing inputs and states (every People & Cycles tab, create forms for calibration, compensation and improvement plans, feedback form, sent-back and late-goal views, waiting list). Review Form, My Skills and the IDP phone screen were added to Stitch; all 27 screens match the generator. **The app does not do the five fixes yet** (see docs/APP_FLOW_ANALYSIS.md).

## 2026-12-19 (history: old screen names)
Stitch updated to the current requirements (see `SYNC_PLAN.md`). `Export Report` is built in the app. `Lock Calibration` was removed from the designs and the app (not a requirement).

## Earlier: 2026-12-14

Compared the 10 desktop Stitch exports in `screens/` with the running app (local Docker stack, seeded demo users).
The live Stitch project was not edited (no Stitch access from the repo tooling); Stitch updates listed below are still to do there.

## Fixed in the app to match Stitch

| Screen | Gap | Fix |
| --- | --- | --- |
| All (sidebar) | Active nav item turned dark-on-dark on hover (Stitch: always light on the active pill) | `AppShell` active item keeps `hover:text-white` |
| 01 OKRs & Goals | Stitch has a 4-card summary (KRAs, KPIs, weightage, status) | Added `Total KRAs`, `KPI Count`, `Target Weight`, `Next Step` cards |
| 10 People Analytics | Funnel hid a stage label | Every stage shown; camel-case statuses wrap (`Changes / Requested`) |

## App is ahead of Stitch (update Stitch to match)

| Area | In the app | In Stitch |
| --- | --- | --- |
| Navigation | Labels `OKRs & Goals`, `Self-Review`, `People & Cycles`, `People Analytics`, grouped under `Goals & Alignment` / `Reviews & Talent` | `My Goals`, `Self-Appraisal`, `Team & Admin`, `HR Analytics`, ungrouped |
| Header | Cycle selector, role badge, notification bell (live SignalR), user switcher | Cycle badge, role badge, user name + Sign out (switcher local-dev only); AndorTech logo; Sign In screen `d5a2b171…` |
| 03 People & Cycles | Tabs: Users & Hierarchy, **Access Requests**, Cycles, Goal Governance & Unlock, Competency Frameworks; stat cards; department and L2 columns | Single page with cycles and directory |
| 07 Calibration | Rating distribution, one calibrated rating (1–5) with a reason, session-required banner | 9-box talent grid (removed 20 Dec 2026) |
| New screens | **Request Access** (Pending users), **Access Requests** admin tab, Notification Center drawer, Activity & Feedback drawer | Not designed |

## Stitch features not built yet (backlog)

| Screen | Stitch shows | Status |
| --- | --- | --- |
| 01 OKRs & Goals | Collapsible KRA accordion with KPI table and per-KPI weight | App uses always-open KRA forms |
| 10 People Analytics | Department progress bars, leadership hierarchy progress, `Export Report` | Department section present; no export |

As-built screenshots of every role: see the PeoplePulse product walkthrough deck.

20 Dec 2026: the menu is the nine requirement topics plus Admin; only Plus Jakarta Sans (headings) and Inter are used. 27 screens match the generator.

20 Dec 2026 (later): added development plan send back, increment budget input, Admin view-and-change, employee 360 view, Whole team tab, control marks and the cycle dropdown. Not in the app yet.
