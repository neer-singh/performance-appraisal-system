# Work loop rule (HARD RULE, overrides "narrowest test only" for finishing a task)

Every task runs in loops. Never report "done" until a check loop finds nothing left.

1. **Homework first.** Before editing: read the affected code, tests and docs; list what the task touches (frontend, backend, data, docs). Write the task list.
2. **Work loop.** Take one item from the list, finish it, then run its check loop before moving on.
3. **Check loop (after every item).** Run in order and fix until all are clean:
   - `cd frontend && npx prettier --write src && npx tsc --noEmit && npx eslint src --max-warnings 0 && npx jest`
   - Backend touched: dotnet format and tests via Docker (see memory notes), per project.
   - Rebuild and restart the changed service (`infra/`: build then `up -d --no-deps <svc>`; gateway needs the demo overlay).
   - Look at the real screen (headless Chrome script) at desktop and 390 px; check console errors and HTTP errors.
4. **Gap loop.** Re-read the original request and the list. Any gap, new bug or skipped check becomes a new item. Repeat steps 2-3. Stop only when a full pass finds nothing.
5. **Report.** Say what was verified and what was not. Never claim an unverified thing is done.

Other rules: reply in Hinglish, simple words, write full forms before short forms, ask with AskUserQuestion when a choice is the user's, commit only when asked (or when told to finish completely), never print secrets from `infra/.env`.
