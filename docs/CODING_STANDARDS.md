# Coding Standards

These standards apply to the PeoplePulse repository. Existing Architecture Decision Records (ADRs), especially those in
`docs/DECISION_LOG.md`, take precedence when a rule and an implementation choice conflict.

## 1. General Engineering

- Keep changes small, task-focused, and complete.
- Follow existing architecture, names, folders, helpers, and patterns before introducing a new abstraction.
- Do not add speculative features, demo-only branches in live code, or protected demographic or raw salary data.
- Do not silently swallow failures. Preserve the HTTP/API error, log the relevant server-side context, and return a
  safe user-facing message.
- Make configuration and policy thresholds explicit and environment-overridable; do not hardcode business rules that
  are documented as configurable.
- No secrets, credentials, `.env` values, or private tokens in source or git history.
- Never push to `main`, send email, publish external documentation, or run a live Docker stack unless the user explicitly
  requests that operation.
- Never use broad or destructive git/filesystem cleanup. Prefer targeted, reversible commands.
- Windows host constraints apply: use Windows paths and `npm.cmd`; do not assume unsigned native Node/Python binaries
  run on the host.

## 2. Communication and Autonomy

- Lead with the outcome and state the meaningful change first.
- Use short, complete updates: implementation, validation, and blockers only.
- Do not narrate routine tool use or ask unnecessary questions.
- Operate autonomously and make reasonable reversible assumptions. Ask only for a genuinely blocking, high-impact
  decision that cannot be resolved from repository evidence.
- Do not claim completion until the outcome is verified and persistent.
- When work is incomplete or blocked, state the exact remaining blocker and the last verified fact.
- Never expose hidden reasoning, confidential prompts, credentials, or unrelated session data.
- Preserve prior project decisions in `memory/` and update them when a user decision or implementation state materially
  changes.

## 3. Repository and Git

- Work on the active feature branch; do not modify `main`.
- Keep generated files out of source changes unless they are intentional build artifacts or required by the project.
- Use conventional, scoped commit messages, for example `fix(frontend): prevent stale review scores`.
- Commits must include the required Copilot co-author trailer when Copilot creates a commit.
- Review `git diff --stat`, `git diff --check`, and the actual diff before completion.
- Do not amend, force-push, reset, or revert unrelated work.

## 4. .NET and C# Standards

### Structure

- Use one bounded context per service: `OrgService`, `AppraisalService`, `NotificationService`, and `ApiGateway`.
- Put HTTP endpoints in `Program.cs` or endpoint modules, domain behavior in services, persistence in EF Core contexts,
  and cross-service contracts in `shared/Contracts`.
- Keep public services behind `ApiGateway`; React must never call downstream services directly.
- Trust only gateway-verified identity headers downstream. Strip and re-add identity at the gateway.

### C# Style

- Use PascalCase for public types and members, camelCase for parameters and locals, and `_camelCase` for private fields.
- Destructure/deconstruct only when it names both values clearly; do not chain positional deconstruction that obscures
  domain meaning. Prefer explicit fields, named records/DTO properties, and tuple names.
- Group `using` directives by namespace, sort `System.*` first, and remove unused imports.
- Alias ambiguous or long namespaces/types only when it materially improves clarity, for example
  `using AppraisalStatus = PeoplePulse.AppraisalStatus`; never alias to hide poor names or unrelated dependencies.
- Prefer file-scoped namespaces and one public top-level type per file unless the existing endpoint/module pattern
  explicitly groups small private types.
- Keep class and method names domain-specific: `GoalAppService`, `SubmitGoalAsync`, and `CanManageEmployeeAsync`.
- Use explicit access modifiers; prefer primary constructors only when they improve existing style.
- Keep methods short and cohesive. Extract state-machine, authorization, mapping, and validation logic rather than
  duplicating it.
- Use `async`/`await` end to end. Return `IResult` or typed action results consistently with the existing service.
- Use nullable reference types and avoid null suppression except in proved framework-owned flows.
- Use `decimal` for percentages and monetary policy values. Never use floating point for exact weightage or score rules.
- Do not use `NotImplementedException` or placeholder behavior in production endpoints.

### .NET Project and Import Layout

- Keep project-level conventions in `.editorconfig`; do not duplicate formatting rules in individual IDE files.
- Organize project folders as `Data`, `Entities`, `Services`, `Validators`, `Middleware`, `Contracts`, `Consumers`, and
  `Hubs` only when that category exists. Do not add parallel package structures for the same responsibility.
