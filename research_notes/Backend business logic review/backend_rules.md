# Backend Business Logic Review (AppraisalService, OrgService, ApiGateway, NotificationService)

Snapshot: 2026-12-14, branch feat/phase1-foundation-and-goals. Read-only review. No files changed, .NET tests not run, dotnet build not run.

Sources are repo-relative file:line references in place of URLs. Paths below are under `services/` unless noted. Line numbers were read from the working tree and may drift if the files change.

## Summary and priority order

### Takeaway
The state machines are mostly sound: goal, review, PIP and compensation transitions check the current status before moving, and the tests cover most guards. The main gaps are separation of duties for Admin (compensation can be recommended, approved and finalised by one Admin; an Admin-created PIP is self-co-signed), concurrency (GoalPlan and AppraisalReview have no optimistic-concurrency token), a 360 nomination cap that can be bypassed, and missing audit rows for several 360 and calibration actions.

### Cited Findings
Priority order, highest first:

1. **Compensation separation of duties (High).** An Admin can recommend (`Phase3Service.cs:436`, Admin bypasses the L1 check), approve at manager stage (`Phase3Service.cs:504-515`, the self/recommender check is skipped for Admin via `!adminActor`), and approve at final stage (`Phase3Service.cs:539-550`, no check that `AdminApproverId != RecommendedById` or `!= ManagerApproverId`). One account can take a merit increase from recommendation to Approved. The test at `tests/AppraisalService.Tests/AppraisalServiceBranchCoverageTests.cs:270-289` only asserts the 403/409 guards and does not cover this path.
2. **Concurrency on goals and appraisal reviews (High).** `GoalPlan` (`Domain/Entities.cs:12-27`), `Kra`, and `AppraisalReview` (`Domain/Entities.cs:100`) have no `Version` field and no `IsConcurrencyToken` in `Data/AppraisalDbContext.cs` (only PeerNomination, CompensationRecommendation, PipPlan and PipMilestone have one). Every goal and review transition is a read-check-write with last-writer-wins. Example TOCTOU: `GoalAppService.SaveDraftAsync` (lines 106-119) loads a Draft plan, `SubmitAsync` (lines 203-217) commits Submitted, then `SaveDraftAsync` commits its KRA replacement. The Submitted plan now holds KRAs that were never validated for the 100% rule. The same race applies to `ReviewAsync` (line 293-308) against a concurrent edit.
3. **Admin can do both L1 and L2 and calibrate the same employee (Medium-High).** `AppraisalReviewService.cs:364` skips the `CanManage` relation check for Admin. Nothing stops the same actor submitting L1 (line 335-472) and then L2 (line 479), and `ManagerKraRating.ReviewerId` (line 444) is just the actor. The L2 level check compares only the status (`:387-391`), not that the L2 reviewer differs from the L1 reviewer. Calibrate (`:561-603`) is Admin-only and has no check against the reviewers. Net effect: a single HR account can produce the whole appraisal and sign it off.
4. **360 nomination cap bypass (Medium).** `Phase3Service.cs:39` enforces 1-10 per request only. `NominateAsync` (lines 28-80) never counts existing nominations for the cycle, so repeated POSTs can create well over 10 nominees. The unique index on (CycleId, EmployeeId, ReviewerId) only stops duplicates.
5. **Audit gaps (Medium).** `AuditLogs.Add` is missing from: peer nomination approve/reject (`DecideNominationAsync`, `Phase3Service.cs:141-164`), peer feedback submit (`SubmitPeerFeedbackAsync`, `:189-207`), peer nominate (`:24-61`), calibration session create (`:258-282`). Approvals and changes in goals, reviews, compensation and PIP do write audit rows (`GoalAppService.cs:71-85`, `AppraisalReviewService.cs:163-164`, `Phase3Service.cs:137-150`, `PipService.cs:56-59`).
6. **PIP duplicate open plan race (Medium).** The open-PIP check (`PipService.cs:63`) is a read-then-insert. The index on (CycleId, EmployeeId, Status) at `Data/AppraisalDbContext.cs:247` is non-unique, so two concurrent creates both succeed. The `catch (DbUpdateException)` at `PipService.cs:128` cannot fire.
7. **Admin-created PIP is self-co-signed (Medium).** `PipService.cs:40-41` and `:80-81` set `CosignedById = actorId` when the creator is an HR/Admin. `CosignAsync` (line 178) blocks self-cosign, but the create path bypasses it. The test at `tests/AppraisalService.Tests/PipServiceTests.cs:73` asserts this as intended. It is a separation-of-duties choice that should be a decision, not a default.
8. **Rejected compensation is terminal and blocks re-recommendation (Medium, design question).** `Phase3Service.cs:449-452` blocks any new recommendation for the employee and cycle when any row exists, including Rejected. The unique index (`AppraisalDbContext.cs:235`) enforces the same. Rejected is terminal (test at `AppraisalServiceBranchCoverageTests.cs:434-436`). There is no path to correct a rejection.
9. **Composite rounding inconsistency (Low).** `AppraisalReviewService.cs:637`, `:640`, `:643-645` use `Math.Round` default (banker's, ToEven). Goal weights use `MidpointRounding.AwayFromZero` (`GoalStateMachine.cs:55`, `GoalAppService.cs:131`). Example: 3.125 becomes 3.12 in composites but 3.13 in weights.
10. **Compensation audit BeforeJson is hard-coded (Low).** `Phase3Service.cs:565` writes the expected prior status for the stage, not the real one. If the decision is rejected for a 409 this is not reached, but it is still not a true before-image.
11. **Notifications have no consumer-side dedupe (Low-Medium).** `services/NotificationService/Consumers/GoalEventConsumers.cs:11-34` pushes an in-app row and sends email on every delivery. The AppraisalService outbox has a 30-minute duplicate window (`services/AppraisalService/Program.cs:62-67`), but at-least-once redelivery can still double-send. `GoalSubmittedConsumer` (line 16) falls back to the employee's own email when no L1 exists.
12. **Gateway and config (Low, check before prod).** `gateway/ApiGateway/appsettings.json` still has `"AuthMode": "HardcodedSwitcher"` and the dev secret `dev-gateway-secret-change-in-prod` in the file (Gateway `InternalGateway:Secret`). The services refuse that secret outside Development (`services/AppraisalService/Program.cs:22-27`), which is good. Confirm the production secret override and that the gateway applies the same guard. Gateway header handling is sound: it strips `X-User-*` and `X-Gateway-Secret` from inbound requests (`gateway/ApiGateway/Program.cs:326-333`) and re-adds them from the validated principal (`:346-349`).
13. **Minor items.**
    - PIP milestones can be completed in any order and without a due-date check (`PipService.cs:231-236`).
    - The `"HR"` literal role is accepted in `IsHrAdmin` (`PipService.cs:529`) but is not in `AppRoles` (`shared/Contracts/Security/InternalHeaders.cs:14-20`). Other services accept only Admin. A future `HR` role would silently gain PIP co-sign power.
    - Goal lock and unlock by Admin (`GoalAppService.cs:370-460`) have no self check. Goal approval does (`:278`).
    - Starting a self-appraisal silently moves goals Approved to Locked (`AppraisalReviewService.cs:193-196`). Confirm this is intended.
    - Composite falls back to KRA-only with no competency framework (`AppraisalReviewService.cs:643-646`), silently dropping the 70/30 split.
    - `GetPeerAggregateAsync` returns `ResponseCount` even when the aggregate is withheld (`Phase3Service.cs:251`). This is covered by a test, so it is intentional, but it discloses how many raters responded.

### Inferences
- Fixing item 1 and item 3 together needs one rule: the actor who recommends, approves, or reviews for an employee cannot be the same actor at any later stage. Enforce it in the service with stored actor IDs (already stored on `CompensationRecommendation` and `ManagerKraRating`), not only in the UI.
- Items 2 and 6 are the same class of bug. Add `Version`/`RowVersion` to `GoalPlan` and `AppraisalReview`, and a filtered unique index on PipPlan (`WHERE Status IN ('PendingApprovals','Active')`).
- Items 4 and 5 are small fixes that bring the 360 flow up to the audit standard of the other flows.

### Gaps
- No runtime verification: tests were not run, and dotnet build was not run.
- Admin role matrix in the UI was not compared with these rules.

## 1. Workflow state machines

### Takeaway
Goal, self-review, manager review, compensation and PIP transitions are all guarded by the current state, and the forbidden jumps return 409. The gap is not the state graph but the lack of concurrency control, which lets a guarded transition race with an unguarded write.

### Cited Findings
- Goal states and guards are declared in `services/AppraisalService/Domain/GoalStateMachine.cs:5-18`. Employee edit and submit allowed only from Draft or ChangesRequested. Manager review only from Submitted. Lock only from Approved. Unlock from Approved or Locked.
- Goal submit checks status (`GoalAppService.cs:203`) and runs `ValidateForSubmit` (`:209`), which enforces the KRA count from the cycle, title, weight 0 < w <= 100, at least one KPI, and total = 100.00 after AwayFromZero rounding (`GoalStateMachine.cs:20-59`).
- Goal save blocks edits when status is not editable (`GoalAppService.cs:106`) and deletes and re-inserts all KRAs (`:113-119`). No weight total check on save (only count, `:20`), by design since submit checks it.
- Goal review: only Submitted can be reviewed (`GoalAppService.cs:299`), self-review blocked (`:278`), approve sets ApprovedBy and timestamp (`:308-310`). Non-approve sets ChangesRequested.
- Goal lock and unlock: `GoalAppService.cs:389` (Lock requires Approved), `:439` (Unlock requires Approved or Locked, sets ChangesRequested at `:446`). Unlock writes a KraReview row with Decision "Unlocked" (`:452-460`).
- Self-appraisal start: requires Approved or Locked goals (`AppraisalReviewService.cs:167`) and locks Approved goals (`:193-196`). Submit requires SelfDraft (`:281`) and every KRA has a summary (`:284-289`).
- Manager review states: L1 requires SelfSubmitted (`:387-391`), L2 requires L1Submitted. An employee with no L2 manager goes straight to L2Submitted (`:472`), so L2 is skipped correctly.
- Calibrate requires L2Submitted (`:575`) and is Admin-only (`:564`).
- Compensation states: recommend requires Calibrated (`Phase3Service.cs:442-447`). Manager stage requires PendingManager (`:529`) and yields PendingAdmin or Rejected (`:535`). Admin stage requires PendingAdmin (`:544`) and yields Approved or Rejected (`:550`). Rejected and Approved have no outgoing transitions (covered by test `AppraisalServiceBranchCoverageTests.cs:434-436`).
- PIP states: create gives PendingApprovals. Employee ack and HR co-sign both call `ActivateIfReady` (`PipService.cs:165`, `:193`). Milestones update only while Active (`:231` region). Complete needs all three milestones Completed (`:332`). Cancel allowed from any non-closed state (`:350-373`).
- 360 nominations: nominate requires employee self (`Phase3Service.cs:28`), L1 decides (`:151`), feedback only for Approved (`:187-190`), one response per nomination (`:192`, plus unique index on PeerNominationId at `AppraisalDbContext.cs:198`).
- Concurrency tokens exist on PeerNomination (`AppraisalDbContext.cs:187`), CompensationRecommendation (`:234`), PipPlan (`:246`), PipMilestone (`:261`). Missing on GoalPlan, Kra, AppraisalReview (`Domain/Entities.cs:12-27`, `:100`).

### Inferences
- The state graph itself has no skipped states and no reachable-twice states, with one exception: the goal edit race (below).
- Recommendation: add `Version` (int, concurrency token) to `GoalPlan` and `AppraisalReview`, and bump it on every status change. Catch `DbUpdateConcurrencyException` in `GoalAppService` and `AppraisalReviewService` and return 409 as the other services already do.
- Recommendation: in `SaveDraftAsync`, re-check status inside the same transaction as the KRA replacement, or use the version token above.
- Double submit is idempotent for status (second submit gets 409), but the notification still fires twice when two submits race. The version token fixes this too.

### Gaps
- Whether the race in `SaveDraftAsync` vs `SubmitAsync` can actually occur depends on the Npgsql isolation level and the default EF behaviour, which I did not verify. The missing token is a fact; the exploit timing is an inference.
- No check that the L1 and L2 reviewers differ (see section 2).

## 2. Authorisation and separation of duties

### Takeaway
Role checks are in place and org hierarchy checks fail closed (`OrgClient.cs:90-101` returns None on any non-success). Separation of duties is inconsistent: compensation and PIP let one Admin do every step, and the appraisal L1/L2/calibrate chain has no check that the reviewers differ.

### Cited Findings
- Goal review (`GoalAppService.cs:269-278`): non-manager and non-admin are rejected (`:13-17`), self-approval is blocked (`:278`), Admin bypasses the CanManage hierarchy check (`:284`, `CanManageDto(true,"Admin")`). Admin can approve any employee's goals.
- Goal lock and unlock: Admin-only (`:375-378`, `:426`). No self check (see state machine section).
- Calibration adjust (`Phase3Service.cs:310-318`): Admin skips CheckManager. Managers go through CheckManager (`:675-694`), which blocks self and requires CanManage.
- CheckL1 (`Phase3Service.cs:696-711`): Admin may approve any nomination except their own. Manager must be L1. Correct.
- Manager review (`AppraisalReviewService.cs:331-364`): Admin bypasses the relation check. Manager relation must match the requested level (`:364-371`). Self-review blocked (`:341`).
- Compensation recommend (`Phase3Service.cs:418-440`): Admin may recommend for anyone, otherwise relation must be L1 (`:435-440`). No self check on recommend.
- Compensation manager stage (`Phase3Service.cs:504-527`): `!adminActor && actorId == RecommendedById` blocks only non-admin self-approval. Admin skips this. Non-admin must be L2.
- Compensation admin stage (`Phase3Service.cs:539-550`): only checks HasRole(Admin). No check against RecommendedById or ManagerApproverId.
- PIP create (`PipService.cs:473-497`, `CheckManagerOrAdmin`): Admin or L1/L2 manager, not self. PIP co-sign (`:178`): HR/Admin, not the employee and not the creator.
- PIP access (`PipService.cs:473-497`, `CheckAccess`): employee, L1/L2 manager, or HR/Admin. Correct.
- Org admin writes are all guarded by Admin role (`services/OrgService/Program.cs:285`, `:330`, `:380`, `:397`, `:502`, `:719`, `:735`).
- OrgService can-manage (`Program.cs:910-939`): employees (role Employee) return None. Hierarchy walk has a visited set (`:166-200`), so manager cycles cannot loop. Self-report blocked (`:511`). Cycles in the L1 chain are caught in the update path (`:561-570`).
- Gateway forwards identity only from the validated principal and strips inbound identity headers (`gateway/ApiGateway/Program.cs:326-349`). Services check the gateway secret (`services/AppraisalService/Program.cs:22-27`).
- Actor header parsing: `GetActorRoles` splits `X-User-Roles` (`services/AppraisalService/Program.cs:128-139`). Safe only because the gateway overwrites the header.

### Inferences
- The stated rule "Admin may act on any employee except themselves" is applied consistently in goals and nominations. It is not applied in compensation, where Admin can perform every stage for the same employee.
- Recommendation: in `DecideCompensationAsync`, for the admin stage add `if (actorId == item.RecommendedById || actorId == item.ManagerApproverId) return Forbidden(...)`. Add the same check in the manager stage for Admin (`actorId != RecommendedById` already applies only to non-admin).
- Recommendation: in `SubmitManagerReviewAsync`, when level is L2, reject if the actor already has ManagerKraRatings with Level L1 for this review (`ReviewerId == actorId`). Consider rejecting L1 by an Admin when the L2 manager already exists, or adding a separate Admin-override flag that is audited.
- Recommendation: in `CreateAsync` (PIP), if the creator is HR/Admin, do not auto-cosign. Leave CosignedById null and require a second HR user, or make the self-cosign an explicit documented exception.
- Recommendation: remove the literal `"HR"` in `PipService.cs:529` or add it to `AppRoles` with a test.
- Recommendation: decide whether an employee with no L2 manager can still get compensation approved. Today a recommendation with no L2 stalls at PendingManager unless an Admin acts (`Phase3Service.cs:523-527`).

### Gaps
- Whether the Admin role in the org seed is also used as a line manager (which would widen Admin reach beyond the intended HR rule) was not checked.
- The analytics route is gated `ManagerOrAdmin` at the gateway (`gateway/ApiGateway/appsettings.json`). I did not check whether analytics scopes results to the caller's reporting tree; this is outside the .NET review scope.

## 3. Money and scoring

### Takeaway
The 100% KRA weight rule is enforced on the server at submit (not only in the client), with consistent AwayFromZero rounding. The 1-5 scale is validated for every manager and self rating. The increment cap is config-driven (default 11%) with two-decimal enforcement, and KRA plus competency weights must sum to 100 at startup. The rounding of composites differs from the rest of the system.

### Cited Findings
- Weight rule: `Domain/GoalStateMachine.cs:44-59` (each KRA > 0 and <= 100; total must equal 100.00 after AwayFromZero rounding). Save-time validators cap each weight at 100 and the total at 100 (`services/AppraisalService/Validators/GoalValidators.cs:24`, `:48-49`). Save-time weights are rounded to 2 dp AwayFromZero (`GoalAppService.cs:131`).
- Rating scale: `ValidScore` is `1..5` (`AppraisalReviewService.cs:690`). Used for self ratings (`SaveSelfDraftAsync`, `AppraisalReviewService.cs:~185` region), manager KRA ratings (`:398`), and competency ratings (`:403`). Peer feedback is 1..5 (`Phase3Service.cs:198`). Calibration performance and potential are 1..3 (`Phase3Service.cs:309`), which is a 9-box scale, not 1-5. That is consistent with its own use but worth stating in the UI.
- Composite: KRA composite is a weight-weighted average (`AppraisalReviewService.cs:636-637`). Competency composite is a plain average (`:639-640`). Overall composite is `KRA * kraWeight/100 + Comp * compWeight/100` (`:643-645`), with weights read from `AppraisalScoring:KraWeightPercent` and `CompetencyWeightPercent` (`appsettings.json:19-20`, default 70/30). `ReadWeights` throws at startup if the weights are negative or do not sum to 100 (`AppraisalReviewService.cs:691-698`). Good.
- Rounding: composites use default `Math.Round` (ToEven). Goals use AwayFromZero. Peer average uses default `Math.Round` (`Phase3Service.cs:254`).
- Increment: cap from `Compensation:MaxIncrementPercent`, default 11 (`Phase3Service.cs:22`, `appsettings.json:22-23`). Check is `0 <= x <= cap` and `Round(x,2) == x` (`Phase3Service.cs:428-432`). Reason required, max 1000 chars. DB precision `(5,2)` (`AppraisalDbContext.cs:228` region). Test covers over-cap at 20.01 (`Phase3ServiceTests.cs:175-176`).
- Money: there is no currency amount, only a percentage increment. No rounding of money values exists to check.

### Inferences
- Recommendation: use one rounding mode everywhere (AwayFromZero is the business-friendly choice) and add a unit test with 3.125 to pin it.
- Recommendation: when the competency framework is absent, either fail the composite or show the KRA-only value with an explicit flag, instead of silently dropping the 70/30 split (`AppraisalReviewService.cs:643-646`).
- Recommendation: the client and server both enforce 1-5 and the 100% weight rule. Keep the server as the authority and make sure the client validators read the same limits (`Validators/GoalValidators.cs`).

### Gaps
- Client-side validators in `frontend/` were not compared with the server rules in this pass; the task was backend-focused.
- No test covers the ToEven rounding path or the KRA-only composite path.

## 4. Concurrency, idempotency and outbox

### Takeaway
Compensation, PIP, peer nomination and PIP milestone writes use concurrency tokens and catch `DbUpdateConcurrencyException`. Goals and appraisal reviews do not. Outbox is configured with a duplicate window, but consumers are not idempotent.

### Cited Findings
- Concurrency catches: `Phase3Service.cs:161` (nomination decide), `:182` (compensation decide), `:599` (compensation recommend), `PipService.cs:258`, `:306`, `:414`. Nomination create catches `DbUpdateException` (`Phase3Service.cs:57-58`). Feedback create catches `DbUpdateException` (`:204-205`), which the unique index on PeerNominationId backs.
- Compensation recommend: `DbUpdateException` mapped to 409 (`Phase3Service.cs:65-66`), backed by unique index (`AppraisalDbContext.cs:235`).
- Goals and appraisal reviews: no catch and no token (see section 1).
- Outbox: `AddEntityFrameworkOutbox<AppraisalDbContext>` with `UseBusOutbox` and a 30-minute duplicate window (`services/AppraisalService/Program.cs:62-67`). Comments say events are published before SaveChanges so they commit atomically (for example `GoalAppService.cs:57`, `Phase3Service.cs:45`). This is correct only when the outbox is actually in use; the comment is a design assumption.
- Consumers: `GoalSubmittedConsumer` (`services/NotificationService/Consumers/GoalEventConsumers.cs:11-34`) and the other consumers send email and push an in-app row on every delivery. No inbox or message-id dedupe was found in NotificationService (grep for Inbox, Idempotent, MessageId returned nothing).
- Duplicate triggers in practice: self-review submit and L1 submit both notify on each call; there is no `IsNewerThan` guard.
- `OrgClient.CanManageAsync` returns None on any non-2xx (`services/AppraisalService/Services/OrgClient.cs:90-101`), so a downstream outage fails closed.

### Inferences
- Recommendation: add `Version` to GoalPlan and AppraisalReview; catch `DbUpdateConcurrencyException` in goal and review services.
- Recommendation: add an inbox table or `MessageId` dedupe in NotificationService consumers, or accept at-least-once and make the email subject include a stable event id.
- Recommendation: add a filtered unique index on PipPlan for open states and catch the violation in `CreateAsync`.

### Gaps
- Outbox table and `EnsureOutboxAsync` schema were not read in full; the duplicate window behaviour depends on the transport.

## 5. Data exposure (360 anonymity and other endpoints)

### Takeaway
The 360 aggregate is withheld below three responses and is only readable by the reviewee. Quotes are stored but never returned by any endpoint. The only leak found is the response count below the threshold.

### Cited Findings
- Threshold constant: `MinimumAnonymousResponses = 3` (`Phase3Service.cs:21`). Enforced in `GetPeerAggregateAsync` (`:249-252`).
- Aggregate reader is the reviewee only (`Phase3Service.cs:212-215`); other employees and managers are refused (test `Phase3ServiceTests`/`AppraisalServiceBranchCoverageTests` covers this).
- Withheld response still returns `ResponseCount` (`Phase3Service.cs:251`). Test asserts `ResponseCount == 2` (`Phase3ServiceTests.cs:62`).
- Quotes: `PeerFeedbackResponse.Quote` is stored (`Phase3Service.cs:225`) but no service method or DTO returns it. grep for `Quote` in Services and Program.cs finds only the write path.
- L1 manager sees `PeerNominationDto` with `ReviewerId` for nominations (`Phase3Service.cs:63-75`). This is intended (the L1 approves the nominee list), but it means the L1 knows who was nominated. Not an anonymity break for the feedback itself, since the employee sees only `Id` and `Status` (`:77-88`).
- Reviewer identity is recoverable from the DB by joining `PeerNomination.ReviewerId` to `PeerFeedbackResponse.PeerNominationId`. Accepted for a v1 HR-visible design, but it is not anonymous to HR/DB admins. The UI copy says "anonymous" (`Phase3Service.cs:155`, notification text).
- Goal and review reads: GET endpoints for employee plans and reviews accept manager relation or Admin (`AppraisalReviewService.cs:604-619`). Employee-only view for compensation hides non-approved rows (`Phase3Service.cs:655-660`). Correct.

### Inferences
- Recommendation: either return `null` count when withheld, or document that the count is shown. Pick one and test it.
- Recommendation: correct the "anonymous" wording or add an explicit HR-side restriction note, since HR can join the tables.
- Recommendation: if quotes are meant for later display, add a rule that quotes are returned only in aggregate with the same threshold.

### Gaps
- Analytics endpoints (Python service) were not reviewed for leakage of aggregate or per-employee peer data.

## 6. Audit trail

### Takeaway
Goal, review, compensation and PIP actions write an AuditLog or PipAuditEntry row with actor, role, time, before and after. The 360 flow and calibration session creation do not.

### Cited Findings
- Goal submit, save, review, lock, unlock: `GoalAppService.cs:42-55`, `:71-85`, `:167`, `:402-417`, `:452-460`.
- Self-appraisal submit and start: `AppraisalReviewService.cs:267-330` (submit, audit at `:45-46` of that slice), `SaveSelfDraftAsync` at `:141-266` (audit on draft create and goal lock). Manager review: `:163-164`. Calibrate: `:23-24`.
- Compensation decision: `Phase3Service.cs:137-150` (note BeforeJson hard-coded, see section 1).
- Calibration adjust: `Phase3Service.cs:347` (CalibrationAuditEntry) and `:359` (AuditLog).
- PIP: `PipService.cs:56-59` (create, co-sign), `:30`, `:59`, `:198-200`, and check-ins append PipAuditEntry.
- Missing: nominate (`Phase3Service.cs:24-61`), decide nomination (`:141-164`), submit feedback (`:189-207`), create calibration session (`:258-282`).
- `AuditLog` columns include ActorId, ActorRole, Action, EntityType, EntityId, CycleId, EmployeeId, Before, After, Reason, CorrelationId (`Domain/Entities.cs:66-80`). Good coverage when written.
- Timeline endpoint for goals (`GoalAppService.cs:548-578`) reads AuditLogs for the plan.

### Inferences
- Recommendation: add AuditLog rows for the four missing 360 and calibration actions, with the same field set.
- Recommendation: record the real previous status in the compensation audit (`Phase3Service.cs:565`).

### Gaps
- Retention, immutability (append-only enforcement) and whether AuditLog can be edited by the app user were not checked (schema in `Data/AppraisalSchemaInitializer.cs`).

## 7. Tests

### Takeaway
The suite has 11 test files under `tests/AppraisalService.Tests` and covers the main guards well: goal IDOR and self-approval, compensation cap and 409s, 360 threshold at 3, PIP acknowledgement and HR co-sign, review lifecycle. Coverage is thin on concurrency, on Admin-as-every-stage, and on the 360 cap.

### Cited Findings
- Goal guards: `AppraisalServiceBranchCoverageTests.cs:73-97` (409, 403 for non-manager, self and IDOR, 404, state move to ChangesRequested and Approved).
- Goal integration: `AppraisalApiIntegrationTests.cs:187-241` (weightage guard, IDOR, audit, events).
- Review lifecycle and redaction: `AppraisalReviewServiceLifecycleTests.cs:24-97` (self and L1 and L2 redacted until calibration; events in order).
- Review L1/L2 guards: `AppraisalServiceBranchCoverageTests.cs:203-229`.
- Compensation: over-cap `Phase3ServiceTests.cs:175-176`; calibrated-required and duplicate; decision guards `AppraisalServiceBranchCoverageTests.cs:270-289`, reject terminal `:420-436`.
- 360: withheld under 3 and attribution never serialized `Phase3ServiceTests.cs:36-75`; cannot be read by others `:80-83`.
- PIP: cosign and activation `Phase3AndPipLifecycleTests.cs`, `PipServiceTests.cs`; admin-created auto-cosign asserted at `PipServiceTests.cs:73`.
- Scoring: `GoalStateMachineTests.cs` (weight and KPI rules).
- Input validation: `AppraisalInputValidationTests.cs:35` (oversized comments).
- Notifications: `NotificationHelperTests.cs`; `tests/NotificationService.Tests/NotificationServiceIntegrationTests.cs`.
- Gateway/org fallback: `OrgClientFallbackTests.cs`.

### Inferences
- No test exercises the same actor performing recommend, manager approve and admin approve on one compensation row. Add one.
- No test exercises L1 and L2 by the same Admin on one employee. Add one.
- No test covers repeated nomination calls exceeding 10 total. Add one.
- No test checks that peer nomination decisions, feedback submits or calibration session creation write an audit row. Add one.
- No test covers `DbUpdateConcurrencyException` in goals or reviews (there is no token to trigger it). Add after the token is added.
- No test covers the ToEven composite rounding or the KRA-only composite path.
- No test covers two concurrent PIP creates for the same employee.

### Gaps
- Test pass or fail status was not checked (tests not run, per constraints). Coverage claims are from reading test source and the coverage report only.
- `tests/AppraisalService.Tests/coverage.json` exists; I did not parse it for line coverage.

## Notes on method and limits

- Read only the relevant line ranges of AppraisalService (`Services/*.cs`, `Domain/*.cs`, `Program.cs` route map, `Data/AppraisalDbContext.cs` indexes), OrgService (`Program.cs` can-manage, hierarchy and admin routes), the gateway (`appsettings.json`, `Program.cs` header forwarding), and NotificationService consumers.
- `docs/` business rules were not read in this pass. The rules used here are those implied by code comments and the memory note on manager review rules. Compare against `docs/` before treating any "intended" behaviour above as the spec.
- No file was changed. This file is the only output.
