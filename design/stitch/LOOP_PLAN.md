# Loop plan: after the 20 December 2026 run

## Rules
- Autopilot; no permission needed to move to the next step. Order: design, then app, then Confluence.
- Each round: plan, analyze and note, change, review design/code/flow, new plan (delete this one).
- Keep the loop going: stop only after a full round with a new angle and zero gaps. If time is left, start another angle.
- Mobile and desktop use the same components; flex and grid only.
- Admin can see, change and delete everything except their own record.
- End time of every finished piece goes to docs/LOOP_LOG.md.

## Done
- Design rounds up to 27 (ended with zero gaps); app gaps 1 to 15 against the design.
- Full flow on a separate test stack; screens checked at 360, 390, 768 and 1440 px; PDF print.
- Angles closed: permissions, notification text, closed cycle, keyboard, failed requests, long names, documents agree.
- CI checks pass locally (.NET and frontend, coverage above 85%); analytics tests pass on Python 3.12.
- Last empty rounds: read routes on the running stack, secret scan, every button on real screens (saves aborted) at desktop and 390 px.

## Waiting for the user
1. Commit and push (not asked yet). CI itself runs only after that.
2. Publish docs/CONFLUENCE_SYNC_2026-12-20.md to Confluence.
3. gitleaks, semgrep, trivy and the CI image build were not run on this machine; CI runs them.

## Note for later
- Frontend branch coverage is 85.1%, only just above the 85% limit: new screens need their own tests.
