# SaaS Benchmark & Open-Source HRMS Research

**Organization Context:** ~200-employee internal organization  
**Research Scope:** All 9 requested Performance Appraisal features benchmarked across leading corporate SaaS platforms (**Lattice, Culture Amp, 15Five, Leapsome, Darwinbox, Keka, BambooHR, Workday**) and open-source HRMS references (**Frappe HR, Horilla, OrangeHRM**).

> Every recommendation marked **"Proposed Default — Reversible"** is designed as a modular configuration or policy table in our architecture so Leadership/HR (Prangya & team) can adjust rules without rewrites.

---

## 1. Executive Summary Matrix Across All 9 Features

| # | Feature | SaaS Leaders Analyzed | Open-Source Refs | Dominant Industry Pattern |
|---|---|---|---|---|
| 1 | **Goal Setting (KRA / KPI)** | Lattice, Leapsome, Darwinbox, Keka, 15Five | Frappe HR, Horilla | Cascading/aligned goals; 100% total weightage validation before submission; Draft -> Review -> Approved -> Locked lifecycle |
| 2 | **Employee Self-Appraisal** | Darwinbox, Keka, BambooHR, Culture Amp | Frappe HR, Horilla | Side-by-side view of agreed KRAs/KPIs + locked targets + employee achievement notes & 1–5 rating; auto-save drafts |
| 3 | **L1 & L2 Manager Reviews** | Darwinbox, Workday, Keka, Lattice | Frappe HR | Sequential routing (Employee -> L1 -> L2); L1 rates independently after self-appraisal; L2 can approve, adjust, or send back |
| 4 | **360-Degree Feedback** | Culture Amp, Lattice, 15Five, Leapsome, Keka | Frappe HR, OrangeHRM (Pro) | Manager-approved peer nominations (3–5 peers); strict minimum rater threshold (>=3) before rendering anonymous aggregate scores/comments |
| 5 | **Competency-Based Assessment** | Leapsome, Lattice, Darwinbox, Keka, Culture Amp | Frappe HR, Horilla | Role/Designation-mapped competency templates (Core Values + Role Skills) evaluated on 1–5 behavioral anchor scale |
| 6 | **Performance Rating & Calibration** | Lattice, Workday, Darwinbox, Culture Amp, Leapsome | Frappe HR (formula) | Weighted composite score (Goals + Competencies); 9-Box or Bell-Curve distribution panel by department/L2 before rating release |
| 7 | **Increment & Promotion Recommendations** | Workday, Leapsome, Lattice, Keka, Darwinbox | *(Custom module)* | Merit matrix (% hike guidelines per rating tier) + budget pool check + multi-stage Finance/HR/Director approval; strict salary field isolation |
| 8 | **PIP (Performance Improvement Plan)** | Lattice, Culture Amp, 15Five, BambooHR, Darwinbox | *(Custom module)* | Pre-PIP evidence log -> SMART 30/60/90-day milestones -> HR + Employee digital acknowledgement -> Bi-weekly check-ins -> Pass/Extend/Exit |
| 9 | **HR Dashboard & Analytics** | Culture Amp, Lattice, Darwinbox, Keka, Leapsome | Frappe HR, Horilla | Cycle completion funnel, department progress, rating distribution vs. target curve, bias/leniency outliers, PIP & budget burn |

---

## 2. Feature-by-Feature Deep Dive & Edge Cases

### Feature 1: Goal Setting (KRA / KPI)
* **Benchmarked Platforms:** **Lattice, Leapsome, Darwinbox, Keka, 15Five** + **Frappe HR, Horilla**
* **How SaaS Platforms Handle It:**
  * **Darwinbox & Keka:** Enforce structural separation between **KRAs** (broad responsibility areas, e.g., *Platform Reliability*) and **KPIs** (measurable metrics under a KRA, e.g., *99.95% API uptime*). Total KRA weightage MUST equal **100%** before submission.
  * **Lattice & Leapsome:** Emphasize cascading alignment (Company -> Department -> Individual), numeric/percentage/currency targets, and mid-cycle progress check-ins.
  * **Frappe HR (Open Source):** Uses Designation-mapped Appraisal Templates with KRA weightages summing to 100% and a hierarchical Goal Tree where sub-goal progress rolls up automatically.
