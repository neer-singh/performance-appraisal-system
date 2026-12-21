# Design System — AndorTech PeoplePulse (Corporate HR SaaS)

**Brand Alignment:** Derived directly from the official **AndorTech** vector logo (`frontend/public/andortech-logo.svg`):
- **AndorTech Crimson Mark:** `#E9292D` / `#F7212C` (`red-600` `#DC2626` for accessible WCAG AA white-text buttons)
- **AndorTech Ink Charcoal:** `#242021` (brand mark) paired with `#09090B` UI ink
- **Canvas & Surfaces:** Calm zinc neutrals (`#F4F5F7` canvas, `#FFFFFF` cards, `1px #E4E4E7` borders); see the token table below

---

## 1. Color Palette (Theme Tokens)

The single source of truth is the `:root` block in `frontend/src/index.css` (shadcn/ui convention, RGB channels).
`frontend/tailwind.config.js` exposes each variable as a Tailwind colour, so `bg-primary/10`, `text-muted-foreground`,
`border-border` all follow the theme. Charts and canvas code read the same variables via `themeColor()` in
`frontend/src/lib/theme.ts`. Components must never hard-code hex colours.

| Token (CSS var / Tailwind) | Default | Usage |
|---|---|---|
| `background` | `#F4F5F7` | Page canvas |
| `foreground` | `#09090B` | Headings, primary text |
| `card` / `popover` | `#FFFFFF` | Cards, modals, sheets, dropdown menus |
| `primary` / `primary-hover` / `primary-strong` | `#E9292D` / `#DC2626` / `#B91C1C` | AndorTech crimson CTAs, active states, focus `ring` |
| `secondary` / `secondary-hover` | `#4338CA` / `#3730A3` | Cobalt accents (L2, analytics) |
| `muted` / `muted-foreground` | `#F4F5F7` / `#52525B` | Subtle panels / secondary text |
| `subtle-foreground` / `placeholder` | `#71717A` / `#A1A1AA` | Helper text, captions / input placeholders |
| `accent` | `#ECEEF2` | Hover wells, segmented-control track |
| `border` / `border-strong` / `divider` | `#E4E4E7` / `#D4D4D8` / `#F4F4F5` | Card & input borders / hover borders / row dividers |
| `row-hover` | `#FAFAFA` | Table row hover |
| `sidebar` / `sidebar-hover` / `sidebar-deep` | `#18181B` / `#27272A` / `#242021` | Obsidian rail, brand ink |
| `overlay` | `#09090B` | Modal / sheet backdrop (used at `/40`) |
| `chart-info` / `chart-warning` / `chart-success` | `#2563EB` / `#D97706` / `#10B981` | ECharts series |

Neutral greys use Tailwind `zinc` only (never `slate`). Status/semantic tints (emerald, amber, red, blue, indigo
`-50/-200/-700`) remain Tailwind palette classes.

### Semantic Status Colors & Pills (Kept Distinct from Brand Red)

| Status | Pill Bg | Pill Text | Border | Meaning |
|---|---|---|---|---|
| `Draft` | `#F1F5F9` | `#334155` | `#CBD5E1` | Editable by employee |
| `Submitted` | `#EFF6FF` | `#1D4ED8` | `#BFDBFE` | Awaiting L1/L2 review |
| `ChangesRequested` | `#FFFBEB` | `#B45309` | `#FDE68A` | Returned by manager with feedback |
| `Approved` | `#ECFDF5` | `#047857` | `#A7F3D0` | Signed off by manager |
| `Locked` | `#F5F3FF` | `#6D28D9` | `#DDD6FE` | Frozen for evaluation; changes need an approved edit request |

---

## 2. Typography & Spacing

- **Font Family:** `Inter, system-ui, -apple-system, sans-serif` (UI) + `JetBrains Mono, monospace` (`tabular-nums` for weightages, percentages, employee codes).
- **Scale:** Page Title `20–24px semibold`, Section `16–18px semibold`, Card `15px medium`, Body `14px`, Caption `12px`.
- **Spacing Scale:** `4px` base grid (`4, 8, 12, 16, 20, 24, 32px`), `rounded-xl` cards, `1px` crisp borders.

---

## 3. Full Responsive Breakpoints & Adaptive Patterns

| Breakpoint | Width | Layout Behavior |
|---|---|---|
| **Mobile (`base`)** | `< 768px` (e.g., `375px–430px`) | Top bar with hamburger drawer menu; stacked cycle & persona controls; single-column KPI cards; card-based list view replaces dense tables (`md:hidden`); full-width action buttons & bottom/full drawers |
| **Tablet (`md`)** | `768px – 1023px` | Collapsible drawer navigation; 2-column KPI summary grid; full horizontal data tables; 2-column KRA/KPI editor |
| **Desktop (`lg+`)** | `>= 1024px` (`1280px–1440px`) | Fixed `256px` left sidebar with AndorTech logo; 4-column executive KPI grid; 2-column Apache ECharts grid; `576px` slide-over review/timeline drawer |

---

## 4. Standard Component States & Accessibility (WCAG 2.1 AA)

- **Empty State:** Centered icon + concise explanation + single primary CTA (`+ Add First KRA`).
- **Loading State:** Dimension-matched skeleton cards.
- **Error State:** `role="alert"` inline banner with actionable guidance.
- **Sticky Weightage Bar:** Amber `< 100%`, Crimson `> 100%`, Emerald `== 100.00%` (Submit button locked until `100.00%`).
- **Touch & Focus:** `min-h-[38px]` interactive controls on mobile, `Escape` closes drawers/modals, `focus-visible:ring-2 focus-visible:ring-red-600`.

## Responsive (phone to 4K)

Design targets in CSS pixels: phone 375, tablet 768, laptop 1024, desktop 1440, wide 1920, 4K 2560. A 3840px panel is 3840 CSS px only at 100% OS scaling; at 150% it is 2560 and at 200% it is 1920. Test at 100%, 150% and 200%.

| Token | Value | Where |
|---|---|---|
| Breakpoints | sm 640, md 768, lg 1024, xl 1280, 2xl 1536, 3xl 1920, 4xl 2560 | `tailwind.config.js` |
| Page max-width | 96rem (1536px) | `max-w-page` |
| Page padding | `clamp(1rem, 2.5vw, 3rem)` | `--page-pad` in `index.css` |
| Fluid label / body / h1 / display | `clamp(0.75rem…0.8125rem)` / `clamp(0.875rem…1rem)` / `clamp(2rem…2.75rem)` / `clamp(2.5rem…3.5rem)` | `text-fluid-*` in `tailwind.config.js` |
| Touch target (coarse pointer) | 44px minimum | `index.css` `@media (pointer: coarse)` |
| Sidebar | 256px (`w-64`), shown from `lg` | `AppShell.tsx` |

The 1536px cap, the 1920/2560 breakpoints and the fluid type values are recommendations from `reports/Responsive design values mobile to 4K.md`, not published standards.
