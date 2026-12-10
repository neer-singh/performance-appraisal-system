# Executive Decision Sheet — Appraisal System Alignment (Prangya & HR)

**Prepared For:** Prangya (Director) & HR Leadership  
**Scope:** ~200 Employees | All 9 Appraisal Modules | **All defaults below are configurable/reversible.**

---

## 1. What We Are Building (4-Phase Rollout)
- **Phase 1 (Ready Now):** Core Platform + **Goal Setting (KRA/KPI)** + Manager Approval + HR Cycle Control + Real-Time Goal Analytics
- **Phase 2:** **Self-Appraisal**, **L1 & L2 Manager Reviews**, **Competency Assessment**
- **Phase 3:** **360° Feedback**, **Rating Calibration (9-Box / Bell Curve)**, **Increment % & Promotion Recommendations**
- **Phase 4:** **Performance Improvement Plans (PIP)** + **Statistical HR Analytics (Bias/Distribution)**

---

## 2. Proposed Baseline Policies (Approve or Adjust in 1 Meeting)

| # | Policy Area | Proposed Default (Industry Best Practice) | Reversible Alternatives | Decision Needed |
|---|---|---|---|---|
| 1 | **Goal Weightage** | Must sum to **100.00%** before submission (3–6 KRAs recommended) | Allow equal-weighted goals or min 1 KRA for new joiners | Confirm `100%` rule |
| 2 | **Goal Lifecycle** | `Draft -> Submitted -> ChangesRequested -> Approved -> Locked` (HR can unlock with audit reason) | Auto-lock on cycle deadline without L1 approval | Confirm HR unlock rule |
| 3 | **Review Routing** | **Employee -> L1 Manager -> L2 Skip-Level** (auto-skips L2 if none exists) | Optional L2 sign-off (only when rating >=4 or <=2) | Confirm L2 on all vs. exceptions |
| 4 | **L2 Note Privacy** | L2 calibration/skip-level notes hidden from employee by default | Share summary notes after calibration release | Confirm L2 privacy |
| 5 | **360° Anonymity** | Peer & upward feedback anonymous; **min 3 respondents** required to show scores | Attributed (non-anonymous) peer feedback or min 4 | Confirm `min = 3` threshold |
| 6 | **Rating Scale & Split** | **1–5 scale**; **70% KRA + 30% Competency** composite score | 60/40 or role-based split (Tech vs Sales) | Confirm scale & split |
| 7 | **Calibration Curve** | **Guideline distribution (non-forced curve)**; overrides require audit reason | Strict forced bell curve | Confirm non-forced curve |
| 8 | **Increment Privacy** | Appraisal module stores **Increment % & Promotion only** (no raw CTC visible to reviewers) | Include CTC bands for Department Heads only | Confirm `%`-only rule |
| 9 | **PIP Duration** | **60-day default** (30/60/90 options), mandatory HR co-sign & bi-weekly check-ins | Fixed 30 or 90 days | Confirm 30/60/90 options |
| 10 | **Mid-Cycle Transfers** | Freeze reporting tree snapshot at cycle launch; HR can reassign if needed | Auto-transfer to new L1 immediately | Confirm snapshot approach |

---

## 3. Governance & Audit Guarantees Built-In
- **Zero Silent Edits:** Every goal approval, change request, HR unlock, and rating override writes to an **append-only audit log** (actor, timestamp, before/after, reason).
- **Zero Self-Approval / IDOR:** Employees cannot view peers' goals or approve their own; managers see **only their reporting tree**.
- **100% Open-Source Stack:** Zero per-seat SaaS licensing fees (`.NET 10`, `React`, `PostgreSQL 16`, `Python FastAPI`, `RabbitMQ`, `Keycloak`).
