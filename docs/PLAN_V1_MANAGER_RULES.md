# Plan: manager's v1 rules

Each phase ends with: build, frontend typecheck/lint/tests, browser run on database copies, commit (if approved).

## Phase 1: 360° feedback by manager request
- New `feedback_requests` (employee, raised by, cycle, note) and `feedback_entries` (request, provider, rating 1-5, comment, submitted at).
- Raise: employee's L1/L2 for their tree; Admin for anyone. Providers: any active employee.
- See results: that manager chain and Admin only. The employee sees nothing. Providers see only their own.
- People picker: type-to-search, `GET /api/org/directory?q=&take=20`.
- Remove self-nomination, L1 approval, anonymity aggregate. Drop the old peer tables and their data (user approved).
- L1 and L2 (direct and skip-level) can both raise requests and see results.
- Timeline: no feedback rows visible to the employee.

## Phase 2: goal flow
- Approve locks goals. Employee raises "request edit" with a reason; manager approves or rejects.
- Manager marks each goal complete and rates it 1-5; the rating pre-fills the L1 KRA rating (editable).

## Phase 3: review form
- 9 competencies (Quality of Work, Productivity, Communication, Teamwork, Problem Solving, Initiative,
  Time Management, Adaptability, Technical/Job Knowledge), for everyone, replacing the role rubrics in new cycles (past reviews keep theirs).
- Strengths, areas for improvement, overall rating (5 labels), overall comments, employee sign-off.
- Development plan section: employee writes, manager reviews and signs off.

## Phase 4: Admin edit and delete
- Soft delete (`DeletedAtUtc`, `DeletedBy`) with restore, for users, departments, cycles, goal plans,
  reviews, feedback, pay recommendations, PIPs, development plans.
- Every change needs a reason and writes an audit row.

## Phase 5: coding standards
- `noUncheckedIndexedAccess`, type-checked ESLint rules, remove non-null assertions and unchecked casts,
  zod parsing for enum values from UI and API.

## Later
- Confluence update (user will ask). Per-user passwords / SSO.
