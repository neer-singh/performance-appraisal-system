# UX Flow and Switch-User Dropdown (state as of 2026-12-14)

Read-only review of `frontend/` on branch `feat/phase1-foundation-and-goals`. Nothing was run or changed; findings come from reading code and docs. Line numbers refer to the working tree as read.

## 1. Where the switch-user dropdown lives, and whether it still exists

### Takeaway
The dropdown still exists in the code. It is rendered in `AppShell.tsx` (lines 442-464) and is shown only when `devUsers.length > 0`. `devUsers` is only populated in `development` identity mode, so it is hidden in `password` mode (the v1 sign-in). It still appears in local development and in the default docker-compose stack, because `FRONTEND_IDENTITY_MODE` defaults to `development`. It is not hidden in the Vite dev server.

### Cited Findings
- Dropdown markup: `frontend/src/components/layout/AppShell.tsx:442-464`. Label "Switch User:", `aria-label="Active user switcher"`, `data-testid="user-switcher-select"`, options `${u.fullName} (${u.role})` from `devUsers`.
- Handler: `AppShell.tsx:225-227` (`handleUserSwitcherChange` calls `switchDevUser`). Destructured from `useAuth()` at `AppShell.tsx:112-114`.
- Context: `frontend/src/context/AuthContext.tsx`
  - `identityMode` prop and `isDevelopmentIdentity` at lines 27-34.
  - Users query `['users-switcher']` → `api.getUsersSwitcher` at lines 44-49, enabled only in development mode.
  - `devUsers: isDevelopmentIdentity ? effectiveUsers : []` at line 140.
  - `switchDevUser` at lines 129-135 (writes `pas_active_user_id` to localStorage, sets the `X-Dev-User-Id` value, drops all queries except `users-switcher`).
  - Preview fallback `PREVIEW_USERS` at lines 52-53 when `users-switcher` errors.
- Mode resolution: `frontend/src/lib/identityMode.ts:10-18`. Explicit `PAS_IDENTITY_MODE` wins. Otherwise `production` → `cloudflare`, anything else → `development`. So a plain `npm run dev` shows the switcher.
- Password path: `frontend/src/App.tsx:83-95`. When the mode is `password`, the app wraps `MainRouter` in `PasswordLoginGate` and `AuthProvider identityMode="cloudflare"`. That makes `devUsers` `[]`, so the dropdown does not render.
- Build defaults:
  - `frontend/Dockerfile:7` → `ARG PAS_IDENTITY_MODE=cloudflare`.
  - `infra/docker-compose.yml:161` → `PAS_IDENTITY_MODE: ${FRONTEND_IDENTITY_MODE:-development}`. The default compose stack still builds the switcher.
  - `infra/docker-compose.demo.yml:20` and `infra/docker-compose.public.yml:5` → `password`. No switcher.
  - `frontend/vite.config.ts:8` injects the env value, defaulting to `''`, which then falls back to the rule above.
- Working tree: `AppShell.tsx`, `AuthContext.tsx` and `identityMode.ts` are not in the `git status` modified list. The switcher code is unchanged from the last commit.
- Docs disagree with code:
  - `docs/V1_SYNC_PLAN.md:14` says "No user switcher" for v1. Code still has it in development mode.
  - `docs/V1_SYNC_PLAN.md:58` lists "Old screens show the user switcher" as a problem to replace with name + Sign out.
  - `docs/MASTER_PLAN.md:44` says the switcher is "in local development only", which matches the code.
  - `docs/DECISION_LOG.md:123` says ADR-018 supersedes ADR-007 and ADR-009 for v1.
  - `docs/SETUP_AND_ACCESS_LOG.md:88` documents "Local: persona switcher", which matches the code.
- The "Sign out" button sits next to the switcher in the header (`AppShell.tsx` around 430-440) and only renders when a session exists. The header is therefore inconsistent: in development mode you see a switcher, and in password mode you see name + Sign out.

### Inferences
- The request to "remove the switch-user dropdown" is already true for v1 production and demo builds (`password`). It is still true only for `development` builds. Removing the dropdown from development builds is a UI change; removing the underlying mechanism is a much larger change (see section 2).
- If `FRONTEND_IDENTITY_MODE` were changed to `password` in the default compose file, the dropdown would disappear without any code change. That is a one-line config option, but it also removes the local persona QA path.

