# Google Stitch -> Figma Workflow Guide (AndorTech PeoplePulse)

This guide tracks the **AndorTech-branded responsive UI** generated in **Google Stitch** (`stitch.google.com`) using `design/stitch/DESIGN.md`, aligned with the 3-role + Admin Portal Phase 1 app.

---

## 4 Core Screens (Desktop `1440px` + Mobile `390px`)

1. **Employee — My Goals (KRA/KPI):**
   - Left sidebar with AndorTech logo + `My Goals (KRA/KPI)` active crimson highlight + dimmed Phases 2–4 roadmap items.
   - Top bar with `FY 2026-27 Annual Appraisal (Active)`, `Role: Employee`, and `Switch User: Aarav Mehta (Employee)`.
   - Sticky `100.00%` Weightage Progress Bar (`80.00%` amber state or `100.00%` emerald state), `+ Add KRA`, `Save Draft`, and crimson `Submit for Approval` CTA.
   - KRA cards with weightage badges and nested measurable KPI rows (`Metric`, `Target`, `Unit`, `Measurement Source`).

2. **Manager — Team & Tree Goals (`Niraj` & `Kavita`):**
   - Multi-level visibility: **Niraj Singh (Manager)** sees **Kavita Rao** (`Direct (L1)`, Manager badge, `Approved`) + **Aarav Mehta** (`Skip-Level (L2+)`, `Draft`) + **Priya Nair** (`Skip-Level (L2+)`, `Submitted`).
   - 4 KPI summary cards (`Total Reports`, `Pending Review`, `Changes Requested`, `Approved / Locked`), search bar, desktop table + mobile stacked cards, and right slide-over Review Drawer (`Approve All` + amber `Request Changes`).

3. **Admin Portal (`Prangya Mishra` — `Admin`):**
   - Header CTAs (`+ Add User`, crimson `+ Create Appraisal Cycle`), 4 Org KPI cards (`Total Users: 5`, `Admins: 1`, `Managers: 2`, `Employees: 2`), and 3 tabs (`Users & Reporting Hierarchy`, `Appraisal Cycles`, `Goal Governance & Unlock`).
   - Users table showing 3 role badges, `Reports To (L1)`, `Skip-Level (L2)`, and `Edit Role / Manager` action (enforcing every Employee has an assigned Manager while Managers can report under another Manager).

4. **Goal Analytics (`Admin` & `Manager`):**
   - 4 KPI metric cards (`Goal Completion Rate %`, `Submitted / Approved`, `Avg KRAs / User`, `100% Weightage Valid`).
   - Side-by-side responsive cards: **Goal Status Funnel** bar chart and **Department Goal Progress** stacked horizontal bar chart (`Engineering`, `Product & QA`).

---

## Live Cloud Stitch Project (Generated)
- **Project URL:** https://stitch.google.com/projects/3752809045002922642
- **Project Title:** `AndorTech PeoplePulse — Performance Appraisal`
- **Design System Asset:** `assets/a985a9a2b4364e4dbba97fe7570332ee`

### Generated Screens (4 Desktop + 4 Mobile = 8 Responsive Screens)

| Screen | Device | Screen ID |
|---|---|---|
| Employee My Goals (KRA/KPI) | Desktop | `6d8d26c03a504c53a60ec16b7249c59a` |
| Employee My Goals (KRA/KPI) | Mobile (`390px`) | `3b68ee4294c842c89c4408b6fdc1169a` |
| Manager Team & Tree Goals (Review Drawer) | Desktop | `e5f4c3e3e08e4c2393a30cc739424270` |
| Manager Team & Tree Goals | Mobile (`390px`) | `00a28b42890a493a9e96a6fedf0ac5a3` |
| Admin Portal (Hierarchy & Governance) | Desktop | `f1c3ce0570f843bca8323cdb051ea695` |
| Admin Portal | Mobile (`390px`) | `1db4334b0b4a4adfbfd02e311a01fbf5` |
| Goal Analytics | Desktop | `777b65d26ace4b10bd170dcf792b0154` |
| Goal Analytics | Mobile (`390px`) | `74d04509be8844f9819df64ba90e8e3f` |

## Export from Stitch -> Figma
1. Open the **AndorTech PeoplePulse** project in **https://stitch.google.com**.
2. Review both Desktop (`1440px`) and Mobile (`390px`) screens.
3. Click **Export -> Copy to Figma** on any screen and paste (`Ctrl+V`) onto your Figma canvas.
4. Drop in `design/figma/assets/andortech-logo.svg` for crisp vector branding.
