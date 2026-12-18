# Current responsive behaviour audit (phone to 4K), as of 2026-12-14

Scope: `frontend/` source and the local design docs. Read-only. No project files changed. Counts are from grep and were not checked in a browser, so computed pixel sizes come from class values, not measurement.

## Breakpoints and responsive classes

### Takeaway
The frontend uses Tailwind's default breakpoints (no `screens` override) and nothing wider than `xl`. Responsive coverage is concentrated in the app shell and the 10 pages; `lg:` is the dominant breakpoint, and `2xl`/`3xl` are unused. Every page has responsive classes, but coverage is thin in `ManagerReviewsPage`.

### Cited Findings
- Tailwind config defines only `fontFamily` and `colors` under `theme.extend`. No `screens`, `fontSize`, `maxWidth` or `spacing` overrides, so the default breakpoints apply (sm 640px, md 768px, lg 1024px, xl 1280px, 2xl 1536px, per Tailwind defaults; the installed Tailwind version was not checked) — [frontend/tailwind.config.js](frontend/tailwind.config.js) (whole file, 50 lines).
- Prefix counts across `frontend/src` (`.ts`/`.tsx`, regex over `sm:`/`md:`/`lg:`/`xl:`/`2xl:`/`3xl:`): **sm 27, md 28, lg 46, xl 1, 2xl 0, 3xl 0**. The only `xl:` is `frontend/src/components/ui/Layout.tsx:80` (`'1-xl-2': 'grid-cols-1 xl:grid-cols-2'`).
- Files with responsive classes (line count of matches): AppShell.tsx 13, ui/Layout.tsx 9, CalibrationPage.tsx 9, MyGoalsPage.tsx 9, GrowthPipPage.tsx 8, AnalyticsPage.tsx 7, CompensationPage.tsx 7, SelfReviewPage.tsx 7, AdminPortalPage.tsx 6, Feedback360Page.tsx 5, TeamGoalsPage.tsx 4, ManagerReviewsPage.tsx 2; ui/Button.tsx 2; ui/Card.tsx, ui/Form.tsx, ui/Select.tsx, auth/PasswordLoginGate.tsx, test/UiAndUtils.test.tsx 1 each.
- **Pages with no responsive classes: none.** All 10 files in `frontend/src/pages/` have at least 2 responsive matches. Thinnest is `ManagerReviewsPage.tsx`: only `lg:grid-cols-3` (line 212) and `md:grid-cols-3` for the L2 review (line 348); no `sm:` at all. `MyGoalsPage.tsx` jumps from `sm:` (9 uses) to `lg:` with no `md:`.
- **Components with no responsive classes:** `ui/Table.tsx`, `ui/Modal.tsx`, `ui/Drawer.tsx`, `ui/Tabs.tsx`, `ui/Shell.tsx`, `ui/Feedback.tsx`, `ui/Badge.tsx`, `ui/StatusPill.tsx`, `ui/BrandLockup.tsx`, `charts/EChartBox.tsx`, `layout/NotificationCenter.tsx`, `layout/AccessRequestView.tsx`, `App.tsx`, `context/AuthContext.tsx`, `main.tsx`. Overlays and tabs adapt only through `max-w-*` / `max-w-[85vw]` / `w-[calc(100%-2rem)]`, not breakpoint prefixes.

### Inferences
- `lg` (1024px) is the real layout switch: sidebar appears, mobile strip and drawer disappear, and most two-column grids start. `md` (768px) is used mainly for swapping tables for card lists.
- No rule addresses the 1440px+ or 2560px+ range. At 4K, the layout is the same as at 1024px except for the content cap.

### Gaps
- Not measured in a real browser at any width; all behaviour above is inferred from class strings.

## Fixed widths, caps and container sizes

### Takeaway
The main content column is capped at 1152px (`max-w-6xl`) at every width, which is the biggest 4K issue. Sidebar, drawer and modal widths are fixed. Several page-level widths are hard-coded px values.

