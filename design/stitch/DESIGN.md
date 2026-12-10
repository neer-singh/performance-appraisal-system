# Design System — AndorTech PeoplePulse v2 (Obsidian-Rail & Tactile Bento)

## Aesthetic Direction: Obsidian-Rail + Precision Bento UI (Mercury / Linear / Attio Inspired)
- **NO Glassmorphism / NO Blurry Frost / NO Generic Pink M3 Tints:** Replaces flat boxes and blurry transparency with **architectural contrast** — a sleek dark **Obsidian Charcoal navigation rail (`#18181B`)** paired with a crisp **Platinum Alabaster workspace (`#F4F5F7`)** and **Tactile Elevated White Bento Cards (`#FFFFFF`)**.
- **Soft Tactile Micro-Depth (Modernized Neumorphic Touches):** Recessed `#ECEEF2` segmented tab wells and weightage tracks with crisp `#FFFFFF` raised active pills (`0 2px 6px rgba(15,23,42,0.08)`), clean `1px solid #E4E4E7` borders, and `16px` card radii.
- **Official AndorTech Brand Logo (`andortech-logo.svg`):** Displayed inside a crisp white pill header in the dark Obsidian sidebar (or light header bar on mobile): **exact overlapping two-tone right-triangle mark** (top crimson `#E9292D` + bottom charcoal `#242021`) next to the bold geometric `#F7212C` **AndorTech** wordmark, paired with `PEOPLEPULSE` subtitle.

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
- **Body / Controls:** `Inter` (`14px` regular, `13px` medium)
- **Numbers / Metrics / Weightages:** `JetBrains Mono` (`tabular-nums`)
- **Anti-Clipping & Single-Line Guard:** Every header badge (`Role: Admin`, `FY 2026-27 (Active)`, `Switch User: ...`) MUST fit cleanly on ONE line without wrapping or truncation. All KPI input/table text MUST have enough column width so zero words cut off mid-word. Every action button uses ONE clean icon (never double `+ +`).
- **Desktop (`1440px`):** `248px` Obsidian left sidebar, `64px` crisp white top bar, 4-col Bento KPI grid, spacious workspace cards, `540px` drawer.
- **Mobile (`390px`):** Sleek Obsidian top bar (`#18181B`) with white AndorTech mark pill + hamburger button, scrollable segmented pill nav, `2x2` Bento KPI cards, stacked card rows, sticky bottom action footer.