### Gaps
- Not checked in a browser. The rendering conclusions come from code paths only.
- Not checked whether the gateway still serves `/api/org/users-switcher` in password mode. Notes say the switcher endpoint requires auth in that mode (`docs/DECISION_LOG.md:123`), but the gateway code was not read.

## 2. What depends on the switcher (dev identity mode, preview data, tests)

### Takeaway
Removing the dropdown UI is small. Removing the switcher mechanism is structural, because `devUsers` is also the data source for the 360 peer picker. In password mode that already breaks the 360 nominate flow (see section 4).

### Cited Findings
- **Auth context**: `AuthContext.tsx` `devUsers`, `selectedUserId`, `switchDevUser`, `users-switcher` query, `pas_active_user_id` localStorage key (line 25), preview fallback (`PREVIEW_USERS`, lines 52-53, 114-115).
- **API client**: `frontend/src/lib/api.ts:37-42` (`setApiDevUserId`/`getApiDevUserId`), `api.ts:78-79` (sends `X-Dev-User-Id` in development mode), `api.ts:128` (`getUsersSwitcher`).
- **Notifications**: `frontend/src/components/layout/NotificationCenter.tsx:72-80` sends `devUserId` in the query string and `X-Dev-User-Id` header in development mode. Line 98 excludes the `users-switcher` query key from invalidation.
- **Types**: `frontend/src/types/api.ts:52` (`DevUserOption`).
- **Preview data**: `frontend/src/lib/previewData.ts:18` (`PREVIEW_USERS`), used when the switcher API fails. `AdminPortalPage.tsx:604, 625, 649` invalidate `['users-switcher']`. `AdminPortalPage.tsx:1600` says "Active in directory & user switcher" (copy to update per `docs/V1_SYNC_PLAN.md:88`).
- **360 page**: `Feedback360Page.tsx:405` reads `devUsers`. `:435-438` builds `peers` from `devUsers`. `:443-445` builds admin `directReports` from `devUsers`. `:657` and `:697` look up names from `devUsers`.
- **Backend**: `services/OrgService/Program.cs` and `tests/OrgService.Tests/OrgDirectoryAndHierarchyTests.cs` reference `users-switcher`. Not reviewed in depth.
- **Tests that name the switcher**:
  - `frontend/src/test/AppRouter.test.tsx:55-197`. Mocks `devUsers`/`switchDevUser` and clicks `getByLabelText('Active user switcher')` at line 195.
  - `frontend/src/test/AuthContext.test.tsx:11-79`. Mocks `getUsersSwitcher`, tests "Switch user" button and `setApiDevUserId` at line 78.
  - `frontend/src/test/ApiAndForms.test.tsx:7-32` and `frontend/src/test/ApiEndpoints.test.ts:3-16, 349-352` assert the `X-Dev-User-Id` header and `api.getUsersSwitcher`.
- Working tree has test edits in `frontend/src/test/RemainingScreens.test.tsx` (modified in git status); the switcher grep did not match there.

### Inferences
- Small change (UI only): delete `AppShell.tsx:442-464` and the `handleUserSwitcherChange` handler at `:225-227`, and drop `devUsers`, `switchDevUser`, `selectedUserId` from the destructuring at `:112-114`. Then delete or rewrite `AppRouter.test.tsx:134-197`.
- Structural change (mechanism): removing `devUsers`/`switchDevUser` requires replacing the 360 peer list (`Feedback360Page.tsx:435-445`) with a server-side lookup. The docs say every person picker should be server-side type-ahead (`docs/V1_SYNC_PLAN.md:47`), so this is the same work.
- `AuthContext.test.tsx`, `ApiEndpoints.test.ts:16` and `ApiAndForms.test.tsx` should be updated together with `api.ts` and `AuthContext.tsx`.
- Dev-mode persona headers (`X-Dev-User-Id`) are also used by the gateway in development. Leave them unless the development path is removed altogether.

### Gaps
- Did not read the gateway's handling of `X-Dev-User-Id` or the `devUserId` query parameter.
- Did not check whether other pages read `devUsers` beyond `Feedback360Page`. The grep covered `src` only.

## 3. Sign-in, role-based navigation, and session flows

### Takeaway
Sign-in in password mode is clean and simple. Role-based navigation hides tabs but silently falls back to the first visible tab. Session expiry and access-request states are handled, but the employee's "not linked" error uses Cloudflare wording even in password mode.