### Cited Findings
- Main content cap: `frontend/src/components/layout/AppShell.tsx:481` — `<main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">`. `max-w-6xl` = 72rem = 1152px. At 2560 CSS px wide this leaves about 704px of empty space each side; at 3840 CSS px, about 1344px each side.
- Sidebar: `AppShell.tsx:288` — `hidden w-64 shrink-0 ... lg:flex` (256px, shown only at ≥1024px).
- Header: `AppShell.tsx:370` — `sticky top-0 z-30 flex min-h-16 ... px-4 py-2.5 sm:px-6` (64px min height; wraps via `flex-wrap`).
- Mobile/tablet nav sheet: `AppShell.tsx:306-313` — `<Sheet ... className="justify-between lg:hidden">`.
- Drawer: `frontend/src/components/ui/Drawer.tsx:11` — right side `w-full max-w-xl` (576px); `:12` — left side `w-72 max-w-[85vw]` (288px, capped at 85% viewport).
- Modal: `frontend/src/components/ui/Modal.tsx:26` — default `maxWidthClass = 'max-w-lg'` (512px); `:38` — `w-[calc(100%-2rem)] max-h-[calc(100vh-2rem)]`. The only `maxWidthClass` override found is in a test file (`frontend/src/test/ProductionUtilities.test.tsx:66`, `max-w-2xl`), so production modals appear to use 512px.
- Charts: `frontend/src/components/charts/EChartBox.tsx:11` — `height = 320` default, applied as inline `height: Npx; width: 100%`. Callers pass fixed heights: `AnalyticsPage.tsx:228, 241` (260), `:296` (240); `CalibrationPage.tsx:335` (240), `:876` (260). Charts do not scale with viewport height.
- Page-level fixed widths: `TeamGoalsPage.tsx:277` `relative w-full sm:w-72`; `MyGoalsPage.tsx:516` `min-w-[240px] flex-1`; `CalibrationPage.tsx:158` `min-w-[155px]`, `:196` `min-w-[172px]`; `AppShell.tsx:397` `max-w-[190px] sm:max-w-none`, `:459` `max-w-[180px] sm:max-w-none`.
- Fixed column counts with no breakpoint variant: `CalibrationPage.tsx:336` `grid grid-cols-5 gap-2` (bell-curve band labels, always 5 columns); `CalibrationPage.tsx:532` uses `md:grid-cols-[1.4fr_1fr_1fr_1fr_2fr_auto]` (arbitrary grid below md is one column).
- Login: `frontend/src/components/auth/PasswordLoginGate.tsx:120` `w-[46%]` (side panel, not checked in a browser at any width); `:140` `w-full max-w-sm`.
- `frontend/src/components/layout/AccessRequestView.tsx:100` `mx-auto max-w-2xl` (672px).
- Tabs: `frontend/src/components/ui/Tabs.tsx:32` `inline-flex max-w-full flex-wrap`.

### Inferences
- Nothing caps the 1024px–1152px range differently from 1152px+; the content column is the same at every desktop width above 1152px.
- Sizes below 768px depend on the `w-full`/`min-w-0` defaults; the `min-w-[240px]` and `min-w-[155px]`/`[172px]` values can force horizontal overflow on a 360–390px phone if their parent has no `flex-wrap` (not checked in a browser).

### Gaps
- Actual rendered widths of `min-w-[*]` inside cards on 360–430px were not measured.

## Tables and horizontal scrolling on mobile

### Takeaway
Tables are not scrollable on mobile; they are hidden below 768px and replaced by card lists. Scrolling only happens at 768px and up, and only in the pages that use the raw `<Table>` component. The shared `TableContainer` (which has `overflow-x-auto`) is unused.

### Cited Findings
- Four pages render raw `<Table className="w-full text-left text-sm">` inside a wrapper `<Flex className="hidden overflow-x-auto md:block">`: `AdminPortalPage.tsx:1013, 1081, 1184`; `CalibrationPage.tsx:436`; `CompensationPage.tsx:324`; `TeamGoalsPage.tsx:322`.
- Matching card lists are shown below 768px with `md:hidden`: `AdminPortalPage.tsx:1006, 1057, 1157`; `CalibrationPage.tsx:429`; `CompensationPage.tsx:312`; `TeamGoalsPage.tsx:289`.
- `frontend/src/components/ui/Table.tsx:6-7` — `TableContainer` = `w-full overflow-x-auto`. Grep finds no `TableContainer` usage in `src/pages`.
- Table cells: `Table.tsx:30` header `whitespace-nowrap px-4 py-2.5 text-[11px]`; `:39` cell `px-4 py-3`.
- Coding rules (`docs/CODING_STANDARDS.md:177-178`): "Use responsive Tailwind classes and test desktop plus `390px` mobile layouts." / "Do not add horizontal page overflow or fixed widths that break small screens."
- Coding rule (`docs/CODING_STANDARDS.md:182`): pages must use the `components/ui` `Table*` primitives, not native `<table>`. Grep confirms `<table` only in `ui/Table.tsx`.

