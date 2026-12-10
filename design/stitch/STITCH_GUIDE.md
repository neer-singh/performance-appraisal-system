# Google Stitch -> Figma Workflow Guide (AndorTech PeoplePulse)

This guide walks you through generating the complete **AndorTech-branded responsive UI** in **Google Stitch** (`stitch.withgoogle.com`) using the exact `design/stitch/DESIGN.md` system matched to your official AndorTech logo, and exporting directly into **Figma**.

---

## Step 1: Connect Your Gmail / API Key to Google Stitch
1. Open **`https://stitch.withgoogle.com`** in your browser and sign in with your Gmail account.
2. *(For Stitch MCP inside Antigravity)* Go to **Stitch Settings -> API Keys**, create an API key, and set it in PowerShell:
   ```powershell
   [Environment]::SetEnvironmentVariable("STITCH_API_KEY", "YOUR_KEY_HERE", "User")
   ```
   Then start a **new** Antigravity session (which automatically loads `C:\Users\pc\.gemini\config\mcp_config.json` with both `stitch` and `figma` MCP).

---

## Step 2: Load the AndorTech Design System into Stitch
- **In Stitch Web UI:** Create a new project titled **"AndorTech PeoplePulse — Performance Appraisal"** and paste `design/stitch/DESIGN.md` into the Design System / Theme instructions (or upload `design/figma/assets/andortech-logo.svg`).
- **Via Antigravity Stitch MCP (new session):** Ask the agent:
  > *"Create a Stitch project 'AndorTech PeoplePulse', upload `design/stitch/DESIGN.md` with `upload_design_md` + `create_design_system_from_design_md`, and generate both DESKTOP (1440px) and MOBILE (390px) responsive screens using the prompts in `design/stitch/STITCH_GUIDE.md`."*

---

## Step 3: Screen Prompts (Desktop + Mobile Responsive)

### Screen 1: AndorTech-Only SSO Login (`DESKTOP` & `MOBILE`)
> "Generate a responsive AndorTech PeoplePulse SSO login screen using the AndorTech Design System (`#F8FAFC` canvas, `#FFFFFF` centered card with `1px #E2E8F0` border, `#DC2626` AndorTech crimson CTA button). Top of card shows the red-triangle AndorTech logo and 'PeoplePulse — Performance Appraisal System'. Include a soft blue info banner: 'Company-Only Single Sign-On — Restricted exclusively to verified @andortech.com corporate accounts', a subtle inline 403 domain-restriction error alert preview, and primary crimson button 'Sign in with AndorTech SSO'."

### Screen 2: Employee — My Goals KRA/KPI (`DESKTOP` & `MOBILE`)
> "Generate a responsive Employee My Goals (KRA/KPI) screen in AndorTech PeoplePulse. Desktop has a `256px` left white sidebar with the AndorTech logo, active `#FEF2F2` red-tinted nav item 'My Goals (KRA/KPI)', and dimmed roadmap items (Self-Appraisal, L1/L2, 360°, Calibration, PIP). Top bar shows active cycle pill 'FY 2026-27 Annual Appraisal (Active)' and 'Role: Employee'. Main canvas has a sticky 100.00% Weightage Progress Bar (emerald `#10B981` when 100%, amber when <100%) with '+ Add KRA', 'Save Draft', and crimson '#DC2626' 'Submit for Approval' CTA. Below are 3 KRA cards with weightage badges (`40.00%`, `35.00%`, `25.00%`) and nested measurable KPI rows (Metric, Target, Unit, Measurement Source). Ensure mobile (`390px`) stacks controls cleanly with a hamburger menu and full-width buttons."

### Screen 3: L1/L2 Manager — Team Goals & Review Drawer (`DESKTOP` & `MOBILE`)
> "Generate a responsive Manager Team Goals & Reviews screen in AndorTech PeoplePulse. Include 4 KPI summary cards (Total Reports: 4, Pending Review: 1, Changes Requested: 1, Approved: 1), search bar, and employee table (Aarav Mehta Submitted, Priya Nair Approved, Rohan Kulkarni Draft 80%, Vikram Desai ChangesRequested). On desktop show a right slide-over review drawer with read-only KRAs/KPIs, amber 'Request Changes' button (opens mandatory comment modal), and emerald 'Approve All' button. On mobile (`390px`) render employee rows as clean stacked cards."

### Screen 4: HR Operations & Goal Analytics (`DESKTOP` & `MOBILE`)
> "Generate a responsive HR Operations & Goal Analytics dashboard in AndorTech PeoplePulse. Top row has 4 KPI cards (Goal Completion Rate %, Submitted/Approved count, Avg KRAs, 100% Weightage Valid). Middle row has 2 chart cards: Goal Status Funnel bar chart and Department Goal Progress stacked horizontal bar chart (Engineering, Product & Design). Bottom section has Appraisal Cycle Activate & Audit-Logged Unlock governance table with crimson/neutral action buttons."

---

## Step 4: Export from Stitch -> Import into Figma
1. Inside **Google Stitch** (`stitch.withgoogle.com`), review the Desktop & Mobile screens until the AndorTech crimson/slate theme looks great.
2. Click **Export -> Copy to Figma** (or **Export -> Figma / Design** directly from Stitch's top-right toolbar on each screen).
3. Open **Figma** (`figma.com`, logged into your Gmail/AndorTech account) and **Paste (`Ctrl+V`)** onto your Figma canvas — Stitch pastes native Auto Layout frames and editable text/vector layers!
4. Drop in `design/figma/assets/andortech-logo.svg` for the exact crisp vector AndorTech logo and optionally sync `design/figma/tokens.json` via Tokens Studio.
