# Stitch ↔ App Sync Status (2026-12-14)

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
| 07 Calibration | Labelled 9-box (Low/Moderate/High potential × performance), roster with reasons, session-required banner | Named boxes (Star, Core, …), Lock Calibration button |
| New screens | **Request Access** (Pending users), **Access Requests** admin tab, Notification Center drawer, Activity & Feedback drawer | Not designed |

## Stitch features not built yet (backlog)

| Screen | Stitch shows | Status |
| --- | --- | --- |
| 01 OKRs & Goals | Collapsible KRA accordion with KPI table and per-KPI weight | App uses always-open KRA forms |
| 07 Calibration | `Lock Calibration` action for the roster | App calibrates per review |
| 10 People Analytics | Department progress bars, leadership hierarchy progress, `Export Report` | Department section present; no export |

As-built screenshots of every role: see the PeoplePulse product walkthrough deck.
