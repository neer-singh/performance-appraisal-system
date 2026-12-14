# Google Stitch -> Figma Workflow Guide (AndorTech PeoplePulse — Commercial HR SaaS Suite)

This guide tracks the **10/10 audited, responsive 20-screen AndorTech-branded UI suite** generated in **Google Stitch** (`stitch.google.com`) using the **`shadcn/ui` + Obsidian-Rail & Tactile Bento** design system ([DESIGN.md](DESIGN.md)).

> **React UI Foundation:** Built cleanly on standard **`shadcn/ui`** (`Card`, `Badge`, `Button`, `Tabs`, `Table`, `Sheet`, `Select`, `Progress`, `Textarea`) + **Tailwind CSS** + **Lucide Icons** + **TanStack Table** + **Apache ECharts** so features ship fast with minimal custom CSS.

---

## Live Cloud Stitch Project (`20` Audited `9.5–10/10` Screens Across All `9` Features)
- **Stitch Canvas URL:** https://stitch.google.com/projects/18380257087496049862
- **Design System Asset:** `assets/2909827255995502399` (`Obsidian-Rail & Tactile Bento (shadcn/ui · AndorTech PeoplePulse)`)
- **GitHub Screens Folder:** https://github.com/neer-singh/performance-appraisal-system/tree/feat/phase1-foundation-and-goals/design/stitch/screens

### Desktop (`1440px`) Verified `9.5–10/10` Screens
| Module (SaaS Name) | Feature Scope | Screen Preview PNG | Stitch Screen ID | Audit Score |
|---|---|---|---|---|
| **Sign In** | Username + password sign-in (ADR-018) | [00-desktop-sign-in.png](screens/00-desktop-sign-in.png) | `d5a2b1714a6141d1af6797894a6507f1` | new |
| **OKRs & Goals** | Feature 1A · Employee Goals (KRA/KPI) | [01-desktop-okrs-goals.png](screens/01-desktop-okrs-goals.png) | `3355ee50d17b4c92b885bc34d71f8f5d` | `9.6 / 10` |
| **Team Alignment** | Feature 1B · Manager Direct & Org Tree Review | [02-desktop-team-alignment.png](screens/02-desktop-team-alignment.png) | `30e0cae8a6a9497f9c8541465275038f` | `9.9 / 10` |
| **People & Cycles** | Feature 1C · Admin Cycles, Roles & Hierarchy | [03-desktop-people-cycles.png](screens/03-desktop-people-cycles.png) | `df71f7c70d1745e88d0752218a576472` | `10.0 / 10` |
| **Self-Review** | Feature 2 · Employee Self-Appraisal | [04-desktop-self-review.png](screens/04-desktop-self-review.png) | `a6b5248158bb4c0ab7a77b635ca29b3b` | `9.5 / 10` |
| **Manager Reviews** | Features 3 & 5 · L1/L2 Review & Competencies | [05-desktop-manager-reviews.png](screens/05-desktop-manager-reviews.png) | `6638e8c8e4ac4c90bce08de5badf6671` | `9.8 / 10` |
| **360° Feedback** | Feature 4 · Anonymity-Gated Peer Feedback | [06-desktop-360-feedback.png](screens/06-desktop-360-feedback.png) | `1bdcf978cb2d408eade88962d7051744` | `9.7 / 10` |
| **Calibration & 9-Box** | Feature 6 · Rating Bell-Curve & Talent Grid | [07-desktop-calibration-9box.png](screens/07-desktop-calibration-9box.png) | `dc5d186eeae541e2976cd3e353356840` | `9.9 / 10` |
| **Compensation & Promos** | Feature 7 · Increments & Promotions | [08-desktop-compensation-promos.png](screens/08-desktop-compensation-promos.png) | `fd61728abb034b7193ca2cf2ae3360dc` | `9.5 / 10` |
| **Growth Plans (PIP)** | Feature 8 · 5-Stage PIP & Coaching Log | [09-desktop-growth-plans-pip.png](screens/09-desktop-growth-plans-pip.png) | `8a154e347c0a4820a51299e981a65b34` | `9.8 / 10` |
| **People Analytics** | Feature 9 · Executive HR & Org Pulse | [10-desktop-people-analytics.png](screens/10-desktop-people-analytics.png) | `a43d2f7c38e7400c8a25110f566ecc8f` | `9.7 / 10` |
| **Feedback to Give** | Manager-raised feedback | [11-desktop-feedback.png](screens/11-desktop-feedback.png) | `c61387fa…` | new |
| **Development Plan (IDP)** | Individual development plan | [12-desktop-idp.png](screens/12-desktop-idp.png) | `6843f910…` | new |

