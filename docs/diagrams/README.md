# Diagrams

Mermaid sources (`.mmd`) with rendered PNGs, embedded in Confluence `PAS`. Edit the `.mmd`, re-render, commit both.

| Diagram | Shows |
| --- | --- |
| `01-system-architecture` | Browser → tunnel → frontend (Sign in) → gateway (username + shared password, ADR-018) → services, databases, RabbitMQ, email |
| `02-appraisal-lifecycle` | The appraisal stages and who acts at each (updated 20 Dec 2026) |
| `03-goal-plan-states` | Goal plan state machine |
| `04-review-states` | Self → L1 → L2 → calibrated review states |
| `05-compensation-pip-states` | Compensation approvals and growth-plan (PIP) states |
| `06-login-access-flow` | Cloudflare Access login (production target; access requests removed 20 Dec 2026) |
| `07-event-outbox` | Transactional outbox → RabbitMQ → notifications |
| `08-deployment-topology` | Local, free public demo and production setups |
| `09-data-model` | Main entities in `org_db` and `appraisal_db` |
| `10-notification-privacy` | How notifications are filtered before reaching the bell and email |
| `11-role-visibility` | What each role can see, including redaction before calibration |
| `12-entra-sso-graph-sync` | Proposed Microsoft sign-in and Graph directory sync |
| `13-demo-sign-in-flow` | v1 demo username + password sign-in, session restore and Sign out (ADR-018) |

## Editorial style (22 Dec 2026)

`editorial/` has the same diagrams as self-contained HTML + SVG pages in the diagram-design style (open `editorial/index.html`). Not yet linked from Confluence. The `.mmd` + PNG files above stay the source for Confluence until these are exported.


## Pictures (22 Dec 2026)
The numbered `.png` files are now renders of the editorial-style HTML diagrams in `editorial/` (cleaner and easier to read). The `.mmd` files are kept as text sources but the PNGs no longer come from them.
