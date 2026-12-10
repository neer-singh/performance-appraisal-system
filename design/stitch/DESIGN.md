# Design System — AndorTech PeoplePulse

## Brand Identity & Aesthetic Direction
- **Organization:** AndorTech (`andortech.com`) — IT consulting, engineering, and talent transformation.
- **Visual Tone:** High-trust corporate HR SaaS (inspired by Lattice, Linear, and Stripe Dashboard). Crisp `1px` borders, generous whitespace, calm `#F8FAFC` slate canvas, `#FFFFFF` elevated cards, and **AndorTech Crimson Red** (`#DC2626` / logo mark `#E9292D`) for primary actions and active navigation.
- **Logo Integration:** Top-left sidebar and centered SSO card display the official **AndorTech** geometric red-triangle + `#242021` charcoal wordmark (`andortech-logo.svg`).

## Color Tokens
- **Canvas Background:** `#F8FAFC`
- **Card / Drawer Surface:** `#FFFFFF`
- **Subtle Panel / Table Header:** `#F1F5F9`
- **Border:** `#E2E8F0`
- **Primary Text:** `#0F172A`
- **Secondary Text:** `#475569`
- **Muted Text:** `#64748B`
- **Primary Brand CTA (AndorTech Red):** `#DC2626` (hover `#B91C1C`, soft tint `#FEF2F2`, soft border `#FECACA`)
- **Semantic Status Pills:**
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
- **Desktop (`1440px`):** `256px` fixed left sidebar, `64px` sticky top bar (cycle selector, role pill, Dev QA switcher, SSO button), 4-column KPI cards, 2-column ECharts grid, `560px` slide-over review/timeline drawer.
- **Tablet (`768px`):** Slide-over sidebar drawer, 2-column KPI cards, responsive data tables.
- **Mobile (`390px`):** Hamburger menu button, stacked header controls, sticky bottom/top `100%` weightage meter, single-column KRA cards & KPI inputs, mobile card list replacing dense tables, full-screen drawer/modals.