* **Common UX Patterns & State Transitions:**
  * Sticky weightage meter (e.g., `85% / 100% — Add 15% more to submit`).
  * State Machine: `Draft` -> `Submitted` -> (`ChangesRequested` <-> `Submitted`) -> `Approved` -> `Locked`.
  * HR "Unlock with Audit Reason" escape hatch when business priorities shift mid-cycle.
* **Edge Cases:**
  * *New joiners mid-cycle:* Pro-rated cycle eligibility or shorter goal count (minimum 1 KRA vs standard 3–5 KRAs).
  * *Mid-cycle manager transfer:* Cycle snapshot preserves who approved goals originally, while current L1 inherits ongoing reviews.
  * *Decimal weightages:* Floating-point rounding errors (e.g., `33.33 + 33.33 + 33.34`) must use fixed decimal precision (`DECIMAL(5,2)`).
* **Proposed Default — Reversible:**
  * Enforce **3–6 KRAs** recommended (soft warning), **exact 100.00% total KRA weightage** hard guard on submit, **1–5 KPIs per KRA**, and state machine `Draft -> Submitted -> ChangesRequested -> Approved -> Locked`. Configurable per cycle via `AppraisalCycle` settings.

---

### Feature 2: Employee Self-Appraisal
* **Benchmarked Platforms:** **Darwinbox, Keka, BambooHR, Culture Amp** + **Frappe HR, Horilla**
* **How SaaS Platforms Handle It:**
  * **Darwinbox / Keka:** Once the evaluation window opens, goal definitions are **locked** (read-only) so employees cannot move goalposts retroactively. Employees enter achievement evidence, self-rating (1–5), and qualitative reflection per KRA/KPI.
  * **BambooHR / Culture Amp:** Clean split-screen or accordion layout showing previous check-in notes alongside self-review prompts to reduce recency bias.
* **UX Patterns & Edge Cases:**
  * Auto-save every few seconds or on blur; unsaved-changes guard on navigation.
  * Deadline grace period / HR override to allow late submission.
  * Employee cannot edit self-appraisal once submitted unless L1/HR sends it back.
* **Proposed Default — Reversible:**
  * Require goals to be `Approved` (or `Locked`) before self-appraisal opens; self-appraisal requires achievement summary + 1–5 rating per KRA; read-only snapshot of approved goals.

---

### Feature 3: L1 & L2 Manager Reviews
* **Benchmarked Platforms:** **Darwinbox, Workday, Keka, Lattice** + **Frappe HR**
* **How SaaS Platforms Handle It:**
  * **Darwinbox & Workday:** Sequential routing: `SelfSubmitted -> L1Review -> L2Review -> CalibrationReady`.
  * **L1 Manager:** Sees employee's self-appraisal side-by-side, scores each KRA & competency independently, writes strengths/growth areas.
  * **L2 (Skip-Level) Manager:** Reviews both employee self-rating and L1 rating across their org tree. Can **Approve**, **Adjust Rating (with mandatory justification)**, or **Send Back to L1** for recalibration.
* **Security & Privacy Norms (L2 Note Visibility):**
  * Across Workday, Darwinbox, and Lattice, L2 skip-level / calibration notes default to **hidden from the employee** (and optionally hidden from L1 if marked *Confidential HR/L2*) until final release, and private calibration notes are **never** exposed to employees.
* **Edge Cases:**
  * *Employee reports directly to L2 / CEO (no L2 above L1):* Auto-skip `L2Review` stage when `L2ManagerId == null`.
  * *Mid-cycle manager change:* Captured via `cycle_employee_snapshots` at cycle freeze/transition; previous L1 can submit a handover input note while new L1 owns final sign-off.
* **Proposed Default — Reversible:**
  * Sequential `Self -> L1 -> L2` workflow with automatic L2 bypass if the employee has no skip-level manager; L2 private notes visible only to L2 + HR; L1 sees L2 final rating & send-back comments.

---

### Feature 4: 360-Degree Feedback
* **Benchmarked Platforms:** **Culture Amp, Lattice, 15Five, Leapsome, Keka** + **Frappe HR**
* **How SaaS Platforms Handle It:**
  * **Culture Amp & Lattice:** Distinguish between *Peer/Cross-functional*, *Upward (Direct Report -> Manager)*, and *Downward* feedback.
  * **Nomination Workflow:** Employee nominates 3–6 peers -> L1 Manager approves/adds peers -> System dispatches invites.