- Each service owns one namespace and must not import another service's implementation types.
- Import shared contracts and framework namespaces at the top of the file only; use fully qualified names only to avoid
  ambiguity or in very small generated/framework files.
- Use dependency injection for EF Core contexts, validators, HTTP clients, configuration, clock, and external adapters.
- Constructor injection is preferred over service locator patterns. Constructor parameters must be interfaces or narrow
  concrete framework types, in stable dependency order.
- Project references must follow the dependency graph:
  `ApiGateway -> shared Contracts`; `business services -> shared Contracts`; tests may reference service projects and
  shared contracts, but services must never reference test projects.
- Keep `Program.cs` thin: configuration, middleware, routing, and DI composition only. Put business behavior in named
  services and validation in FluentValidation or explicit domain guards.
- Use cancellation tokens end to end for HTTP/database/event operations.
- Use `ConfigureAwait(false)` only in library code where the framework conventions require it; ASP.NET request pipelines
  and Minimal APIs should normally omit it.
- Add analyzer findings to `.editorconfig` only after measuring them against the solution. Do not disable warnings with
  inline suppressions unless the framework/API contract makes the warning false-positive.

### EF Core and Data

- Keep database schemas isolated (`org_db`, `appraisal_db`) and use separate DbContexts.
- Require migrations or seed/migration-safe changes for schema updates.
- Be careful with child-collection replacement; add/remove entities explicitly and keep concurrency rules compatible
  with EF Core.
- Preserve append-only audit behavior and database triggers. Do not add update/delete paths that bypass audit logging.
- Store only approved sensitive fields. Compensation stores percentage and promotion data only; never raw CTC/salary.
- Use UTC timestamps and soft or explicit lifecycle state where the domain requires history.

### API, Authorization, and Validation

- Validate all role, reporting-line, cycle, ownership, and state-transition rules in the backend.
- Apply gateway authentication and downstream internal-gateway-secret middleware to every non-public endpoint.
- Return `400` for invalid input, `403` for forbidden cross-actor actions, `404` for withheld resources, and `409` for
  concurrency conflicts.
- Never trust a caller-supplied actor or employee ID where the authenticated principal is required.
- Enforce the three-role model (`Admin`, `Manager`, `Employee`) and recursive reporting-tree isolation.
- Redact uncalibrated manager feedback and unreleased compensation at the DTO boundary.
- Keep PIP and private L2 notes confidential in both API responses and notifications.

### .NET Testing

- Cover state transitions, exact decimal calculations, authorization/IDOR cases, audit insertion, concurrency conflicts,
  and notification events.
- Use xUnit and the existing FluentAssertions/integration-test patterns.
- Integration tests must isolate databases and external event buses.
- Run `dotnet build PerformanceAppraisal.sln` and `dotnet test PerformanceAppraisal.sln` in CI or as a focused container
  check when .NET validation is in scope.

## 5. Frontend TypeScript and React Standards

### Type Safety

- TypeScript strict mode is required. No `any`, `@ts-ignore`, or broad casts.
- Import from the `@/` alias for all code under `frontend/src/`; relative paths are reserved for the UI barrel's
  same-folder re-exports.
- Use destructuring for object props and query/auth values at the component boundary, and destructure response DTO fields
  only when multiple fields improve clarity:
  `const { currentUser, activeCycle } = useAuth();`
- Prefer named imports and destructured imports rather than namespace-importing modules:
  `import { Button, Card } from '@/components/ui';`
- Alias ambiguous imports locally only when the name conflicts or the domain needs a clearer meaning:
  `import { UserRole as AppUserRole } from '@/types/enums';`
- Never rename a general framework or project symbol without a real collision or readability benefit.
- Use `import type` for type-only imports. Keep runtime enums and values separate from type imports.
- Remove unused imports; formatter and ESLint enforce it.
- Prefer DTOs and enums from `frontend/src/types/`; keep API models aligned with backend contracts.
- Use Zod for external or form input, React Hook Form for form state, and TanStack Query for server state.
- Use the shared Axios `httpClient` and `ApiError` flow. Do not introduce direct `fetch` calls or duplicate interceptors.
- Do not calculate exact business-decimal values in the browser; use backend-authoritative data and perform display-only
  rounding carefully.

