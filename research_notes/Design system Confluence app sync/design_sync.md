# Design system: Confluence vs app vs repo docs (sync audit, 2026-12-14)

Scope: Confluence page 04 (id 129564673, space PAS, version 5, last edit 2026-12-13 "Synced with repo 55b043a"), design/stitch/DESIGN.md, docs/DESIGN_SYSTEM.md, design/stitch/SYNC_STATUS.md, STITCH_GUIDE.md, docs/CONFLUENCE_SYNC_2026-12-14.md, docs/V1_SYNC_PLAN.md, docs/DECISION_LOG.md (ADR-016), frontend/src/index.css, tailwind.config.js, components/ui/*, components/layout/AppShell.tsx, frontend/index.html, frontend/src/pages. Read-only; no project files changed.

Caveat: the working tree has uncommitted edits (Form.tsx, several pages, previewData.ts). Findings describe the working tree, not the last commit.

## 1. What the Confluence page says the design system contains

### Takeaway
Confluence page 04 is an index and status page, not a full spec. It names the design system (shadcn/ui pattern, Obsidian-Rail + Tactile Bento), points to the Stitch canvas, the repo docs and PNG exports, and carries a "Stitch vs App" status block. Tokens, components and most rules live in design/stitch/DESIGN.md and docs/DESIGN_SYSTEM.md, which the page links to. The tokens and component lists are not in the page body itself.

### Cited findings
- Page body (fetched via getConfluenceContent, markdown, detail=full): links to Stitch canvas https://stitch.google.com/projects/18380257087496049862; design/stitch/DESIGN.md; docs/DESIGN_SYSTEM.md; design/stitch/STITCH_GUIDE.md; design/stitch/screens/; design/figma/tokens.json. Links point at the GitHub branch `feat/phase1-foundation-and-goals`, not a pinned commit.
- Page says "every screen is built from the shared frontend/src/components/ui library (shadcn pattern on Radix primitives) and the central theme tokens in frontend/src/index.css; no native form controls or hard-coded colours remain" (ADR-016, 2026-12-14).
- Page says the Stitch vs App status is: fixed in app (active nav hover, goals KRA/KPI summary cards, analytics funnel labels); app ahead of Stitch (renamed/grouped nav, notification bell, tabbed admin portal with Access Requests, reworked 9-box, Request Access, Notification Center, Activity screens); Stitch not built (collapsible KRA rows, Lock Calibration, analytics Export Report).
- Page says "all 20 screens". The screen PNG folder has 23 files (00 sign-in, 01-10 desktop and mobile, 11 Feedback to Give, 12 IDP). STITCH_GUIDE lists 12 desktop plus 9 mobile entries, plus the sign-in row, so the count of "20" does not match the files.
- DESIGN.md (repo) documents, in order: architecture (shadcn/ui primitives Card, Badge, Button, Tabs, Table, Sheet, Select, Progress, Input, Textarea; Tailwind; Lucide; TanStack Table; Apache ECharts); colour tokens (#18181B rail, #F4F5F7 canvas, #FFFFFF cards with 1px #E4E4E7 border and 16px radius, #ECEEF2 wells, #E9292D crimson, #4338CA cobalt, ink #09090B/#52525B/#71717A, five status pills Draft/Submitted/ChangesRequested/Approved/Locked with hex pairs); typography (Plus Jakarta Sans 24px SemiBold, -0.03em; Inter 14/13px; JetBrains Mono tabular-nums); layout (desktop 1440px: 248px sidebar, 64px top bar, 4-col KPI grid, 540px drawer; mobile 390px: 2x2 KPI, sticky footer); a single-line header badge rule; and the ten-item nav list.
- docs/DESIGN_SYSTEM.md (repo) documents: token table (same values as index.css); status pills on a slate palette (#F1F5F9/#334155 etc.) while also stating "Neutral greys use Tailwind zinc only (never slate)"; typography (Inter UI, JetBrains Mono numbers, 20-24px page title); breakpoints (mobile <768px, tablet 768-1023, desktop lg+ with 256px sidebar and 576px drawer); component states (empty, loading skeleton, role=alert error, sticky weightage bar colours, min-h-[38px] touch targets, focus-visible:ring-red-600).
- docs/CONFLUENCE_SYNC_2026-12-14.md (repo) is a section-by-section Confluence change pack. Its design items: replace the slate palette table with the token table, add a "UI component library" page from CODING_STANDARDS §5, update coding standards with Button/Card/typography rules, and add the Stitch access-request screens. Its component list: Select/FormSelect, Input, Textarea, Checkbox, Label, FormField, Table*, Card, Section, PageShell, Stack, FormGrid, FormActions, Modal, Sheet/Drawer, SegmentedTabs; Button variants primary, secondary, success, success-soft, warning, amber, danger, danger-ghost, link, ghost, inverse, cobalt; sizes sm, default, lg, icon.

### Inferences
- The Confluence page is a summary that depends on repo docs. Its tokens and rules are not in Confluence itself, so a reader of the page alone cannot check the app against the design system.
- The Confluence page content was converted lossily (metadata lossyConversion=true, lostFeatures=["ac:structured-macro"]). Some macro content may be missing from the page body. Not verified against the Confluence UI.

### Gaps
- Confluence child pages linked from page 04 (Obsidian-Rail + shadcn/ui Component Tokens, id 129302550; Screen Inventory & Responsive Flows, id 129400875) were not read. Their content is unverified here.
- The Confluence page does not have a component list or token list of its own.

## 2. Does the app follow the documented rules?

### Takeaway
Colour and component rules are largely followed. All hex values for the UI sit in index.css, pages use no native form or table elements, and the Tailwind config maps theme tokens. Typography and layout numbers in the docs conflict with each other and are not fully reflected in the code. Several documented items are stale (header switcher, font loading, card radius, sidebar width).

### Cited findings
- Colours: a hex-code search of frontend/src (.ts/.tsx/.css, excluding tests) found hex values only in frontend/src/index.css (the :root token block). Status pills (components/ui/StatusPill.tsx, lib/appraisalUtils.ts GOAL_STATUS_STYLES) use Tailwind palette classes (bg-zinc-100, bg-blue-50, bg-amber-50, bg-emerald-50, bg-violet-50), not the hex pairs in DESIGN.md or DESIGN_SYSTEM.md. Draft uses zinc, which follows DESIGN_SYSTEM's "zinc only" rule and contradicts its own slate status table.
- tailwind.config.js exposes every token from index.css (background, primary with hover/strong, secondary, muted, accent, border, sidebar, chart tokens are in CSS only). Legacy aliases obsidian, platinum, crimson, cobalt are kept.
- Token values in index.css match the DESIGN.md and DESIGN_SYSTEM.md token tables (#F4F5F7, #09090B, #E9292D, #DC2626, #B91C1C, #4338CA, #3730A3, #52525B, #71717A, #A1A1AA, #ECEEF2, #E4E4E7, #D4D4D8, #F4F4F4/#F4F4F5, #FAFAFA, #18181B, #27272A, #242021, #2563EB, #D97706, #10B981).
- Native controls: grep of frontend/src/pages and components found no native input/select/textarea/button/table in pages. Native input/textarea appear only inside components/ui/Form.tsx (wrappers, allowed). Native button only in components/ui/Button.tsx.
- Component layer: components/ui contains Badge, BrandLockup, Button, Card, Drawer, Feedback, Form, Layout, Modal, Select, Shell, StatusPill, Table, Tabs, index.ts. There is no Progress, Sheet, Checkbox or Label file. Drawer is used in place of Sheet. Radix is used for Select, Modal/Drawer and Tabs per ADR-016. Lucide and TanStack Table were not checked. ECharts is present in the built bundle (dist/assets/echarts-*.js).
- Card (components/ui/Card.tsx): rounded-2xl (16px), border-border, bg-card, shadow matching DESIGN.md's shadow. This matches DESIGN.md (16px) and not DESIGN_SYSTEM.md (rounded-xl, 12px).
- Desktop sidebar (components/layout/AppShell.tsx): w-64 (256px), shown at lg. This matches DESIGN_SYSTEM.md (256px) and not DESIGN.md (248px).
- Typography: index.css sets h1-h3 to Plus Jakarta Sans with letter-spacing -0.025em. DESIGN.md says -0.03em. Body is Inter. tailwind.config.js has font-mono for JetBrains Mono.
- Font loading: frontend/index.html loads Inter, JetBrains Mono and Plus Jakarta Sans from fonts.googleapis.com. docs/V1_SYNC_PLAN.md lists "self-hosted fonts" as an agreed UX fix (not done).
- Nav: AppShell.tsx labels match the ten DESIGN.md nav names exactly (OKRs & Goals, Team Alignment, People & Cycles, Self-Review, Manager Reviews, 360° Feedback, Calibration & 9-Box, Compensation & Promos, Growth Plans (PIP), People Analytics) and adds groups "Goals & Alignment" and "Reviews & Talent". Stitch still uses old names (My Goals, Self-Appraisal, Team & Admin, HR Analytics) per SYNC_STATUS.
- Pages: frontend/src/pages has 10 files (AdminPortalPage, AnalyticsPage, CalibrationPage, CompensationPage, Feedback360Page, GrowthPipPage, ManagerReviewsPage, MyGoalsPage, SelfReviewPage, TeamGoalsPage). Page titles use some labels that differ from nav (e.g. AnalyticsPage title "People Analytics & Org Pulse").
- Stale rules still in DESIGN.md: the single-line header rule lists "Switch User: ..." as a required badge. ADR-018 (password sign-in) removes the switcher in production; the switcher remains only in Development mode per ADR-017 and the sync pack. The Confluence "Stitch vs App" block mentions the switcher as app-only local-dev.
- Stale rule in DESIGN_SYSTEM.md: focus-visible:ring-red-600, while the ring token is #E9292D (minor).
- Breakpoint claims (DESIGN_SYSTEM.md: md:hidden card lists, 2-column KRA editor at md) were not verified in pages.

### Inferences
- The app follows the token and component rules more closely than the Stitch rules. The documents that disagree (DESIGN.md vs DESIGN_SYSTEM.md on radius, sidebar width, letter-spacing, status pill palette, header switcher) are the drift that a reader will hit first.

### Gaps
- Not verified: Lucide icon usage, TanStack Table usage in pages, all mobile breakpoint behaviour, exact spacing scale in code, the 12 Button variants and 3 sizes listed in the sync pack (Button.tsx not read in full).

## 3. Screen inventory: Confluence and repo docs vs app

### Takeaway
Nine of the ten Stitch modules plus sign-in map to app screens. Two Stitch screens (Feedback to Give and Development Plan/IDP) have no app page. Several app screens are not in any Stitch screen. The Confluence count of "20 screens" does not match the 23 PNG files.

### Cited findings
| Stitch screen (screens/ file) | App counterpart | Status |
|---|---|---|
| 00 Sign In | PasswordLoginGate.tsx (ADR-018) | Built |
| 01 OKRs & Goals | MyGoalsPage.tsx | Built; Stitch collapsible KRA rows not built |
| 02 Team Alignment | TeamGoalsPage.tsx | Built |
| 03 People & Cycles | AdminPortalPage.tsx (tabs) | Built; app has Access Requests tab and tabs, Stitch is single page |
| 04 Self-Review | SelfReviewPage.tsx | Built |
| 05 Manager Reviews | ManagerReviewsPage.tsx | Built |
| 06 360° Feedback | Feedback360Page.tsx | Built; ADR and V1 plan say behaviour is changing (manager-raised only) |
| 07 Calibration & 9-Box | CalibrationPage.tsx | Built; Stitch Lock Calibration not built |
| 08 Compensation & Promos | CompensationPage.tsx | Built |
| 09 Growth Plans (PIP) | GrowthPipPage.tsx | Built |
| 10 People Analytics | AnalyticsPage.tsx | Built; Stitch Export Report not built, department progress bars per SYNC_STATUS not checked |
| 11 Feedback to Give | none found (grep for "feedback to give" in frontend/src: no hit) | Missing in app |
| 12 Development Plan (IDP) | none found (grep for "IDP" / "development plan" in frontend/src: no page) | Missing in app |

Also in the app but not in Stitch (per SYNC_STATUS and V1_SYNC_PLAN): Request Access (pending users), Access Requests admin tab, Notification Center drawer, Activity & Feedback drawer. SYNC_STATUS says "Not designed" in Stitch.

Mobile: 9 mobile PNGs exist (01-10 mobile, excluding 00, 11, 12). The app has no separate mobile screen set to check; responsive behaviour was not verified.

Process-side drift:
- V1_SYNC_PLAN section 5 lists Stitch screens to add: Sign-in (now built), header with Sign out (SYNC_STATUS says done for desktop), Admin full control, Feedback to Give, Employee acknowledgment, mobile versions (missing). Stitch "Feedback to Give" and IDP are listed as "New HTML pushed" in V1 plan, but the app has no matching page yet (V1 stage 3 IDP and stage 2 360° behaviour change are still to build).

### Inferences
- Stitch leads the app in two places (IDP, Feedback to Give) and the app leads Stitch in several (access flow, nav, admin tabs, notification and activity drawers). SYNC_STATUS records this in both directions.

### Gaps
- Mobile app screens not compared against mobile PNGs.
- Confluence child screen inventory page (129400875) not read; may list a different count.

## 4. Process, ownership and sync mechanism

### Takeaway
Sync is manual. There is no script, CI job or test that reads DESIGN.md, DESIGN_SYSTEM.md, Confluence or the Stitch project and checks it against the app. The rule set is in docs/V1_SYNC_PLAN.md and docs/CONFLUENCE_SYNC_2026-12-14.md. No named owner for the design system appears in the repo docs.

### Cited findings
- Ownership: Confluence page 04 author and last editor is Niraj.Kumar (accountId 712020:…). The page does not name an owner or review cadence. The repo docs name none.
- docs/V1_SYNC_PLAN.md order of work: (1) decide open questions; (2) app stages, each code, then tests in Docker, then deploy, then docs; (3) Stitch, only screens whose behaviour changed; (4) repo docs and diagrams in the same commit as the code; (5) Confluence after the matching commit is pushed, with image links pinned to ?v=<commit>; (6) stale-term search on Confluence and the repo, zero hits.
- Confluence page 04 image and doc links use the branch name, not a commit, so they do not follow the ?v=<commit> rule in the V1 plan.
- design/stitch/SYNC_STATUS.md: "The live Stitch project was not edited (no Stitch access from the repo tooling)". Stitch updates are manual. The stitch MCP tools exist in the agent environment, but the sync status records the project was not edited.
- The Stitch project is the source for the PNGs and the audit scores (STITCH_GUIDE). Scores are manual and unverified by tooling.
- docs/CODING_STANDARDS.md (cited by the Confluence page and DESIGN.md) is the coding-rules source. Not read in full in this audit; its frontend styling section (§5, cited by the sync pack) was not checked against the app.
- No file in .github or scripts references DESIGN.md, index.css or Stitch (grep returned no hits). So nothing automated checks colour tokens or docs.
- The Confluence page version message "Synced with repo 55b043a (2026-12-14)" and the repo branch head differ from the V1 plan's audit commit 8e45b32 and the sync pack's 46d2580. Several commit references are in use; none is pinned in the Confluence page.
- Duplicated content: the "Stitch vs App" block exists in DESIGN.md, Confluence page 04, SYNC_STATUS.md and (in a longer form) the V1 plan. It will drift again on the next change unless all are updated.

### Inferences
- The sync is by hand and by convention. The drift seen here (radius, sidebar width, letter-spacing, status palette, header switcher, font loading, screen count) is what a manual process without a checklist typically produces.
- A low-cost control would be a stale-term grep (already named in V1 plan section 10) run in CI, plus one owner for DESIGN.md and a single source for tokens (index.css is already the single source for colours).

### Gaps
- No named owner for design system sign-off and no sync log beyond CONFLUENCE_SYNC_2026-12-14.md and SYNC_STATUS.md.
- Whether the Stitch project was updated after 2026-12-14 is unknown.

## 5. Drift list (summary)

| # | Item | Confluence / docs say | App / code does | Severity |
|---|---|---|---|---|
| 1 | Screen count | "20 screens" (Confluence) | 23 PNGs in screens/ | Low |
| 2 | IDP and Feedback to Give | Stitch screens 11 and 12 exist | No app page | High (documented but missing) |
| 3 | Card radius | DESIGN.md 16px; DESIGN_SYSTEM rounded-xl (12px) | rounded-2xl (16px) | Low, docs conflict |
| 4 | Desktop sidebar | DESIGN.md 248px; DESIGN_SYSTEM 256px | w-64 (256px) | Low, docs conflict |
| 5 | Heading tracking | DESIGN.md -0.03em | -0.025em in index.css | Low |
| 6 | Status pills | DESIGN.md hex pairs; DESIGN_SYSTEM slate table | Tailwind zinc/blue/amber/emerald/violet | Medium, both docs wrong |
| 7 | Header badge | DESIGN.md requires "Switch User" badge on one line | Switcher removed in password mode (ADR-018) | Medium, stale rule |
| 8 | Font loading | V1 plan: self-hosted fonts | Google Fonts CDN in index.html | Medium |
| 9 | Focus ring | DESIGN_SYSTEM: red-600 | ring token #E9292D | Low |
| 10 | Stitch nav names | Stitch: My Goals, Self-Appraisal, Team & Admin, HR Analytics | App uses the DESIGN.md names | Known (SYNC_STATUS) |
| 11 | Stitch-only features | Collapsible KRA, Lock Calibration, Export Report | Not built | Known backlog |
| 12 | Component list | Sync pack lists Checkbox, Label, FormField, Section, PageShell, Stack, FormGrid, FormActions, SegmentedTabs; DESIGN.md lists Sheet, Progress | Drawer and Select, Form.tsx present; no Progress or Sheet file | Medium, docs name components that do not exist as listed |
| 13 | Confluence links | Branch-pinned GitHub links | V1 plan requires ?v=<commit> | Low |

## Sources (local files, read)
- design/stitch/DESIGN.md, design/stitch/SYNC_STATUS.md, design/stitch/STITCH_GUIDE.md
- docs/DESIGN_SYSTEM.md, docs/CONFLUENCE_SYNC_2026-12-14.md, docs/V1_SYNC_PLAN.md, docs/DECISION_LOG.md (ADR-016 to ADR-018)
- frontend/src/index.css, frontend/tailwind.config.js, frontend/index.html, frontend/src/components/ui/*.tsx (Card, StatusPill, Form, Button, index.ts), frontend/src/components/layout/AppShell.tsx, frontend/src/lib/appraisalUtils.ts, frontend/src/App.tsx
- Confluence page 129564673 (getConfluenceContent, markdown, full)
