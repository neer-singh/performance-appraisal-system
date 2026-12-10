# Next Phase Carryover Handoff (Phases 2–4)

## Phase 2: Self-Appraisal + L1/L2 Reviews + Competency Assessment
1. **Database Additions (`appraisal_db`):**
   - `competency_frameworks` & `competency_items` (role/department-mapped, 4–6 items, 1–5 behavioral anchors)
   - `appraisal_reviews` (cycle + employee overall state: `NotStarted -> SelfDraft -> SelfSubmitted -> L1Submitted -> L2Submitted (auto-skip if L2ManagerId is null) -> Calibrated`)
   - `goal_self_ratings` (achievement summary, evidence links, 1–5 self score per KRA)
   - `manager_kra_ratings` & `competency_ratings` (L1 & L2 scores)
   - `l2_private_notes` (strict ABAC: visible ONLY to L2 & HR, never returned on employee endpoints)
2. **Backend Rules:**
   - Auto-lock `GoalPlan` (`Approved -> Locked`) when cycle enters Self-Appraisal phase.
   - Sequential routing check using `OrgService` `cycle_employee_snapshots`.
   - Configurable composite formula (default `70% KRA + 30% Competency`, reversible).
3. **Frontend Screens:**
   - `SelfAppraisalPage`: Side-by-side locked KRA targets + self achievement & 1–5 ratings + competency form.
   - `ManagerReviewPage`: Three-column view (`Employee Self` | `L1 Assessment` | `L2 Review & Private Note`).

## Phase 3: 360° Feedback + Calibration + Increment % & Promotion
- `Feedback360`: Peer nomination -> L1 approval -> anonymous responses with **hard `min_respondents >= 3` threshold** before rendering to reviewee.
- `Calibration`: 9-Box & ECharts distribution overlay; every manual rating override writes `audit_logs`.
- `Increment & Promotion`: Store `increment_percentage` and promotion target ONLY in `AppraisalService` (no raw CTC columns).

## Phase 4: PIP + Statistical HR Analytics
- `PIP`: 30/60/90-day milestones, HR co-sign before activation, employee digital sign-off, strict PII confidentiality.
- `AnalyticsService`: SciPy z-scores for manager leniency/severity bias, distribution fit vs guideline curve, PIP & budget burn analytics.
