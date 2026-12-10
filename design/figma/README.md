# Figma & Google Stitch Design Kit (`design/figma/`)

## 1. Instant Figma Import (No Extra Plugins Required for Layouts)
1. Open Figma (`https://www.figma.com`) logged into your Gmail/company account and create a new Design file.
2. Drag and drop all 4 SVG artboards directly onto the Figma canvas:
   - `01-andotech-sso-login.svg` (1440×900 — Andotech-Only SSO & Domain Block State)
   - `02-employee-my-goals.svg` (1440×960 — Employee KRA/KPI & Sticky 100% Weightage Bar)
   - `03-manager-team-goals.svg` (1440×900 — Manager Team Table & Review Drawer)
   - `04-hr-ops-and-analytics.svg` (1440×960 — HR Analytics ECharts & Governance Unlock)
   Figma converts every SVG into editable vector frames, rectangles, and text layers.
3. *(Optional)* Install the free **Tokens Studio for Figma** plugin and import `tokens.json` to sync all palette, status pill, typography, and spacing tokens.

---

## 2. Using Configured Figma & Google Stitch MCP Servers
Global MCP configuration has been written to `~/.gemini/config/mcp_config.json` (`C:\Users\pc\.gemini\config\mcp_config.json`) with:
- **Official Figma MCP (`figma`):** `https://mcp.figma.com/mcp` (supports bi-directional Code-to-Canvas and Design-to-Code with Figma OAuth)
- **Official Google Stitch MCP (`stitch`):** `https://stitch.googleapis.com/mcp` (uses `${env:STITCH_API_KEY}` from `stitch.withgoogle.com` -> Settings -> API Keys)

To use them interactively in a fresh Antigravity session:
1. Set `STITCH_API_KEY` in your user environment (for Stitch) and start a fresh Antigravity CLI/IDE session so MCP servers connect and prompt for Figma OAuth login with your Gmail.
2. Invoke `/browser` if you want the agent to open `stitch.withgoogle.com` or `figma.com` directly after you sign in.

### Ready-to-Paste Google Stitch Prompt
> "Design a clean corporate SaaS web app called Andotech PeoplePulse (Performance Appraisal System) using `#F8FAFC` canvas, `#FFFFFF` cards with `1px #E2E8F0` borders, `#2563EB` primary CTA, Inter + tabular-nums typography. Create 4 desktop frames (1440px): (1) Andotech-Only SSO Login (`@andotech.com` / `@andortech.com` restriction notice + 403 personal email warning), (2) Employee My Goals with sticky `100.00%` weightage progress bar, KRA cards, and inline KPI rows, (3) L1 Manager Team Goals table with slide-over Approve / Request Changes drawer, (4) HR Operations & Goal Analytics dashboard with Status Funnel & Department Progress stacked bar chart."
