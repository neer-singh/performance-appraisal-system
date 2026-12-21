# Executive Decision Sheet — Appraisal System Alignment (Leadership, HR & IT)

**Prepared For:** Prangya (Director), HR Leadership & IT Infra  
**Scope:** ~200 Employees | Unified Internal Platform (`AndorTech PeoplePulse` — All 9 Modules) | **All defaults below are configurable/reversible.**

---

## 1. Implementation & Delivery Status (Phases 1–4 Built)
- **Phase 1 (Implemented & Pushed):** Core Platform (`ApiGateway`, `OrgService`, `AppraisalService`, `NotificationService`) + **OKRs & Goals**, **Team Alignment**, **People & Cycles (Admin)**, **Goal Completion Funnel Analytics**
- **Phase 2 (Implemented & Pushed):** **Self-Review**, **Manager Reviews (L1 & L2 Skip-Level)**, **Competency Assessment (`70/30` configurable split)**
- **Phase 3 (Implemented & Pushed):** **360° Feedback (`>= 3` anonymity threshold)**, **Calibration**, **Compensation & Promos (`%`-only, no cap, budget per cycle)**
- **Phase 4 (Implemented & Pushed):** **Growth Plans (PIP — steps with their own dates, Admin approval)** + **Statistical People Analytics (`Polars` + `SciPy` z-scores)**

---

## 2. Product Owner Questions to Confirm in Alignment Meeting

### A. In-House Platform Scope & Core People Data
1. **Employee Master Data Ownership:** Should PeoplePulse serve as our unified internal Employee Directory (Employee ID, Department, Designation, Join Date, Reporting Manager, Work Email), and how should HR manage updates (Admin portal UI, CSV import, or directory sync)?
2. **Core Lifecycle Scope:** Beyond the 9 Appraisal & Talent modules, which employee-lifecycle features belong in v1/v2 (e.g., Onboarding/Confirmation tracking, Probation dates, Document Repository, Org Chart) vs. staying out of scope (Leave, Attendance, Payroll)?
3. **Baseline Import & Priority Reports:** Do we need a one-time CSV/Excel import of historical org hierarchy and past ratings from Day 1, and which executive reports/reminders are highest priority?

### B. SSO & Access Control (`Microsoft Entra ID P1`)
4. **App Registration Approval & Timing:** Local QA runs passwordless on 5 seeded users behind `IUserIdentityResolver`. When will IT approve creating the Entra ID P1 App Registration (`Tenant ID` + `Client ID`) — before QA/UAT or before Production launch?
5. **Domain Allowlist:** Confirm single-tenant restriction (`@andortech.com`) and handling for interns/contractors without M365 seats.
6. **Role Assignment & Reporting Sync:** Should Entra Security Groups drive roles (`Admin`, `Manager`, `Employee`) or should HR manage roles & cycle reporting lines inside our PeoplePulse Admin Portal? *(Entra P1 supports both at $0 extra license cost.)*
7. **MFA & Session Timeouts:** Confirm company Entra P1 Conditional Access / MFA rules and idle timeout for Compensation/PIP views.

### C. Hosting, Dev / QA / Prod Servers & IT Operations
8. **Hosting Location:** Company on-prem server / VM, Azure VM, or dedicated private cloud VM?
9. **3-Environment Separation (`Dev`, `QA/UAT`, `Prod`):** Confirm isolated containers & separate PostgreSQL volumes so UAT never touches live appraisal/compensation records.
10. **Network Access, DNS & SSL:** Internal VPN-only URL (`peoplepulse.andortech.internal`) vs. public HTTPS with Entra SSO + TLS (`peoplepulse.andortech.com`).
11. **Email & Backups:** Confirm internal Microsoft 365 SMTP Relay / Graph Mail credential (`peoplepulse@andortech.com`) for Production (Mailpit captures Dev/QA safely), daily automated PostgreSQL backups, audit retention, and Infra ops ownership.

---

## 3. Proposed Baseline Appraisal Policies (Approve or Adjust)

| # | Policy Area | Proposed Default (Built-In & Reversible) | Reversible Alternatives | Decision Needed |
|---|---|---|---|---|
| 1 | **Cycle Eligibility** | Active full-time staff included in cycle snapshot | Auto-exclude probation (&lt;3–6 mo) / notice period | Confirm eligibility rule |
| 2 | **Goal Weightage** | Must sum to **100.00%** before submission (`DECIMAL(5,2)`) | Allow pro-rated KRAs for mid-year joiners | Confirm `100%` rule |
| 3 | **Goal Lifecycle** | `Draft -> Submitted -> ChangesRequested -> Approved -> Locked` (changes after approval need a manager-approved edit request) | Auto-lock on deadline without L1 approval | Decided 20 Dec 2026 |
| 4 | **Review Routing** | **Employee -> L1 -> L2 Skip-Level** (auto-skips L2 if `L2ManagerId == null`) | Optional L2 sign-off only for extreme ratings | Confirm L2 routing |
| 5 | **L2 Note Privacy** | `L2PrivateNotes` hidden from employees by default | Release summary after calibration lock | Confirm L2 note privacy |
| 6 | **360° Feedback** | Answered by the manager (ADR-019): manager-raised, named, hidden from employee | — | — |
| 7 | **Rating Scale & Split** | **1–5 scale**; **70% KRA + 30% Competency** (configurable via `AppraisalScoring`) | 60/40 or department-specific split | Confirm `70/30` split |
| 8 | **Calibration Curve** | **Guideline Bell Curve (non-forced)** + one calibrated rating + logged audit changes | Strict forced distribution quota | Confirm non-forced curve |
| 9 | **Compensation Privacy** | Stores **Increment `%` (no cap) & Promotion** only — zero raw CTC PII; `L1 -> L2 -> Admin` | Add encrypted CTC bands for Finance/Admin later | Confirm `%`-only rule |
| 10 | **PIP Governance** | **steps with their own start and end dates**, mandatory separate HR/Admin co-sign + employee acknowledgement | Fixed duration or auto-trigger below rating 2 | Confirm co-sign rule |
| 11 | **Mid-Cycle Transfers** | Freeze `cycle_employee_snapshots` at launch; Admin reassigns if needed | Dynamic transfer to incoming L1 immediately | Confirm snapshot rule |

---

## 4. Built-In Governance & Open-Source Guarantees
- **Tamper-Evident Append-Only Audit Trails:** PostgreSQL `BEFORE UPDATE OR DELETE` triggers lock calibration and PIP audit records alongside immutable goal/review `audit_logs`.
- **Zero Self-Approval / Subtree Isolation:** Employees cannot see Manager/peer data; Managers access only their downward reporting chain.
- **100% Open-Source Stack:** Zero per-seat vendor license cost (`.NET 10`, `React`, `shadcn/ui` + Tailwind CSS, `PostgreSQL 16`, `Python 3.14` FastAPI + Polars/SciPy, `RabbitMQ`, `Mailpit` / Org SMTP).
