# Design System — Corporate HR SaaS UI

**Design Philosophy:** Calm, high-trust, executive clarity inspired by Lattice, Linear, and Stripe Dashboard. Warm neutral canvas, crisp borders, high-contrast typography, semantic status pills, and zero visual clutter.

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
| `--brand-primary` | `#2563EB` (Blue 600) | Primary CTAs, active nav, focus rings |
| `--brand-hover` | `#1D4ED8` (Blue 700) | Primary button hover |
| `--brand-soft` | `#EFF6FF` (Blue 50) | Active nav pill background, info banners |

### Semantic Status Colors & Pills

| Status | Pill Bg | Pill Text | Border | Meaning |
|---|---|---|---|---|
| `Draft` | `#F1F5F9` | `#334155` | `#CBD5E1` | Editable by employee |
| `Submitted` | `#EFF6FF` | `#1D4ED8` | `#BFDBFE` | Awaiting L1/L2 review |
| `ChangesRequested` | `#FFFBEB` | `#B45309` | `#FDE68A` | Returned by manager with feedback |
| `Approved` | `#ECFDF5` | `#047857` | `#A7F3D0` | Signed off by manager |
| `Locked` | `#F5F3FF` | `#6D28D9` | `#DDD6FE` | Frozen for evaluation; HR unlock only |

---

## 2. Typography & Spacing

- **Font Family:** `Inter, system-ui, -apple-system, sans-serif` (UI) + `JetBrains Mono, monospace` (numeric weightages, percentages, employee codes — `tabular-nums` enabled).
- **Scale:**
  - Page Title: `24px / 1.5rem`, `font-semibold`, `-0.02em`
  - Section Title: `18px / 1.125rem`, `font-semibold`
  - Card Title: `15px / 0.9375rem`, `font-medium`
  - Body / Table Cell: `14px / 0.875rem`, `leading-5`
  - Caption / Label: `12px / 0.75rem`, `font-medium`
- **Spacing Scale:** 4px base grid (`4, 8, 12, 16, 24, 32px`). Cards use `p-5` (`20px`) or `p-6` (`24px`), `rounded-xl`, `border border-slate-200`, subtle `shadow-xs`.

---

## 3. Layout Grid & Shell

- **Left Sidebar (`240px` fixed on `lg+`, collapsible drawer on mobile):**
  - Brand header ("PeoplePulse" / Internal Appraisal)
  - Role-aware navigation groups:
    - *Workspace:* My Goals, Self-Appraisal *(Phase 2)*, 360° Feedback *(Phase 3)*
    - *Leadership:* Team Goals *(L1/L2)*, Calibration *(Phase 3)*, PIPs *(Phase 4)*
    - *HR Operations:* Cycles & Governance *(HR)*, Goal Analytics *(HR/Manager)*
- **Top Bar (`64px` height):**
  - Active Cycle Pill (`FY 2026-27 Annual Appraisal • Active`)
  - Current Role Badge (`Employee` / `L1 Manager` / `L2 Manager` / `HR Admin`)
  - **Dev Mode Persona Switcher** (clearly badged `DEV MODE` — lets QA switch between Employee, L1, L2, HR without re-login)

---

## 4. Standard Component States & Accessibility (WCAG 2.1 AA)

- **Empty State:** Centered icon + concise explanation + single primary CTA (e.g., *"No KRAs added yet. Start with 3–5 focused outcomes totaling 100% weightage."* + `+ Add First KRA`).
- **Loading State:** Skeleton cards/rows matching exact layout dimensions (no jarring layout shifts).
- **Error State:** Accessible `role="alert"` inline banner with actionable retry button and preserved user input.
- **Weightage Guard Bar (Sticky):** Always visible above or below KRA list:
  - `< 100%` or `> 100%`: Amber/Red progress bar + exact delta (`85.00% / 100% — Add 15.00% to submit`) + Submit button disabled with tooltip.
  - `== 100.00%`: Emerald bar + `100.00% Ready to Submit` + Submit button enabled.
- **Keyboard & Focus:** All modals/drawers trap focus, support `Escape` close, and enforce `focus-visible:ring-2 focus-visible:ring-blue-600`.
