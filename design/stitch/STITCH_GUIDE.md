# Google Stitch -> Figma Workflow Guide (AndorTech PeoplePulse — Commercial HR SaaS Suite)

This guide tracks the responsive AndorTech screens kept in **Google Stitch** (`stitch.google.com`) using the **`shadcn/ui` + Obsidian-Rail & Tactile Bento** design system ([DESIGN.md](DESIGN.md)).

> **React UI Foundation:** Built cleanly on standard **`shadcn/ui`** (`Card`, `Badge`, `Button`, `Tabs`, `Table`, `Sheet`, `Select`, `Progress`, `Textarea`) + **Tailwind CSS** + **Lucide Icons** + **TanStack Table** + **Apache ECharts** so features ship fast with minimal custom CSS.

---

## Live Stitch project
- **Canvas:** https://stitch.google.com/projects/18380257087496049862
- **Source of every screen:** `generate_mockups.py`. The 40 older screens were removed from the canvas on 20 Dec 2026; their HTML is in `backup-old-screens-2026-12-20/`.

| Screen | Desktop preview | Desktop ID | Mobile preview | Mobile ID |
|---|---|---|---|---|
| Sign In | [00-desktop-sign-in.png](screens/00-desktop-sign-in.png) | `d5a2b1714a6141d1af6797894a6507f1` | not designed | |
| Goal Setting | [01-desktop-okrs-goals.png](screens/01-desktop-okrs-goals.png) | `3355ee50d17b4c92b885bc34d71f8f5d` | [01-mobile-okrs-goals.png](screens/01-mobile-okrs-goals.png) | `bfefea8d9be944569a5e90141ab35092` |
| Goal Setting: Team goals | [02-desktop-team-alignment.png](screens/02-desktop-team-alignment.png) | `30e0cae8a6a9497f9c8541465275038f` | [02-mobile-team-alignment.png](screens/02-mobile-team-alignment.png) | `f5da5a15a371486ba0cfa6cac9cace2d` |
| Admin | [03-desktop-people-cycles.png](screens/03-desktop-people-cycles.png) | `df71f7c70d1745e88d0752218a576472` | [03-mobile-people-cycles.png](screens/03-mobile-people-cycles.png) | `793131c281df4135aaad3b7ef63072b5` |
| Self-Appraisal | [04-desktop-self-review.png](screens/04-desktop-self-review.png) | `a6b5248158bb4c0ab7a77b635ca29b3b` | [04-mobile-self-review.png](screens/04-mobile-self-review.png) | `2d8d7526fdb44e66a2d293bba7b3d89b` |
| Manager Reviews | [05-desktop-manager-reviews.png](screens/05-desktop-manager-reviews.png) | `6638e8c8e4ac4c90bce08de5badf6671` | [05-mobile-manager-reviews.png](screens/05-mobile-manager-reviews.png) | `34ce192f5e314880a56c7d7f684d8ce4` |
| 360 Degree Feedback (manager) | [06-desktop-360-feedback.png](screens/06-desktop-360-feedback.png) | `1bdcf978cb2d408eade88962d7051744` | [06-mobile-360-feedback.png](screens/06-mobile-360-feedback.png) | `09542a5aa6644261b347565b963e607b` |
| Rating & Calibration | [07-desktop-calibration-9box.png](screens/07-desktop-calibration-9box.png) | `dc5d186eeae541e2976cd3e353356840` | [07-mobile-calibration-9box.png](screens/07-mobile-calibration-9box.png) | `ceee6f2f6fcb4cf08e0c894c2dae7f8d` |
| Increment & Promotion | [08-desktop-compensation-promos.png](screens/08-desktop-compensation-promos.png) | `fd61728abb034b7193ca2cf2ae3360dc` | [08-mobile-compensation-promos.png](screens/08-mobile-compensation-promos.png) | `1a9c45a013ee4e74b4b5ce952d560d2a` |
| Performance Improvement Plan (PIP) | [09-desktop-growth-plans-pip.png](screens/09-desktop-growth-plans-pip.png) | `8a154e347c0a4820a51299e981a65b34` | [09-mobile-growth-plans-pip.png](screens/09-mobile-growth-plans-pip.png) | `06c931e2d7464c77bfc21fd7bae5b56e` |
| Human Resources (HR) Dashboard | [10-desktop-people-analytics.png](screens/10-desktop-people-analytics.png) | `a43d2f7c38e7400c8a25110f566ecc8f` | [10-mobile-people-analytics.png](screens/10-mobile-people-analytics.png) | `1161a0b1d21b431eae91401698de14d2` |
| 360 Degree Feedback (employee) | [11-desktop-feedback.png](screens/11-desktop-feedback.png) | `c61387fa46b84a7ebb8497b188cec2ae` | not on Stitch | |
| Competency Assessment & Development Plan | [12-desktop-idp.png](screens/12-desktop-idp.png) | `6843f91062664c78b4ab4170393d610f` | [12-mobile-idp.png](screens/12-mobile-idp.png) | `886ea721fe2c43438cd13190e3e7989d` |
| Review form | [13-desktop-review-form.png](screens/13-desktop-review-form.png) | `304ccc19a60d4297945a0434aecf4432` | [13-mobile-review-form.png](screens/13-mobile-review-form.png) | `1acb3483a4c142e598a2790db658396b` |
| Notifications | [15-desktop-notifications.png](screens/15-desktop-notifications.png) | `3fc6967ae4c24d07be0cca2c907c09f3` | [15-mobile-notifications.png](screens/15-mobile-notifications.png) | `ebbeda412dd04f458596f25866909193` |

---

## Confluence Planning Workspace
- **Confluence Space:** `Performance Appraisal System` (Key: `PAS`)
- **Overview URL:** https://andortech.atlassian.net/wiki/spaces/PAS/overview

---

## Export from Stitch -> Figma
1. Open **https://stitch.google.com/projects/18380257087496049862** in Chrome.
2. Select a screen ID above → **Export → Copy to Figma** → **Paste (`Ctrl+V`)** onto your Figma canvas.
3. Drop [andortech-logo.png](file:///C:/Users/pc/.copilot/repos/performance-appraisal-system/design/figma/assets/andortech-logo.png) (`1716x146`) onto brand containers if swapping raster assets manually.

All desktop mockups show the AndorTech logo and a **Sign out** button in the header (2026-12-14). All desktop and mobile PNGs are exported from the current Stitch HTML. Mockups use fictional names only.