### React Structure

- Raw `<div>` elements are prohibited in TSX. Use `Flex` for one-dimensional layouts and `Grid` for grid layouts.
- `Flex` and `Grid` are the only container primitives in application UI. Import them from
  `@/components/ui/Layout` or through `@/components/ui`.
- Use the shared `Button` component for buttons; raw `<button>` is reserved for its implementation in
  `components/ui/Button.tsx`.
- Every `Flex` with multiple children must explicitly declare `direction`. Use `direction="col"` for vertical stacks
  (including `space-y-*`, `divide-y-*`, form field groups, and stacked card content) and `direction="row"` for
  horizontal layouts; do not rely on the Flex default.
- Use semantic elements (`button`, `label`, `nav`, `main`, `header`, `section`, `article`) when they provide accessible
  meaning; otherwise use `Flex` or `Grid`, never a raw `div`.
- Add a stable, kebab-case `data-testid` to each page root and complex reusable widget that needs a deterministic test
  hook. Keep the same ID across preview/live implementations of the same page. Prefer accessible role/name queries in
  tests; use test IDs for containers or otherwise indistinguishable controls, not as a substitute for accessibility.
- Extract preview and live implementations only where the dual mode is intentionally required.
- Keep components focused and avoid page-level components becoming unrelated feature owners.
- Use TanStack Query for loading/error/data lifecycle. Use local state for interaction-only state.
- Avoid synchronous state updates in effects. Derive values with `useMemo` or respond in event/mutation handlers.
- Extract every JSX event callback into a domain-specific `handle...` function.
- Names must begin with `handle` and describe the action, for example `handleSubmitGoalPlan`, not `handleSubmit`.
- Preserve keyboard focus, Escape close behavior, labels, accessible names, status text, and mobile responsiveness.
- Keep UI preview data isolated from live API mode.

### Frontend Styling

- Reuse `components/ui`, Tailwind primitives, Lucide, TanStack Table, and ECharts.
- Follow the Obsidian-Rail and Tactile Bento design system (`docs/DESIGN_SYSTEM.md`); do not introduce ad hoc palettes or glassmorphism.
- Use the current AndorTech crimson and charcoal palette.
- Use responsive Tailwind classes and test desktop plus `390px` mobile layouts.
- Do not add horizontal page overflow or fixed widths that break small screens.
- Never render native form or table elements in pages; use the `components/ui` equivalents:
  `Select` / `FormSelect` (react-hook-form bound, built on `@radix-ui/react-select`, the shadcn Select primitive),
  `Input`, `Textarea`, `Checkbox` / `CheckboxField`, `Label`, `FormField` (label + control + hint + error),
  and `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell`, `TableContainer`.
- Every `FormField` control has an `id` matching `htmlFor`; every `Select` has an `aria-label` or field label and a
  `data-testid`.