### Cited Findings
- Sign-in page: `frontend/src/components/auth/PasswordLoginGate.tsx:78-187`. Client validation at lines 100-103 ("Enter your username and password."). Errors shown as an inline `AlertBanner` (line 152). Submit disabled while `submitting` (line 177). Help text "Forgot your password? Contact your administrator." (line 182). Usernames are the email local part (line 149).
- Session expiry: `PasswordLoginGate.tsx:38-45` listens for `SESSION_EXPIRED_EVENT`, clears the query cache and shows a notice. Good.
- Session restore on load: `PasswordLoginGate.tsx:27-36`. While it runs, the page shows a plain "Loading…" (lines 53-58).
- Keyed fragment per user: `PasswordLoginGate.tsx:72-73` (`key={state.user.id}`), so state resets on user change.
- Role gating: `AppShell.tsx:129-205`. `visible: canLead` (manager/admin) and `visible: isAdmin` (admin only). Nav is recomputed from role.
- Silent fallback: `frontend/src/lib/appraisalUtils.ts` (`resolveTabForRole`, imported in `App.tsx:8`) maps a tab the role cannot see to another tab. `AppShell.tsx:206` also falls back to `visibleItems[0]`. A user who lands on a hidden tab sees a different page without being told.
- Default tab: `App.tsx:57` `NavTab.OkrsGoals` in `MainRouter` (`App.tsx:55-81`). Tab state is held in `useState`, not the URL, so refresh and deep links always return to goals. Back button does not move between tabs.
- Access-denied copy: `AppShell.tsx:~505-510`. When `authError` is set, the message says "Your Cloudflare Access email is not linked…" unless a session exists. In password mode a session always exists, so the wording is correct, but the message still says "Contact the administrator" with no next step.
- Mobile tabs: `AppShell.tsx:~470` renders a horizontal scroll of quick tabs (`lg:hidden`) in addition to the sidebar drawer. Two navigation patterns exist on small screens.
- Preview banner: `AppShell.tsx:416-418` shows "UI Preview Mode" when `isPreviewMode` (the switcher API failed, so the app is showing `PREVIEW_*` data). That is a dev-only state, but it can appear in a real browser if the API is down.

### Inferences
- Users who are not managers see fewer tabs. Users who follow old bookmarks or a 403-like state fall back silently. The URL does not reflect the active tab, so there is no shareable link to a page.
- The header Sign out only exists when a session exists (`AppShell.tsx` around 430-440). In development mode there is no Sign out, only the switcher.

### Gaps
- Did not check `resolveTabForRole` body in full (only its import).
- Did not verify the access-request path (`AccessRequestView.tsx`), which is only reachable in cloudflare mode.

## 4. Goal setting, self-review, manager review, 360 feedback, compensation, admin

### 4a. Goal setting (`MyGoalsPage.tsx`, `TeamGoalsPage.tsx`)

- Takeaway: Validation is done by zod and reported per field, but a single shared `actionError` banner is used for save and submit errors. Goal submit errors are shown in the same place as draft errors, so the user cannot tell which action failed.
- Findings:
  - Zod schema: `MyGoalsPage.tsx:30-49` (KPI metric, target, unit, KRA title, at least one KPI per KRA). Required rules are clear.
  - Shared error banner: `MyGoalsPage.tsx:687, 700-704, 714-719` (`actionError` used for save draft and submit). Banner renders at `:388`.
  - Pending state: draft and submit mutations invalidate `my-goals` and `team-goals` (`:701, :715-716`), so the team view refreshes after submit.
- Inference: Small fix. Give draft and submit separate error state, or show the error next to the button that triggered it.

### 4b. Self-review (`SelfReviewPage.tsx`)

- Takeaway: Save and submit errors go to one `saveError` state (`SelfReviewPage.tsx:347, 356`). The submit path invalidates `my-appraisal-review` (`:345, :354`), but there is no client-side check that all required ratings or comments are present before submit. Server validation is the only gate.
- Findings: `SelfReviewPage.tsx:347` (save error), `:356` (submit error), `:345/:354` (invalidation). Required-field grep found no `minLength`/`required` checks in this file.
- Inference: Validation is inconsistent across pages. Goals use zod (client), self-review relies on the server. A user who submits an incomplete self-review sees an error only after the round trip, and the message comes from `getErrorMessage` with a generic fallback.

