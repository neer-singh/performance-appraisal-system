# Frontend coding standards, type safety, and related security (performance-appraisal-system/frontend)

Snapshot date: 2026-12-14. Read-only audit. Counts exclude test files (`/test/`, `*.test.*`). Scope: 45 `.ts`/`.tsx` files in `frontend/src`.

## What the tooling enforces (tsconfig, ESLint, Prettier)

### Takeaway
The project already enforces `strict` TypeScript, bans `any` via ESLint, and passes both `tsc --noEmit` and `eslint src --max-warnings 0` today. The gaps are the opt-in TypeScript flags, the absence of type-aware lint rules, and token storage that is mostly right but has one exception to document.

### Cited Findings
- `frontend/tsconfig.json` (app config, `include: ["src"]`) sets `strict`, `noImplicitAny`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `isolatedModules`, `skipLibCheck`. `tsconfig.json` has `allowJs: true`, and its `types` array includes `node` in a browser app. Source: `frontend/tsconfig.json` (local file).
- `frontend/tsconfig.jest.json` is a near-copy of `tsconfig.json` with `module: CommonJS`. Source: local file.
- `strict: true` does not include `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes`. Both are opt-in. [TypeScript tsconfig reference](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess); [exactOptionalPropertyTypes](https://typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html). Neither flag is set in the project, nor are `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, or `verbatimModuleSyntax`. Source: local `tsconfig.json`.
- `npx tsc --noEmit -p tsconfig.json` exited 0 during this audit.
- `frontend/eslint.config.js` (flat config) extends `js.configs.recommended` and `tseslint.configs.recommended`. It is not `strict` and not type-checked, so `no-non-null-assertion`, `no-unsafe-*`, and `no-unnecessary-type-assertion` are not active. Source: `frontend/eslint.config.js`. The `no-non-null-assertion` rule is part of the typescript-eslint `strict` set, not `recommended`. [typescript-eslint rule docs](https://typescript-eslint.io/rules/no-non-null-assertion).
- Enabled explicitly in the ESLint config: `@typescript-eslint/no-explicit-any: error`; `@typescript-eslint/no-unused-vars` with `_`-prefix ignore; `react-hooks` recommended; `react-refresh/only-export-components` (warn); custom `flex-grid/no-div` (bans raw `<div>` and native `<button>`, requires `direction` on Flex, requires `@/` alias for internal imports); custom `event-handlers/specific-jsx-handler` (bans inline JSX handlers, requires `handle*` names, rejects generic names like `handleClick`). `eslint-config-prettier` is last, so formatting rules do not conflict. Source: `frontend/eslint.config.js`.
- `npx eslint src --max-warnings 0` produced no output during this audit (pass). Ignores: `dist`, `coverage`, `node_modules`, `jest.config.cjs`.
- `frontend/.prettierrc`: `semi: true`, `singleQuote: true`, `trailingComma: "all"`, `printWidth: 110`, `tabWidth: 2`. `.prettierignore`: `dist`, `coverage`, `node_modules`.
- `frontend/package.json` scripts: `build` = `tsc -b && vite build`; `typecheck` = `tsc --noEmit`; `lint` = `eslint . --max-warnings 0`; `format:check`; `test` = jest. `lint-staged` runs `eslint --max-warnings 0` and `prettier --write` on staged `src/**/*.{ts,tsx}`. Husky is in devDependencies. Source: `frontend/package.json`.
- `frontend/jest.config.cjs` sets a global coverage threshold of 85% (statements, branches, functions, lines).
- Observation to verify (not confirmed by running): `build` runs `tsc -b` against `tsconfig.json`, which has no `noEmit` or `emitDeclarationOnly`, while `typecheck` uses `--noEmit`. The build pipeline may therefore emit files. Check whether `tsc -b` is intended to be a typecheck only.

### Inferences
- The lint setup is stronger than most React projects on UI conventions (layout primitives, handler naming), but weaker on type safety, because the type-aware rules are not enabled.
- Adding `strict` type-aware lint (`tseslint.configs.strictTypeChecked`) would surface the existing `as` casts and `!` assertions, which currently pass unnoticed.

### Gaps
- Whether CI runs `typecheck`, `lint`, and `format:check`. The CI workflow files were not read in this audit.
- Whether the `build` script's `tsc -b` emits output in practice. Not run.

## How often do `any`, `as` casts, and `!` appear in src (not tests)?

### Takeaway
`any` is absent. `@ts-ignore`, `@ts-expect-error`, and `eslint-disable` are absent. There are about 10 non-null assertions and about 10 real type assertions (`as T`), plus 12 `as const` (which are safe). The type-hole pattern to fix is `as never` in one place.

### Cited Findings
- `: any`, `<any>`, `as any`, `any[]`: 0 hits in non-test src.
- `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` / `eslint-disable`: 0 hits in non-test src.
- Non-null assertions (`x!`), 10 hits (grep of non-test src):
  - `frontend/src/main.tsx:6` `document.getElementById('root')!`
  - `frontend/src/pages/AdminPortalPage.tsx:613`, `:634`, `:658` (`editTarget!`, `approveTarget!`, `denyTarget!`)
  - `frontend/src/pages/CalibrationPage.tsx:652` `auditTarget!.employeeId`
  - `frontend/src/pages/MyGoalsPage.tsx:820`, `:835`, `:847` `resolvedPlan!`
  - `frontend/src/pages/TeamGoalsPage.tsx:78` `selectedEmp!.employeeId`
- Real type assertions (`as T`), about 10 hits:
  - `frontend/src/components/ui/Select.tsx:153` `field.value as string | null | undefined`
  - `frontend/src/components/ui/Tabs.tsx:25` `onChange(next as T)`
  - `frontend/src/lib/api.ts:104` `return undefined as T;` (204 response, generic lie)
  - `frontend/src/lib/api.ts:110` `err.response?.data as ErrorPayload | undefined` (unvalidated server payload)
  - `frontend/src/pages/AdminPortalPage.tsx:786`, `:814`, `:822` `value as UserRole` (select value cast to enum without a guard)
  - `frontend/src/pages/GrowthPipPage.tsx:371` `value as PipMilestoneStatus`
  - `frontend/src/pages/TeamGoalsPage.tsx:94` `Promise.resolve({} as never)` (the weakest pattern: silences the type for a branch)
- `as const`: 12 hits (safe; literal narrowing).
- `unknown`: 5 non-test hits, used correctly at `frontend/src/lib/api.ts:85` (interceptor error), `frontend/src/lib/utils.ts:50-51` (`getErrorMessage(error: unknown, ...)`), and generic parameter lists in `api.ts:124-125`.
- `frontend/src/lib/api.ts:89` uses `error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined` to attach a retry flag (intersection cast, acceptable but untyped at runtime).

### Inferences
- The `as` casts on select values (AdminPortalPage 786/814/822, GrowthPipPage 371) are the main type-safety gap. They trust UI strings to be valid enum members. A `Object.values(UserRole).includes(value)` guard or a zod enum parse would make them checked.
- The non-null assertions are guarded by UI state in the cases read, but nothing in the type system ties the guard to the assertion. Optional chaining or an early return is the usual fix.

### Gaps
- Did not verify each `!` assertion for runtime safety in full; the list is complete by grep, but each guard was not traced.

## Is destructuring used consistently?

### Takeaway
Destructuring is the dominant style for React props (69 destructured function-parameter signatures, 0 uses of `props.x`), and object destructuring appears 22 times in `const { … } =` form. The inconsistency is in local variable access: a few plain `const x = y.z` reads sit next to destructured code, and some reads use `?.` in place of destructuring.

### Cited Findings
- Props destructuring in parameters: 69 hits (`function X({ … }: …)` in `.tsx`, non-test). `props.<name>` usage: 0 hits.
- `const { … } = …` object destructuring: 22 hits (non-test).
- Plain member reads into a local: 5 hits, e.g. `frontend/src/pages/Feedback360Page.tsx:547` `const aggregate = aggregateQuery.data;`, `frontend/src/pages/TeamGoalsPage.tsx:291` `const item = row.original;`, `frontend/src/components/charts/EChartBox.tsx:15` `const el = containerRef.current;`. These are reasonable single reads but are not destructured.
- Modern syntax in use: optional chaining and nullish coalescing (`??`), logical assignment `??=` (`frontend/src/lib/session.ts:55`), arrow functions, `async`/`await`, template literals, `Promise.resolve`. No `var` (0 hits), no `React.FC` (0 hits), 6 `forwardRef` uses.
- Destructuring of nested state is mixed: `frontend/src/context/AuthContext.tsx` reads `usersQuery.data`, `meQuery.isError`, `accessStatusQuery.data` by dotted access in the same function that destructures nothing from them. That is consistent within the file but not with the props pattern.

### Inferences
- The project's own convention (destructure props, plain reads for query objects) is reasonable. A written rule would make it explicit: destructure props and options objects; use dotted access when the object is a query result or ref that will be passed on whole.
- The "consistency" problem is more about `!`/`?.`/`as` being used in different ways for the same situation than about destructuring itself.

### Gaps
- No ESLint rule enforces destructuring (`prefer-destructuring` is not enabled). Whether the team wants it enforced is a policy choice.

## Where is auth and session data stored?

### Takeaway
The access token is held only in module memory, and the refresh token is an HttpOnly cookie managed by the gateway. The token is never written to localStorage or sessionStorage. Two non-token values are written to localStorage (a dev user ID and a calibration session ID), and the production identity path does not use storage at all.

### Cited Findings
- Access token: module-scoped variable `let accessToken: string | null = null;` in `frontend/src/lib/session.ts:27`. Read by `getAccessToken()` (`:30`), set by `setAccessToken`, `loginWithPassword` (`:43`), and `refreshSession` (`:58`). Cleared on logout (`:73`) and failed refresh (`:62`).
- Refresh token: documented in `frontend/src/lib/session.ts:17-21` as an HttpOnly cookie set by the gateway, sent with `withCredentials: true` (`:24`). The server side is not in this repo's frontend, so the HttpOnly/Secure/SameSite attributes are not verified here.
- Authorization header: `frontend/src/lib/api.ts:75-77` (request interceptor) and `frontend/src/lib/session.ts:76` (logout). `frontend/src/components/layout/NotificationCenter.tsx:81` passes `accessTokenFactory: () => getAccessToken() ?? ''` to SignalR.
- Dev-only identity: `frontend/src/lib/api.ts:78-79` sends `X-Dev-User-Id` only when `isDevelopmentIdentityMode()` is true and there is no bearer token. The comment at `api.ts:37` says production identity is enforced at the gateway.
- localStorage usage (non-test src):
  - `frontend/src/context/AuthContext.tsx:38`, `:73`, `:78`, `:82`, `:132`: key `pas_active_user_id` (`USER_STORAGE_KEY`, line 25). Stores the selected dev persona ID. Not a credential, but it is an identity value, and it is written in all modes that reach that code (guarded by `isDevelopmentIdentity` in most branches).
  - `frontend/src/pages/CalibrationPage.tsx:631`, `:662`, `:694`: stores a calibration session ID under `storageKey`. Not a credential, but a server-side resource ID persisted client-side.
- sessionStorage, cookies written by JS (`document.cookie`), IndexedDB: 0 hits.
- `dangerouslySetInnerHTML` / `innerHTML` / `eval` / `new Function` / `window.open`: 0 hits in non-test src.
- Content Security Policy is set in `frontend/nginx.conf:17`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self';`. Also `X-Content-Type-Options: nosniff` (`:13`), `X-Frame-Options: DENY` (`:14`), `Referrer-Policy` (`:15`).
- Guidance: OWASP HTML5 Security Cheat Sheet says not to store session identifiers in localStorage because JavaScript can always read them. [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html) (cited from search snippet; full page not fetched). The OWASP Session Management Cheat Sheet requires session storage to be secure. [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

### Inferences
- The token design matches OWASP guidance: short-lived access token in memory, refresh token in an HttpOnly cookie. The cost is that a page reload needs a refresh round-trip (`api.ts:84-98` handles one 401 retry).
- The localStorage keys are not tokens, so they are not a credential leak. They should still be listed in the standard as "allowed" with a reason, so the rule is clear.
- `'unsafe-inline'` in `style-src` (nginx.conf:17) is the one CSP weakness; it is usually needed for inline style props from UI libraries. Record the trade-off.

### Gaps
- The gateway (cookie attributes, rotation, CSRF defence for the refresh endpoint) lives outside this repo; not verified.
- Did not check the `security` headers for the Vite dev server (only nginx.conf was read).

## Input validation and error display

### Takeaway
Validation uses `react-hook-form` with `zodResolver` in 5 files. Server error messages are shown through `getErrorMessage`, rendered as React text (auto-escaped), so there is no HTML injection path found. Values from `<select>` controls are cast to enums without a runtime check.

### Cited Findings
- `zod` imported in 5 non-test files; `react-hook-form` used in 5 non-test files; `zodResolver` appears 17 times (non-test lines).
- `frontend/src/lib/api.ts:110-117`: the error payload is cast (`as ErrorPayload | undefined`) and the message is taken from `payload.error ?? payload.title ?? fallback`. The payload is not validated; a malformed server body becomes a string message.
- `getErrorMessage` (`frontend/src/lib/utils.ts:51`) is used 34 times in non-test src, so most error displays go through one helper.
- `ApiError` (`frontend/src/lib/api.ts:46-57`) is defined and used inside `api.ts`; no other module imports it (grep).
- `frontend/src/lib/session.ts:46-49`: login errors are mapped to fixed messages by status code (401, 429, other), so the server text is not displayed for auth failures. Good practice.
- Radix / React escaping: no `dangerouslySetInnerHTML` (0 hits).
- `zod` schemas are not used for API response parsing; server DTOs are typed by hand in `frontend/src/types/api.ts` and trusted via generics (`request<T>`, `api.ts:100`).

### Inferences
- The highest-value validation gap is runtime parsing of API responses. Typed generics give compile-time safety only; a schema (zod) at the `request` boundary would catch contract drift.
- Select-to-enum casts should use a guard or a zod enum parse.

### Gaps
- Did not confirm which server-side validation rules exist; only the client was audited.

## Recommended standard and quick wins

### Takeaway
Adopt a short written standard that matches existing practice, then turn on the three or four rules that catch the current gaps. Most items are configuration-only changes.

### Cited Findings
- Verified baseline: `tsc --noEmit` passes; `eslint src --max-warnings 0` passes; no `any`, no `@ts-ignore`, no `eslint-disable`, no `innerHTML`.
- TypeScript guidance: `noUncheckedIndexedAccess` is recommended as the first flag to add because it surfaces real indexing bugs; `exactOptionalPropertyTypes` comes later. [TypeScript tsconfig reference](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess).
- typescript-eslint: `@typescript-eslint/no-non-null-assertion` is in the `strict` preset; the rule's suggested fix is optional chaining or a guard. [typescript-eslint rule](https://typescript-eslint.io/rules/no-non-null-assertion).

### Inferences — proposed standard
1. Types: keep `strict`. Add `noUncheckedIndexedAccess: true` (quick win; new errors expected, mostly in list/index code). Consider `noImplicitOverride` (low impact, no classes here, so optional). Defer `exactOptionalPropertyTypes`.
2. Lint: add `@typescript-eslint/no-non-null-assertion` as `error` (10 sites to fix). Add `@typescript-eslint/consistent-type-assertions` with `assertionStyle: 'as'` and `objectLiteralTypeAssertions: 'never'` so `{} as never` is flagged. Consider `strictTypeChecked` later for `no-unsafe-*`.
3. Casts: replace `value as UserRole` and `value as PipMilestoneStatus` with a type guard or `z.nativeEnum` parse (AdminPortalPage 786/814/822; GrowthPipPage 371). Replace `{} as never` (TeamGoalsPage 94) with a typed empty value.
4. Non-null: replace `x!` with optional chaining or an early return (main.tsx:6 can use a thrown error if the root is missing).
5. Boundary validation: parse API responses with zod at `request<T>` for at least auth and high-risk endpoints (`api.ts:100-121`).
6. Storage: document the rule "access and refresh tokens are never stored in Web Storage; only non-secret IDs may be stored in localStorage" (cite `session.ts:17-21`). Consider whether calibration session IDs (`CalibrationPage.tsx:631-694`) should be in component state or the URL instead.
7. Destructuring: write the rule as "destructure props and options; use dotted access for query and ref objects". Optional: `prefer-destructuring` (noisy; not recommended without a team decision).
8. Errors: keep `getErrorMessage` as the single display path. Do not render raw server strings as HTML (already true).
9. CSP: track removal of `'unsafe-inline'` from `style-src` as a longer-term item (needs a nonce or hash strategy).

### Quick wins (configuration only, roughly ordered by value)
1. Add `noUncheckedIndexedAccess` to `tsconfig.json`.
2. Enable `@typescript-eslint/no-non-null-assertion` and `@typescript-eslint/consistent-type-assertions` (`objectLiteralTypeAssertions: 'never'`).
3. Check the `build` script's `tsc -b` emit behaviour (see first section).
4. Remove `allowJs` if no JS sources need checking (not verified: check for `.js` files under `src`).

### Gaps
- Effort estimate for the flags was not measured (no run with the flags enabled).
- Team preference on destructuring enforcement is unknown.
