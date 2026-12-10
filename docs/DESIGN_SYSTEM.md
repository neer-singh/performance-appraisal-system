# Design System — AndorTech PeoplePulse (Corporate HR SaaS)

**Brand Alignment:** Derived directly from the official **AndorTech** vector logo (`frontend/public/andortech-logo.svg`):
- **AndorTech Crimson Mark:** `#E9292D` / `#F7212C` (`red-600` `#DC2626` for accessible WCAG AA white-text buttons)
- **AndorTech Ink Charcoal:** `#242021` (primary brand mark paired with `#0F172A` Slate 900 UI ink)
- **Canvas & Surfaces:** Calm executive neutrals (`#F8FAFC` canvas, `#FFFFFF` cards, `1px #E2E8F0` borders)

---

## 1. Color Palette (Tailwind / CSS Variables)

| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#F8FAFC` (Slate 50) | Main application background |
| `--bg-surface` | `#FFFFFF` | Cards, tables, drawers, modals |
| `--bg-subtle` | `#F1F5F9` (Slate 100) | Table headers, secondary panels |
| `--border-default` | `#E2E8F0` (Slate 200) | 1px crisp card & divider borders |
| `--text-primary` | `#0F172A` (Slate 900) | Headings, primary metrics, body |
| `--text-secondary` | `#475569` (Slate 600) | Descriptions, table sub-labels |
| `--text-muted` | `#64748B` (Slate 500) | Timestamps, helper text |
| `--brand-primary` | `#DC2626` (Red 600, derived from `#E9292D`) | Primary CTAs, active nav accent, focus rings |
| `--brand-hover` | `#B91C1C` (Red 700) | Primary button hover |
| `--brand-soft` | `#FEF2F2` (Red 50) | Active sidebar pill background |
| `--brand-ink` | `#242021` | Official AndorTech wordmark charcoal |

### Semantic Status Colors & Pills (Kept Distinct from Brand Red)

| Status | Pill Bg | Pill Text | Border | Meaning |
|---|---|---|---|---|
| `Draft` | `#F1F5F9` | `#334155` | `#CBD5E1` | Editable by employee |
| `Submitted` | `#EFF6FF` | `#1D4ED8` | `#BFDBFE` | Awaiting L1/L2 review |
| `ChangesRequested` | `#FFFBEB` | `#B45309` | `#FDE68A` | Returned by manager with feedback |
| `Approved` | `#ECFDF5` | `#047857` | `#A7F3D0` | Signed off by manager |
| `Locked` | `#F5F3FF` | `#6D28D9` | `#DDD6FE` | Frozen for evaluation; HR unlock only |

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