### 4c. Manager review (`ManagerReviewsPage.tsx`)

- Takeaway: The L1 / L2 split is visible (line 764: "Required to submit L2 review; hidden from employee & L1"). Errors are shown in a banner (`:784-786`). The rule that L2 is required is explained in-line, which is good.
- Findings:
  - `ManagerReviewsPage.tsx:482` `actionError`; `:541-545` mutation; `:784-786` banner. The banner sits at the top of the review panel, so on a long form the user may not see it after pressing submit at the bottom.
  - `ManagerReviewsPage.tsx:57, 88, 230`: sample/demo rationale text appears in the page body. Confirm whether this is preview-only before v1 release.
- Inference: Scroll position after a failed submit is a likely dead-end (the error is off-screen). Small fix: scroll the banner into view or focus it.

### 4d. 360 feedback (`Feedback360Page.tsx`)

- Takeaway: This is the most serious flow issue. In password mode the peer list is always empty, so "Nominate Peers" is always disabled and employees cannot nominate reviewers.
- Findings:
  - `Feedback360Page.tsx:435-438`: `peers = devUsers.filter(...)`. In password mode `devUsers` is `[]` (`AuthContext.tsx:140`), so `peers` is empty.
  - `Feedback360Page.tsx:555`: "Nominate Peers" button is `disabled={peers.length === 0}`. No explanation is shown.
  - `Feedback360Page.tsx:443-445`: admin `directReports` also come from `devUsers`, so admin cannot nominate in password mode either.
  - `Feedback360Page.tsx:657, 697`: invitation and nomination cards fall back to the text "A colleague" when the name is not found in `devUsers`. Names are lost in password mode.
  - `Feedback360Page.tsx:461, 472, 481`: error messages for nominate, update and submit feedback use `actionError` (`:707`).
  - Line 324 disables the submit feedback button when the quote is empty (`!response.quote.trim()`). That is a minimal client check. The score default is 3 (`Feedback360Page.tsx` around line 658, `responses[invitation.id] ?? { score: 3, quote: '' }`), so a user can submit a neutral score without thinking about it.
- Inference: This is a real bug for the v1 password build, not just a cleanup item. Fix: replace `devUsers` with a server-side people search or the existing `teamQuery` data. Structural, not small.

### 4e. Compensation (`CompensationPage.tsx`)

- Takeaway: Actions are disabled on approved rows, and the decision button needs a reason. Empty and loading states are present.
- Findings:
  - Approved rows are disabled: `CompensationPage.tsx:102, 154, 175`.
  - Bulk approve disabled when nothing is selected: `:305`.
  - Decision reason required: `:495, :503` (`disabled={!decisionReason.trim() || ...}`). The disabled button gives no message saying why it is disabled.
  - Empty state: `:660` "No active appraisal cycle is available." (warning). `:754` "No employees in your review scope." Good.
  - Status label shows "Loading" or "No Recommendation" (`:468`), which is clear.
- Inference: Small fix. Add helper text next to disabled buttons (for example "Enter a reason to continue").

### 4f. Admin (`AdminPortalPage.tsx`)

- Takeaway: The admin page is the largest file (1845 lines) and has the most cross-flow state. Copy still refers to the switcher. It invalidates the `users-switcher` query key even in password mode.
- Findings: `AdminPortalPage.tsx:604, 625, 649` (switcher query invalidation), `:1600` (label "Active in directory & user switcher"). The docs (`docs/V1_SYNC_PLAN.md:88`) ask to rename the old "Hardcoded N-User Switcher" label.
- Inference: Rename the query key and label as part of the switcher removal. Splitting the 1845-line page is structural, but not needed for this change.

## 5. UX problems: summary list

Ranked by user impact.