* **Security & Privacy Norms (Anonymity Thresholds):**
  * **Culture Amp:** Recommends 4–5 minimum respondents for group anonymity; masks individual scores/comments if below threshold.
  * **Lattice & Leapsome:** Default threshold of **3 respondents** per category (e.g., Peer, Direct Report). If `< 3` peer responses are received, scores and comments are **withheld from the employee** (or rolled into an aggregate pool visible only to HR/Manager if policy permits) to prevent re-identification.
  * **15Five:** Emphasizes de-identifying text comments and separating peer feedback from direct manager attribution.
* **Edge Cases:**
  * *Small team (< 3 direct reports for upward feedback):* Do not render upward scores separately; merge into broader peer pool or suppress below threshold.
  * *Retaliatory / inappropriate comment moderation:* HR/L1 screening flag before releasing aggregated 360 summary to employee.
* **Proposed Default — Reversible:**
  * Peer & upward feedback **anonymous to the reviewee**; **hard minimum threshold = 3 submitted responses** before displaying ratings or comments to the employee (`min_360_respondents = 3` configurable in cycle policy). HR retains audit-logged moderation access only for policy violations.

---

### Feature 5: Competency-Based Assessment
* **Benchmarked Platforms:** **Leapsome, Lattice, Darwinbox, Keka, Culture Amp** + **Frappe HR, Horilla**
* **How SaaS Platforms Handle It:**
  * **Leapsome & Lattice:** Maintain a central Competency Library mapped by **Department + Level/Role** (e.g., *Ownership*, *Technical Craft*, *Cross-Team Collaboration*). Each rating tier (1–5) displays **behavioral anchors** so managers grade consistently.
  * **Frappe HR:** Stores Rating Criteria + weightages inside Designation Appraisal Templates.
* **UX Patterns & Edge Cases:**
  * Keep competency count concise (**4–6 competencies** per role) so forms don't suffer survey fatigue.
  * Separate "What" (KRA/KPI results) from "How" (Competencies), e.g., **70% KRA + 30% Competency** configurable split.
* **Proposed Default — Reversible:**
  * 5-point behaviorally anchored scale; default **70% KRA / 30% Competency** weighting (configurable per cycle/level); 4–6 core + role competencies per employee.

---

### Feature 6: Performance Rating & Calibration
* **Benchmarked Platforms:** **Lattice, Workday, Darwinbox, Culture Amp, Leapsome** + **Frappe HR**
* **How SaaS Platforms Handle It:**
  * **Lattice & Darwinbox:** Provide a **Calibration Workspace** showing:
    1. Auto-computed system score -> mapped to Rating Band (1–5).
    2. Actual department distribution vs. reference Bell Curve (e.g., 10% Exceeds+, 20% Exceeds, 55% Meets, 10% Developing, 5% Needs Improvement).
    3. **9-Box Grid** (Performance vs. Potential) for talent mapping.
  * **Culture Amp:** Highlights manager leniency/severity outliers and demographic fairness checks without forcing rigid quota firing.
* **Edge Cases:**
  * *Calibration lock:* Once HR locks calibration, L1/L2 cannot retroactively alter scores; employees see only **Final Calibrated Rating** (not pre-calibration raw draft disputes).
* **Proposed Default — Reversible:**
  * 5-tier rating scale (`1` Needs Improvement to `5` Exceptional); **guideline distribution (non-forced curve)** during calibration; every manual calibration override logs `old_rating`, `new_rating`, `reason`, and `actor_id` in immutable `audit_logs`.

---

### Feature 7: Increment & Promotion Recommendations
* **Benchmarked Platforms:** **Workday, Leapsome, Lattice, Keka, Darwinbox**
* **How SaaS Platforms Handle It:**
  * **Workday / Leapsome / Keka:** Managers recommend **Increment %** (and optional Promotion target role) against a **Merit Matrix** tied to calibrated rating + budget pool. Multi-level approval (`L1 -> L2 -> HR -> Finance/Director`).
* **Security & Privacy Norms (Salary / Increment Protection):**
  * **Strict RBAC + Column/Service Isolation:** Appraisal reviewers/performance admins who do not hold `CompensationViewer` / `HRCompAdmin` privilege see **only Increment % and Rating**, NEVER raw CTC/salary figures!
  * Increment letters are generated only after final approval and delivered directly to the employee's private portal with view/download audit trails.
* **Edge Cases:**
  * *Budget overrun:* Real-time warning when department recommended increment pool exceeds allocated % budget.
  * *Promotion vs. Merit split:* Separate merit hike % from promotion adjustment % for clean reporting.