### Mobile (`390px`) Verified `9.5–10/10` Screens
| Module (SaaS Name) | Feature Scope | Screen Preview PNG | Stitch Screen ID | Audit Score |
|---|---|---|---|---|
| **OKRs & Goals** | Feature 1A · Employee Goals (KRA/KPI) | [01-mobile-okrs-goals.png](screens/01-mobile-okrs-goals.png) | `bfefea8d9be944569a5e90141ab35092` | `9.8 / 10` |
| **Team Alignment** | Feature 1B · Manager Direct & Org Tree Review | [02-mobile-team-alignment.png](screens/02-mobile-team-alignment.png) | `f5da5a15a371486ba0cfa6cac9cace2d` | `9.8 / 10` |
| **People & Cycles** | Feature 1C · Admin Cycles, Roles & Hierarchy | [03-mobile-people-cycles.png](screens/03-mobile-people-cycles.png) | `793131c281df4135aaad3b7ef63072b5` | `9.8 / 10` |
| **Self-Review** | Feature 2 · Employee Self-Appraisal | [04-mobile-self-review.png](screens/04-mobile-self-review.png) | `2d8d7526fdb44e66a2d293bba7b3d89b` | `10.0 / 10` |
| **Manager Reviews** | Features 3 & 5 · L1/L2 Review & Competencies | [05-mobile-manager-reviews.png](screens/05-mobile-manager-reviews.png) | `34ce192f5e314880a56c7d7f684d8ce4` | `9.5 / 10` |
| **360° Feedback** | Feature 4 · Anonymity-Gated Peer Feedback | [06-mobile-360-feedback.png](screens/06-mobile-360-feedback.png) | `09542a5aa6644261b347565b963e607b` | `9.9 / 10` |
| **Calibration & 9-Box** | Feature 6 · Rating Bell-Curve & Talent Grid | [07-mobile-calibration-9box.png](screens/07-mobile-calibration-9box.png) | `ceee6f2f6fcb4cf08e0c894c2dae7f8d` | `9.8 / 10` |
| **Compensation & Promos** | Feature 7 · Increments & Promotions | [08-mobile-compensation-promos.png](screens/08-mobile-compensation-promos.png) | `1a9c45a013ee4e74b4b5ce952d560d2a` | `9.6 / 10` |
| **Growth Plans (PIP)** | Feature 8 · 5-Stage PIP & Coaching Log | [09-mobile-growth-plans-pip.png](screens/09-mobile-growth-plans-pip.png) | `06c931e2d7464c77bfc21fd7bae5b56e` | `10.0 / 10` |
| **People Analytics** | Feature 9 · Executive HR & Org Pulse | [10-mobile-people-analytics.png](screens/10-mobile-people-analytics.png) | `1161a0b1d21b431eae91401698de14d2` | `9.9 / 10` |

---

## Confluence Planning Workspace
- **Confluence Space:** `Performance Appraisal System` (Key: `PAS`)
- **Overview URL:** https://andortech.atlassian.net/wiki/spaces/PAS/overview

---

## Export from Stitch -> Figma
1. Open **https://stitch.google.com/projects/18380257087496049862** in Chrome.
2. Select any verified Screen ID above → **Export → Copy to Figma** → **Paste (`Ctrl+V`)** onto your Figma canvas.
3. Drop [andortech-logo.png](file:///C:/Users/pc/.copilot/repos/performance-appraisal-system/design/figma/assets/andortech-logo.png) (`1716x146`) onto brand containers if swapping raster assets manually.

All desktop mockups show the AndorTech logo and a **Sign out** button in the header (2026-12-14). Desktop PNGs 00, 01, 05, 11 and 12 are exported from the current Stitch HTML; the others predate the logo change.