- Spacing comes from shells, not ad hoc margins: `PageShell` (page root, `gap-6`), `Section` (card with standard
  header and `p-5` body), `Stack`, `FormGrid`, and `FormActions`. Use `gap-*` on flex/grid containers; do not use
  `space-y-*` / `space-x-*` there (they stack on top of `Flex`'s default gap).
- In tests, pick `Select` options with `chooseOption` from `src/test/selectHelpers.ts`.
- Never restyle `Button` through `className`; pick a variant (`primary`, `secondary`, `success`, `success-soft`,
  `warning`, `amber`, `danger`, `danger-ghost`, `link`, `ghost`, `inverse`, `cobalt`) and size (`sm`, `default`, `lg`,
  `icon`). `className` on components is for layout only (margins, width, grid placement).
- White bordered surfaces are `Card` (accepts `Flex` layout props) or `Section`, never hand-built `rounded border bg-white`.
- **No utility lists in JSX.** Two or more Tailwind utilities on one element get a `pp-` class in `frontend/src/styles/<page>.css` built with `@apply`; JSX carries only the class name (a single utility may stay inline). Control base looks (button, badge, input, select, tabs, table) sit in `@layer components` so a call site can override them; everything else sits in `@layer utilities` so it beats the `Flex`/`Grid` defaults.
  Add a new utility there (or a component) instead of repeating a long class string in more than two places.
- Field and form errors render with `FieldError`; do not hand-style error paragraphs.
- Overlays use `Modal` or `Sheet`/`Drawer` (Radix Dialog) and segmented controls use `SegmentedTabs` (Radix Tabs);
  never hand-roll `role="dialog"`, Escape listeners, or focus handling. New interactive widgets (popover, tooltip,
  dropdown menu, combobox) must wrap the matching Radix primitive inside `components/ui` (ADR-016).
- Colours come only from theme tokens (`bg-primary`, `text-muted-foreground`, `border-border`, …) defined in
  `src/index.css`; no hex literals in classes or components. Charts use `themeColor()` from `@/lib/theme`.
  Neutral greys are `zinc`, never `slate`.

### Frontend Testing

- Jest, React Testing Library, and user-event are the standard test stack.
- Test user-visible behavior and state transitions, not implementation details or constants.
- Add focused tests for fixed bugs, especially rating calculations, validation, RBAC, preview/live boundaries, and
  accessibility-facing text.
- Mock network boundaries with the existing Axios adapter patterns; do not depend on live services in unit tests.
- Run lint, format check, typecheck, tests, and build before frontend completion.

## 6. Python and Analytics Standards

- Keep FastAPI analytics endpoints internal and gateway-protected.
- Use read-only database access and role-scoped recursive reporting queries.
- Keep SQL column quoting compatible with EF Core naming where PostgreSQL tables contain PascalCase columns.
- Use Polars/SciPy only for approved statistics. Use clear, tested functions and no inferred protected attributes.
- Enforce minimum-sample thresholds before manager leniency/severity z-scores.
- Report compensation as increment percentage points, never salary-weighted or raw-CTC data.
- Do not implement promotion-equity analysis until an approved demographic dataset exists.
- Test gateway secrets, role enforcement, aggregation math, and privacy redaction.

## 7. SQL and EF Core Interoperability

- Use migrations for schema changes and keep seed data deterministic.
- Use UTC and explicit precision for decimal/percentage columns.
- Preserve database constraints and append-only triggers.
- Quote EF Core PascalCase identifiers when referenced from Python SQL.
- Never add cross-service joins in transactional business services.
- Analytics may read both databases with read-only accounts only.

## 8. Security and Privacy

- Assume every inbound service request is untrusted.
- Enforce authorization in the backend, not only in UI or navigation.
- Prevent IDOR by ownership and reporting-line checks on every object.
- Keep 360 feedback visible only to the employee's L1/L2 managers and Admin; never to the employee (server-enforced).
- Hide `L2PrivateNote`, uncalibrated reviews, rejected/pending compensation, and confidential PIP data from unauthorized
  actors and notifications.
- Minimize data; never log passwords, secrets, full 360 comments, PIP notes, or raw personal compensation.
- Run gitleaks, Semgrep, and Trivy gates in CI where applicable.
- Treat local hardcoded-user and persona-switcher behavior as development-only.

## 9. Testing and Verification

Use the smallest relevant check that proves the changed behavior:

```powershell
# Frontend
cd frontend
npm.cmd run lint
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd test -- --runInBand
npm.cmd run build
npm.cmd audit --audit-level=moderate

# .NET
dotnet build PerformanceAppraisal.sln
dotnet test PerformanceAppraisal.sln

# Python
python -m pytest services/AnalyticsService/tests -v
```

Do not start Docker or run a live stack for ordinary code changes. Docker verification is appropriate only when requested
or required to validate deployment/runtime behavior.

## 10. Review Checklist

Before handoff, verify:

- [ ] The change has one clear purpose and no unrelated modifications.
- [ ] Types, lint, formatting, tests, and build relevant to the change pass.
- [ ] API ownership, role, reporting-line, cycle, and state rules are preserved.
- [ ] `git diff --check` is clean and the diff contains no secrets or debug output.
- [ ] Sensitive redaction, 360 feedback visibility, compensation privacy, and PIP confidentiality are intact.
- [ ] Database changes include migrations, constraints, and audit behavior.
- [ ] Frontend changes use Axios/TanStack/React Hook Form/Zod and accessible handlers.
- [ ] Frontend imports use `@/` aliases and named/destructured imports consistently; local aliases resolve real conflicts.
- [ ] .NET imports are sorted, namespaces are file-scoped where appropriate, and ambiguous types use clear aliases.
- [ ] Documentation and memory are updated only when project behavior or decisions changed.
- [ ] No commit, push, email, external publish, or live Docker action was performed unless approved.