### Inferences
- Dense tables (Admin, Calibration, Compensation, TeamGoals) cannot be read on a phone except through the card list, so information density relies on a second, separately maintained markup per table.
- The `<Table>` element itself has no `min-w`, so its scroll width is whatever its contents need.

### Gaps
- Feedback360, GrowthPip, SelfReview, MyGoals, ManagerReviews and Analytics use no `<Table>`; their list or grid layouts were not checked for overflow.

## Fluid type, clamp, root font-size

### Takeaway
Nothing is fluid. There is no `clamp()`, no `vw`/`vh` type sizing, no `@media` rule, and no root `html` font-size. All type is fixed px or Tailwind's fixed rem scale.

### Cited Findings
- `frontend/src/index.css` (83 lines): no `clamp(`, no `@media`, no `@container`, no `html { font-size }`. `body` sets only `font-family`, background and colour (lines 45-56). Heading tokens at lines 58-63 set font family and `letter-spacing: -0.025em` only.
- `index.css:73` — `.text-eyebrow` `text-[11px]`; `:77` `.text-caption` `text-xs`; `:81` `.text-metric` `text-2xl`.
- Type classes used in `frontend/src` (counts): `text-xs` 156, `text-sm` 71, `text-[11px]` 33, `text-[10px]` 12, `text-base` 4, `text-xl` 3, `text-2xl` 3, `text-3xl` 3, `text-lg` 1, `text-[9px]` 1, `text-[13px]` 1.
- `frontend/src/**` `clamp(` and `vw`/`vh` type use: none. The only `vw`/`vh` values are layout: `Drawer.tsx:12` `max-w-[85vw]`, `Modal.tsx:38` `max-h-[calc(100vh-2rem)]`.
- `frontend/index.html:5` — `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` (present). `index.html` has no `html` or `body` font-size; body classes are `bg-[#F4F5F7] text-[#09090B] antialiased`.
- Google Fonts loaded for Inter (400–700), JetBrains Mono (400–600) and Plus Jakarta Sans (600–700) with `display=swap` (`index.html:8-12`).

### Inferences
- The root font size is the browser default (16px), so user font-size settings still scale `rem`-based spacing, but every type size is fixed px/rem and does not grow between breakpoints. At 4K the text is the same size as at 1024px; only the column width changes.
- 10px/11px text (45 uses of `text-[10px]`/`text-[11px]`, plus `text-[9px]` and `text-[13px]`) sits below common minimum-size guidance; none is responsive.

### Gaps
- No measurement of the actual rendered font-size on a 4K display at OS scaling 100–250%.

## Design docs: what they say

### Takeaway
`docs/DESIGN_SYSTEM.md` section 3 is the only document with a breakpoint table, and it uses base/md/lg (768/1024), not sm/xl. `design/stitch/DESIGN.md` gives only 390px and 1440px reference frames. No document defines container widths for 1920px+, a type scale in px that is responsive, or touch targets of 44px. The 4K range is not covered anywhere in the docs found.

### Cited Findings
- `docs/DESIGN_SYSTEM.md:56-62`, section "3. Full Responsive Breakpoints & Adaptive Patterns":
  - Mobile (`base`) `< 768px` (e.g. `375px–430px`): "Top bar with hamburger drawer menu; ... single-column KPI cards; card-based list view replaces dense tables (`md:hidden`); full-width action buttons & bottom/full drawers".
  - Tablet (`md`) `768px – 1023px`: "Collapsible drawer navigation; 2-column KPI summary grid; full horizontal data tables; 2-column KRA/KPI editor".
  - Desktop (`lg+`) `>= 1024px` (`1280px–1440px`): "Fixed `256px` left sidebar with AndorTech logo; 4-column executive KPI grid; 2-column Apache ECharts grid; `576px` slide-over review/timeline drawer".