1. **360 nomination is broken in password mode** (structural). `Feedback360Page.tsx:435-445, 555`, caused by `AuthContext.tsx:140`. Peers and admin direct reports come from `devUsers`, which is empty in v1 password builds.
2. **Dropdown still visible in default local stack** (small). `infra/docker-compose.yml:161` defaults to `development`, so the switcher is visible in default local runs. `AppShell.tsx:442-464`.
3. **Header is inconsistent by mode** (small). Development shows a switcher and no Sign out; password shows Sign out. `AppShell.tsx` header.
4. **Silent tab fallback** (small). `appraisalUtils.ts` `resolveTabForRole` and `AppShell.tsx:206` redirect without notice. Tabs are not in the URL, so refresh resets to goals (`App.tsx:57`).
5. **Errors far from the action** (small). `ManagerReviewsPage.tsx:784-786` and `Feedback360Page.tsx:707` show errors at the top of the panel, not beside the submit button.
6. **Shared error state across actions** (small). `MyGoalsPage.tsx:687-719` (draft and submit share `actionError`). `SelfReviewPage.tsx:347, 356` (save and submit share `saveError`).
7. **Inconsistent validation** (small to structural). Goals use zod on the client; self-review and 360 rely on server errors or a single `disabled` check. No consistent pattern exists.
8. **Disabled buttons with no explanation** (small). `Feedback360Page.tsx:555`, `CompensationPage.tsx:495, 503`.
9. **Fallback names "A colleague"** (small once #1 is fixed). `Feedback360Page.tsx:657, 697`.
10. **Login error copy** (small). `AppShell.tsx` restricted-shell copy says "Contact the administrator" with no next step. Access-request flow exists (`AccessRequestView.tsx`) but its entry point was not traced.
11. **Preview banner can reach real users** (small). `AppShell.tsx:416-418` shows "UI Preview Mode" when the switcher API fails. Should be dev-only.
12. **Loading state is plain text** (small). `PasswordLoginGate.tsx:53-58` "Loading…" on the first render, no skeleton.

## 6. Small versus structural fixes

### Small (UI or copy, under about one day each)
- Remove the switcher UI in development builds: delete `AppShell.tsx:442-464` and `:225-227`, and drop `devUsers`/`switchDevUser`/`selectedUserId` from `AppShell.tsx:112-114`. Update `AppRouter.test.tsx:134-197` to not click the switcher.
- Rename `users-switcher` query keys in `AdminPortalPage.tsx:604, 625, 649` and the label at `:1600`.
- Set `FRONTEND_IDENTITY_MODE` default to `password` in `infra/docker-compose.yml:161`, or document that local QA uses `development`. This is a decision, not a code change.
- Add helper text for disabled buttons (`Feedback360Page.tsx:555`, `CompensationPage.tsx:495, 503`).
- Split the shared error state on goals and self-review (`MyGoalsPage.tsx:687`, `SelfReviewPage.tsx:347`).
- Scroll or focus the error banner after a failed submit (`ManagerReviewsPage.tsx:784`).
- Hide "UI Preview Mode" unless the mode is development (`AppShell.tsx:416`).

### Structural (new code or behaviour change, multiple days)
- Replace `devUsers` in the 360 flow with a server-side people search (type-ahead, per `docs/V1_SYNC_PLAN.md:47`). Touches `Feedback360Page.tsx`, the OrgService endpoints and tests. This is the fix for finding #1.
- Remove the `X-Dev-User-Id` mechanism and `users-switcher` endpoint end-to-end: `api.ts:37-42, 78-79, 128`, `NotificationCenter.tsx:72-98`, `AuthContext.tsx` (whole dev branch), `types/api.ts:52`, `previewData.ts` `PREVIEW_USERS`, the gateway's dev-mode handling, and OrgService `users-switcher`. Also tests in `ApiAndForms.test.tsx`, `ApiEndpoints.test.ts`, `AuthContext.test.tsx`, `AppRouter.test.tsx`. Only do this if the team agrees that local QA no longer needs personas.
- URL-based navigation (tab in the route, not `useState`) so refresh and deep links work and the role fallback is visible.
- Consistent validation pattern across pages (zod schemas per form, field-level errors).

## 7. Gaps and next steps
- No browser run. All behaviour above is inferred from code. A quick manual pass in password mode would confirm finding #1 (empty peer list, disabled Nominate button).
- Gateway code (`gateway/ApiGateway`) and OrgService `users-switcher` were not reviewed in depth.
- `AccessRequestView.tsx`, `resolveTabForRole`, `TeamGoalsPage.tsx`, `CalibrationPage.tsx`, `GrowthPipPage.tsx`, `AnalyticsPage.tsx` were not read.
- Docs that still need the switcher removed per `docs/V1_SYNC_PLAN.md`: `README.md`, `docs/UX_WIREFRAMES.md`, `docs/CODING_STANDARDS.md:240`, `docs/DESIGN_SYSTEM.md:60` ("persona controls" on mobile), `docs/MASTER_PLAN.md:44, 76`.
