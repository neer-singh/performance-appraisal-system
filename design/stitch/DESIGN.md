# Design System — AndorTech PeoplePulse

## Brand Identity & Aesthetic Direction
- **Organization:** AndorTech (`andortech.com`) — IT consulting, engineering, and talent transformation.
- **Visual Tone:** High-trust corporate HR SaaS (inspired by Lattice, Linear, and Stripe Dashboard). Crisp `1px` borders, generous whitespace, calm `#F8FAFC` slate canvas, `#FFFFFF` elevated cards, and **AndorTech Crimson Red** (`#DC2626` / logo mark `#E9292D`) for primary actions and active navigation.
- **Logo Integration:** Top-left sidebar (`256px` desktop, slide-over drawer on tablet/mobile) displays the official **AndorTech** geometric red-triangle + `#242021` charcoal wordmark (`andortech-logo.svg`) and subtle `PEOPLEPULSE APPRAISALS` subtitle.

## Role Model & Navigation
- **3 Roles Only:** `Admin` (Prangya Mishra), `Manager` (Niraj Singh & Kavita Rao under Niraj), `Employee` (Aarav Mehta & Priya Nair under Kavita).
- **Top Header:** Active Cycle pill (`FY 2026-27 Annual Appraisal (Active)`), Crimson `Role: <Role>` pill, and clean **Switch User** selector (zero SSO / zero password login wall).

## Color Tokens
- **Canvas Background:** `#F8FAFC`
- **Card / Drawer Surface:** `#FFFFFF`
- **Subtle Panel / Table Header:** `#F1F5F9`
- **Border:** `#E2E8F0`
- **Primary Text:** `#0F172A`
- **Secondary Text:** `#475569`
- **Muted Text:** `#64748B`
- **Primary Brand CTA (AndorTech Red):** `#DC2626` (hover `#B91C1C`, soft tint `#FEF2F2`, soft border `#FECACA`)
- **Role / Reporting Badges:**
  - `Admin`: bg `#FEF2F2`, text `#B91C1C`, border `#FECACA`
  - `Manager` / `Skip-Level (L2+)`: bg `#EEF2FF`, text `#4338CA`, border `#C7D2FE`
  - `Direct (L1)`: bg `#FEF2F2`, text `#B91C1C`, border `#FECACA`
  - `Employee`: bg `#F1F5F9`, text `#334155`, border `#E2E8F0`
- **Semantic Status Pills:**
  - `NotStarted`: bg `#F8FAFC`, text `#475569`, border `#CBD5E1`
  - `Draft`: bg `#F1F5F9`, text `#334155`, border `#CBD5E1`
  - `Submitted`: bg `#EFF6FF`, text `#1D4ED8`, border `#BFDBFE`
  - `ChangesRequested`: bg `#FFFBEB`, text `#B45309`, border `#FDE68A`
  - `Approved`: bg `#ECFDF5`, text `#047857`, border `#A7F3D0`
  - `Locked`: bg `#F5F3FF`, text `#6D28D9`, border `#DDD6FE`

## Typography
- **UI Sans:** `Inter, system-ui, sans-serif`
- **Tabular Numbers / Weightages:** `JetBrains Mono` or `Inter` with `tabular-nums`
- **Page Heading:** `22px` SemiBold, `-0.02em`
- **Card Title:** `15px` SemiBold
- **Body / Table:** `14px` Regular, `12px` labels

## Responsive Layout Rules
- **Desktop (`1440px`):** `256px` fixed left sidebar, `64px` sticky top bar (cycle selector, role pill, Switch User selector), 4-column KPI cards, 2-column chart grid, `560px` slide-over review/timeline drawer.
- **Tablet (`768px`):** Slide-over sidebar drawer, 2-column KPI cards, responsive data tables.
- **Mobile (`390px`):** Hamburger menu button, stacked header controls, sticky `100%` weightage meter, single-column KRA cards & KPI inputs, stacked card list replacing dense tables, full-width buttons (`min-h-[38px]`).
