# Design System — AndorTech PeoplePulse (`shadcn/ui` + Obsidian-Rail & Tactile Bento)

## Core Architecture: Commercial HR SaaS Built Fast on `shadcn/ui`
- **Popular React Library Foundation (`shadcn/ui` + Tailwind CSS + Lucide Icons + TanStack Table + Apache ECharts):** Every view uses standard, composable **`shadcn/ui`** primitives (`Card`, `Badge`, `Button`, `Tabs`, `Table`, `Sheet`, `Select`, `Progress`, `Input`, `Textarea`) with minimal custom CSS overrides — enabling fast React delivery while preserving our signature Obsidian-Rail + Bento visual identity.
- **NO Glassmorphism / NO Blurry Frost / NO Generic Pink M3 Tints:** Architectural contrast between a sleek **Obsidian Charcoal navigation rail (`#18181B`)**, crisp **Platinum Stone canvas (`#F4F5F7`)**, and clean **`shadcn/ui` white Bento cards (`#FFFFFF`, `1px solid #E4E4E7`, `16px` radius, `rounded-2xl`, matches the app)**.
- **Menu (nine requirement topics plus Admin):** `Goal Setting` | `Self-Appraisal` | `Manager Reviews` | `360 Degree Feedback` | `Competency Assessment` | `Rating & Calibration` | `Increment & Promotion` | `Performance Improvement Plan (PIP)` | `Human Resources (HR) Dashboard` | `Admin`. Employees see five of them, managers nine, Admin all ten.
- **Controls:** select has a down arrow, search a magnifier, date a calendar, read only a grey box (list per screen: `CONTROLS.md`).
- **Official AndorTech Brand Logo (`andortech-logo.svg`):** Crisp white rounded pill in Desktop sidebar (`#18181B` header + `26x26px` white icon box on Mobile) featuring the overlapping crimson `#E9292D` + charcoal `#242021` right triangle + bold crimson `AndorTech` + `PEOPLEPULSE`.

## Color Tokens
- **Navigation Sidebar (Obsidian Charcoal):** `#18181B` (`hover: #27272A`, active nav pill: `#27272A` with `3px` left `#E9292D` crimson indicator bar + `#FFFFFF` text)
- **Workspace Canvas (Platinum Stone):** `#F4F5F7`
- **Bento Cards & Slide-Over Drawer:** `#FFFFFF` (`border: 1px solid #E4E4E7`, shadow: `0 1px 3px rgba(16,24,40,0.04), 0 8px 24px -6px rgba(16,24,40,0.06)`)
- **Soft Recessed Wells (Progress Tracks / Segmented Tabs / Search):** `#ECEEF2`
- **Primary Brand Accent (AndorTech Crimson):** `#E9292D` (`hover: #DC2626`, soft badge bg `#FEF2F2`, text `#B91C1C`, border `#FECACA`)
- **Secondary Accent (Cobalt / Indigo for Skip-Level Tree):** `#4338CA` (`bg #EEF2FF`, `border #C7D2FE`)
- **Ink Hierarchy:** Primary `#09090B`, Secondary `#52525B`, Muted `#71717A`
- **Semantic Status Pills (Single-line `whitespace-nowrap`):**
  - `Draft`: `#F4F4F5` / `#3F3F46`
  - `Submitted`: `#EFF6FF` / `#1D4ED8`
  - `ChangesRequested`: `#FFFBEB` / `#B45309`
  - `Approved`: `#ECFDF5` / `#047857`
  - `Locked`: `#F5F3FF` / `#6D28D9`

## Typography & Layout Discipline
- **Headings:** `Plus Jakarta Sans` (`24px` SemiBold, `-0.03em` tracking)
- **Body / Controls:** `Inter` (`14px`)
- **Only these two fonts.** Sizes: 12, 14, 16, 24px.
- **One set of shapes:** panel (`rounded-2xl`, 1px border), box (`rounded-xl`, `p-4`), control (`rounded-lg`, `px-3 py-2`, 14px). Gaps are 8, 16 or 24px.
- **One component for every screen size:** each screen is a single HTML page; only flex, grid and breakpoints change it. No component exists only for mobile or only for desktop (the menu is hidden behind the hamburger below 1024px).
- **Tables:** one table. Below 768px (7+ columns: below 1280px) each row stacks as label and value.
- **Anti-Clipping & Single-Line Guard:** Every header badge (`Role: Admin`, `FY 2026-27 (Active)`) MUST fit cleanly on ONE line without wrapping or truncation. All input and table text MUST have enough column width so zero words cut off mid-word. Every action button uses ONE clean icon (never double `+ +`).
- **Desktop (`1440px`):** `256px` Obsidian left sidebar (`w-64`, matches the app and `docs/DESIGN_SYSTEM.md`), `64px` crisp white top bar, 4-col Bento KPI grid, spacious workspace cards, `576px` drawer (`max-w-xl`). Full breakpoints and container rules: `docs/DESIGN_SYSTEM.md` > Responsive.
- **Mobile (`390px`):** the same header wraps: hamburger, logo, bell and sign-out icon, then cycle dropdown and user type. Cards stack.