* **Proposed Default — Reversible:**
  * **Store only Increment % and Promotion Recommendation in AppraisalService** (never raw CTC/salary figures in Phase 1–3; payroll/CTC stays isolated or encrypted in a dedicated `CompensationRead` scope). Approval chain: `L1 Recommend -> L2 Review -> HR & Director Final Sign-off`.

---

### Feature 8: PIP (Performance Improvement Plan)
* **Benchmarked Platforms:** **Lattice, Culture Amp, 15Five, BambooHR, Darwinbox**
* **How SaaS Platforms Handle It:**
  * **Structured 5-Stage Lifecycle:**
    1. `Draft` (Manager + HR draft specific performance gaps, SMART milestones, support resources, 30/60/90-day timeline)
    2. `HRAssigned / Review` (HR validates legal/fairness checklist before employee sees it)
    3. `Acknowledged / Active` (Kickoff meeting + employee digital sign-off timestamp)
    4. `CheckIns` (Structured weekly/bi-weekly progress logs)
    5. `Closed` (`Successful`, `Extended`, or `Unsuccessful`)
* **Security & Privacy Norms:**
  * PIP records are **strictly confidential** to Employee, L1, L2, and HR (`PII / Sensitive HR`). Peers and unrelated managers NEVER see PIP flags.
* **Proposed Default — Reversible:**
  * Default **60-day PIP** (30/60/90 options), mandatory HR co-approval before activation, mandatory bi-weekly check-in logs, and immutable audit trail of acknowledgement & outcomes.

---

### Feature 9: HR Dashboard & Analytics
* **Benchmarked Platforms:** **Culture Amp, Lattice, Darwinbox, Keka, Leapsome** + **Frappe HR, Horilla**
* **How SaaS Platforms Handle It:**
  * **Operational Funnel:** Track real-time % of employees in `Not Started`, `Draft`, `Submitted`, `ChangesRequested`, `Approved`, `Locked` by department and manager.
  * **People Science & Fairness (Python Analytics):**
    * Rating distribution histograms per department & manager (detecting harsh/lenient raters via z-score / distribution skew).
    * Goal weightage compliance & overdue SLA alerts.
    * 360° completion rates & anonymity-safe aggregate theme trends.
* **Architecture Norm:**
  * Heavy statistical aggregations (Polars/Pandas + SciPy) run in an internal-only analytics engine behind the API Gateway, enforcing strict RBAC (L1 sees only own team; L2 sees subtree; HR sees org-wide).
* **Proposed Default — Reversible:**
  * Phase 1 delivers **Goal Completion Funnel + Department Progress** powered by Python `AnalyticsService` (`Polars` + `psycopg`), gated behind `.NET ApiGateway` for `HR` and `Manager` roles (team-scoped for managers, org-wide for HR).

---

## 3. Cross-Cutting Security, Privacy & Governance Norms

| Concern | Industry Standard (Workday / Darwinbox / Culture Amp / Lattice) | Our Baseline Rule (Proposed Default — Reversible) |
|---|---|---|
| **Mid-Cycle Manager Change** | Snapshot active reporting line at cycle launch/milestone; route handover notes cleanly | `cycle_employee_snapshots` captures `l1_manager_id`, `l2_manager_id`, `department_id` per cycle; HR can reassign mid-cycle with audit trail |
| **360° Anonymity** | Minimum 3–5 respondents before revealing peer/upward ratings or comments | Hard backend threshold `min_respondents = 3`; API refuses to serialize unmasked respondent IDs or `<3` pools |
| **L2 Skip-Level Notes** | Private to L2/HR by default; separated from employee-facing review summary | Separate `l2_private_notes` column/table with strict ABAC filter; never returned on employee endpoints |
| **Salary / Increment Data** | Isolated from general Talent/Performance UI; field-level encryption + audit log on view | Store only `increment_percentage` in appraisal tables; raw compensation masked unless explicit `CompAdmin` scope |
| **Auditability** | Immutable audit log for all state changes, unlocks, and rating overrides | Append-only `audit_logs` table (no UPDATE/DELETE) recording `actor_id`, `role`, `action`, `entity_id`, `before_json`, `after_json`, `reason`, `timestamp` |
| **Access Control (IDOR)** | Every read/write verifies user relationship to target employee | Gateway validates OIDC JWT + internal secret; Services enforce ABAC via OrgService reporting-tree check |