- `docs/DESIGN_SYSTEM.md:51` — type scale: "Page Title `20–24px semibold`, Section `16–18px semibold`, Card `15px medium`, Body `14px`, Caption `12px`." Code uses `text-xs`/`text-sm` heavily and `text-[11px]`/`text-[10px]` (uncited in the scale); no 15px or 16–18px section style is encoded as a class.
- `docs/DESIGN_SYSTEM.md:52` — spacing: "`4px` base grid (`4, 8, 12, 16, 20, 24, 32px`)".
- `docs/DESIGN_SYSTEM.md:72` — touch: "`min-h-[38px]` interactive controls on mobile". This is the only touch-size value in the docs; `44px` and `48px` do not appear in any design or docs file searched.
- `design/stitch/DESIGN.md:30` — Desktop (`1440px`): "`248px` Obsidian left sidebar, `64px` crisp white top bar, 4-col Bento KPI grid, spacious workspace cards, `540px` drawer."
- `design/stitch/DESIGN.md:31` — Mobile (`390px`): "Sleek Obsidian top bar ... scrollable segmented pill nav, `2x2` Bento KPI cards, stacked card rows, sticky bottom action footer."
- `design/stitch/DESIGN.md:26-27` — headings "`Plus Jakarta Sans` (`24px` SemiBold, `-0.03em` tracking)"; body "`Inter` (`14px` regular, `13px` medium)".
- `design/stitch/DESIGN.md` "Anti-Clipping & Single-Line Guard": header badges "MUST fit cleanly on ONE line without wrapping or truncation".
- `design/figma/README.md:25` — desktop frames at "1440px".
- `docs/CODING_STANDARDS.md:177-178` — "test desktop plus `390px` mobile layouts"; "Do not add horizontal page overflow or fixed widths that break small screens."
- `docs/CONFLUENCE_SYNC_2026-12-14.md` (local mirror of the Confluence sync, 2026-12-14) lists the same `components/ui` primitives and the rule "No native form or table elements in pages", and says nothing about breakpoints.
- Grep for `4K`, `2560`, `1920`, `2xl`, `3xl`, `clamp`, `container` width in `design/` and `docs/`: no breakpoint or container value above 1440px. The grep matched only unrelated text.

### Inferences
- The docs and code disagree in four places:
  1. Sidebar width: docs say 256px (`DESIGN_SYSTEM.md:62`) and the code uses `w-64` (256px, `AppShell.tsx:288`); Stitch says 248px (`DESIGN.md:30`).
  2. Drawer width: `DESIGN_SYSTEM.md:62` says 576px and the code uses `max-w-xl` (576px, `Drawer.tsx:11`); Stitch says 540px.
  3. Tablet navigation: docs say tablet (`md`, 768–1023px) gets a "collapsible drawer navigation". The code shows the drawer and mobile tab strip for everything below `lg` (1024px), not at `md`.
  4. KPI grid: docs say 2 columns at tablet (`md`) and 4 at desktop; code uses `1-sm-2` (sm, 640px) and `lg:grid-cols-4` (e.g. `AnalyticsPage.tsx:192, 350`; `CompensationPage.tsx:278, 682`). The docs' `md` split is not implemented for KPI grids.
- Docs define no max container width. The code's `max-w-6xl` is the only implicit rule.
- Docs' type scale is not reflected in a token set: `index.css` has no size tokens, only the three utilities above.

### Gaps
- Confluence pages (linked from `docs/V1_SYNC_PLAN.md`) were not fetched live; the local mirror `docs/CONFLUENCE_SYNC_2026-12-14.md` was used instead. Any responsive values held only in Confluence are unverified.
- Stitch exports (`design/stitch/screens/`) were not opened; their visible layouts at 390px and 1440px are not checked against the code.

## Mobile navigation (AppShell tab strip) and touch targets

### Takeaway
Below 1024px, navigation is a hamburger that opens a Radix sheet, plus a horizontal scroll strip of tab chips. All computed touch targets are 28–42px; none reach 44px. The strip is unlabeled for scroll position, and it shows every visible tab (up to 10 for admins).

