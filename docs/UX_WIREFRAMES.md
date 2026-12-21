# UX Wireframes & End-to-End Flows (All 9 Features)

## 1. End-to-End Appraisal Lifecycle Flow

```mermaid
flowchart TD
    C["HR Creates & Activates Cycle<br/>(Snapshots Org Tree)"] --> G["Feature 1: Goal Setting (KRA/KPI)<br/>Draft -> Submitted -> Approved -> Locked"]
    G --> SA["Feature 2: Self-Appraisal<br/>(Phase 2)"]
    G --> F360["Feature 4: 360° Feedback<br/>Min 3 Peer Threshold (Phase 3)"]
    SA --> L1["Feature 3: L1 Manager Review<br/>+ Feature 5: Competencies (Phase 2)"]
    F360 --> L1
    L1 --> L2["Feature 3: L2 Skip-Level Review<br/>(Auto-skip if no L2) (Phase 2)"]
    L2 --> CAL["Feature 6: Rating & Calibration<br/>Calibrated Rating & Bell Curve (Phase 3)"]
    CAL -->|Low Rating / Risk| PIP["Feature 8: PIP Workflow<br/>30/60/90 Days (Phase 4)"]
    CAL -->|Approved| INC["Feature 7: Increment % & Promotion<br/>L1->L2->HR->Director (Phase 3)"]
    G --> ANA["Feature 9: HR Dashboard & Analytics<br/>(Phase 1 Funnel + Phase 4 SciPy)"]
```

---

## 2. Feature 1 Detailed Wireframes (Implemented in Phase 1)

### Screen 1A: Employee — My Goals (`/goals`)
```text
+------------------------------------------------------------------------------+
| [PeoplePulse]  | Active Cycle: FY 2026-27 [Active] | Role: Employee | [Dev]  |
+----------------+-------------------------------------------------------------+
| > My Goals     |  My Goals — FY 2026-27 Annual Appraisal      [Status: Draft] |
|   Team Goals   |  +-------------------------------------------------------+ |
|   HR Ops       |  | Weightage: [==================>---] 80.00% / 100.00%  | |
|   Analytics    |  | Add 20.00% more weightage to enable submission        | |
|                |  | [Timeline]  [+ Add KRA]  [Save Draft]  [Submit Goals*] | |
|                |  +-------------------------------------------------------+ |
|                |                                                             |
|                |  +-- KRA 1: Platform Reliability & Scalability [40.00%] ----+ |
|                |  | Description: Improve API availability & p99 latency    | |
|                |  | KPIs:                                                  | |
|                |  | - API Uptime          | Target: 99.95  | Unit: %  [x]  | |
|                |  | - Checkout p99        | Target: <180   | Unit: ms [x]  | |
|                |  | [+ Add KPI]                              [Delete KRA]  | |
|                |  +--------------------------------------------------------+ |
|                |                                                             |
|                |  +-- KRA 2: Delivery Excellence & Mentorship [40.00%] ----+ |
|                |  | ...                                                    | |
|                |  +--------------------------------------------------------+ |
+----------------+-------------------------------------------------------------+
* Submit button opens confirmation modal; Activity & Feedback drawer slides from right.
```

### Screen 1B: L1 / L2 Manager — Team Goals Review (`/team-goals`)
```text
+------------------------------------------------------------------------------+
| Team Goals & Review Queue (Direct Reports)                                   |
| [Total: 4]  [Pending Review: 2]  [Changes Requested: 1]  [Approved: 1]       |
+------------------------------------------------------------------------------+
| Employee           | Dept        | Weightage | Status           | Action     |
|--------------------+-------------+-----------+------------------+------------|
| Rakesh Mandal      | Engineering | 100.00%   | [Submitted]      | [Review >] |
| Priya Nair         | Engineering | 100.00%   | [Approved]       | [View >]   |
| Rohan Kulkarni     | Engineering | 75.00%    | [Draft]          | [View >]   |
+------------------------------------------------------------------------------+
Drill-down Review Drawer / Page:
  - Read-only KRAs & KPIs + Weightage total badge
  - [Request Changes] -> Modal requiring mandatory review comment
  - [Approve All]     -> Optional note -> Transitions to Approved + triggers email
```

### Screen 1C: HR Operations & Goal Analytics (`/hr-ops`, `/analytics`)
```text
+------------------------------------------------------------------------------+
| HR Operations — Cycles & Governance                                          |
| [+ Create Cycle]                                                             |
| Active Cycle: FY 2026-27  | Goal Window: Apr 1 - Apr 30 | [Snapshot: 10 emp] |
| Governance Queue:                                                            |
| - Rakesh Mandal [Approved]  -> [Unlock Goals] (Modal requires audit reason)    |
+------------------------------------------------------------------------------+
| Goal Analytics Dashboard (Powered by Python AnalyticsService)                |
| [Completion: 62.5%] [Submitted/Approved: 5/8] [Avg KRAs: 3.4] [100% Valid]   |
| +-----------------------------------+ +------------------------------------+ |
| | ECharts: Goal Status Funnel       | | ECharts: Dept Goal Progress (%)    | |
| | Draft -> Submitted -> Approved    | | Engineering |=========| 75%        | |
| +-----------------------------------+ +------------------------------------+ |
+------------------------------------------------------------------------------+
```

---

## 3. Wireframe Blueprints for Phases 2–4 (Features 2–9)
- **Feature 2 (Self-Appraisal):** Two-column accordion per KRA: left column shows locked KRA/KPI targets; right column has Achievement Summary textarea, Evidence links, and 1–5 Self-Rating selector.
- **Feature 3 (L1/L2 Reviews):** Three-column comparison matrix (`Employee Self` | `L1 Rating & Notes` | `L2 Review & Private Note toggle`).
- **Feature 4 (360° Feedback):** Manager/Admin: type-to-search "About whom" and "Ask these people", note, results list. Everyone: "Feedback asked of you" with rating and comment. The employee sees no results.
- **Feature 5 (Competencies):** Expandable behavioral anchor tooltips per 1–5 pill (`1: Developing`, `3: Consistently Meets`, `5: Role Model`).
- **Feature 6 (Calibration):** One calibrated rating (1 to 5) + ECharts Bell Curve overlay (`Actual vs Target %`) + inline rating override modal with mandatory justification.
- **Feature 7 (Increment & Promotion):** Merit guideline badge (`Suggested: 8%–12%`) + Increment % numeric input + Promotion toggle + Budget pool progress bar (`Used 10.2% / 11.0%`). **Zero raw CTC fields displayed.**
- **Feature 8 (PIP):** Stepper (`Draft -> HR Review -> Employee Sign-off -> Check-ins -> Outcome`) with bi-weekly milestone tracker.