### Cited Findings
- Mobile tab strip: `AppShell.tsx:469` — `<Flex gap="1.5" className="overflow-x-auto border-b border-border bg-white px-4 py-2 lg:hidden">`, rendered only when `!showRestrictedShell` (line 468). Each chip is `MobileQuickTabButton` (`AppShell.tsx:96-105`): `shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs` on the `ghost` Button.
- Hamburger: `AppShell.tsx:355-361` — `<Button size="icon" variant="inverse" aria-label="Open navigation menu">` with `<Menu className="h-5 w-5" />`. `Button.tsx:27`: `size icon` = `min-h-0 p-1.5` (overrides the base `min-h-[38px]`), so the box is about 32px (20px icon + 6px padding each side).
- Mobile header: `AppShell.tsx:349` — `flex ... h-14 ... lg:hidden` (56px). Role/cycle badges shown with `hidden`/`lg:inline`/`sm:inline` at `:372, 381, 405, 427, 438`.
- Sheet nav: `AppShell.tsx:306-344` — `Sheet` with `lg:hidden`; nav `aria-label="Mobile navigation"` at line 334.
- Sidebar nav buttons: `AppShell.tsx:63` — `min-h-[38px] ... text-[13px]` (38px).
- Touch target heights from class strings:
  - Sidebar nav item: 38px (`AppShell.tsx:63`).
  - Mobile tab chip: 38px minimum (base `Button.tsx:6` `min-h-[38px]`, plus `py-1.5`; `ghost` variant does not override height).
  - Button sizes: `sm` 34px (`Button.tsx:25`), default 38px (`:24`), `lg` 42px (`:26`), `icon` ~32px (`:27`).
  - Select: default `min-h-10` = 40px (`Select.tsx:24`); `sm` 34px (`:25`).
  - Tabs trigger: `min-h-[34px]` (`Tabs.tsx:40`).
  - Modal close: `p-1` + `h-5 w-5` icon = ~28px (`Modal.tsx:62-64`). Drawer close: same, ~28px (`Drawer.tsx:95-97`).
  - Notification bell/count: `min-w-[18px]` badge (`NotificationCenter.tsx:192`); bell button size not checked.
- Docs: `docs/DESIGN_SYSTEM.md:72` sets `min-h-[38px]`; no 44px or 48px value appears in any design or docs file searched.

### Inferences
- Touch targets are consistently 34–42px. The 44px WCAG 2.5.5 (AAA) and Apple HIG 44pt guidance are not met by the icon buttons (about 28–32px) or by the 34px `sm` buttons. `docs/DESIGN_SYSTEM.md` section 4 is headed "Standard Component States & Accessibility (WCAG 2.1 AA)" (around line 68) and sets 38px as its only touch value. From general knowledge (not cited from a fetched source), WCAG 2.5.5 (AAA) asks for 44px and WCAG 2.5.8 (AA, WCAG 2.2) asks for 24px; the docs cite WCAG 2.1 AA and do not state which criterion they mean.
- The mobile tab strip uses `overflow-x-auto` with no visible scroll affordance (no fade mask or snap); the active tab is not scrolled into view on load (not checked in code).

### Gaps
- Computed touch sizes are from class strings; no browser measurement. Bell button and other icon-only controls in `NotificationCenter.tsx` and `AppShell.tsx` were not fully checked.

## Pages that hide content on small screens

### Takeaway
Some panels are removed entirely from small viewports (`hidden lg:block`) and replaced by a mobile tab switcher, so on tablets (768–1023px) those panels are only reachable through the switcher.

### Cited Findings
- `CalibrationPage.tsx:328, 360, 413` — panels use `hidden lg:block` unless the mobile view tab matches (`mobileView`).
- `GrowthPipPage.tsx:213, 256` — `hidden lg:block` unless `mobileTab` matches.
- `CalibrationPage.tsx:326, 869` and `AnalyticsPage.tsx:289` use `lg:grid-cols-12`/`lg:grid-cols-2` with no `md:` step.

### Inferences
- Between 768px and 1023px, these pages show a single panel at a time, which is consistent with the phone experience but not with the docs' "2-column" tablet pattern.

### Gaps
- Not checked whether tab switchers in these pages are themselves accessible at 360px (tab label widths).

## Summary of gaps for the design-value discussion

- No breakpoint or container value exists above 1440px in code or docs; the 4K column is capped by `max-w-6xl` (1152px) in `AppShell.tsx:481`.
- Docs (`DESIGN_SYSTEM.md:56-62`) and code disagree on the tablet navigation breakpoint and the tablet KPI grid.
- 44px touch targets are not used anywhere; the docs specify 38px.
- Type is fixed px/rem with no fluid scale; type scale in docs (`DESIGN_SYSTEM.md:51`) is not encoded as tokens.
- Tables on phones are replaced by card lists (duplicate markup); `TableContainer`'s `overflow-x-auto` is unused.
- Not verified: rendered behaviour in a browser, Stitch exports, live Confluence pages.
