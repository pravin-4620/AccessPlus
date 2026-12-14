# Community checks and accessibility evidence

This score measures support for a specific observation. A strong score on a blocked ramp is strong evidence of a barrier. It says nothing about the probability that a person can use the entire building.

## How the score works

Version 1 uses the exported policy in [intelligence.ts](../backend/src/services/intelligence.ts). The pure evaluator accepts a policy and an evaluation time so weights and cutoffs can be tested independently. Changes to production scoring should increment the audit version and recompute stored assessments.

- Weight at age h hours is `2^(-h/48)`. An observation starts at 32 points, with 10 more for a photo and up to 10 for author reputation. Multiply that total by the age weight using the observation time. Editing text or adding a photo does not reset the clock.
- Reputation is a snapshot of the contributor's other currently confirmed, undisputed, open reports, capped at ten and divided by ten. It is taken when a report or check is created. A check contributes its own age weight multiplied by `1 + 0.25 × reputation`.
- Sum check weights separately for confirmations and challenges. Challenges include disputes and pending clearance checks. For each sum S use `1 − exp(−S)` for diminishing returns. Add up to 50 points for confirmations and subtract up to 40 for challenges. Round and clamp to 0–100. A new observation with one new confirmation, no history and no photo scores 64.
- Only checks younger than 96 hours count. Once the observation is 96 hours old and no current checks remain, its score is zero and its status is stale. A new check can supply fresh evidence. Resolved reports are archived with zero current weight.
- Each visitor has one active check per revision. A visitor who returns and sees a fix can replace a confirmation or dispute with a clearance. A clearance can be renewed only after expiry or a newer barrier confirmation. The previous check stays in the activity history. Independence means separate authenticated accounts, excluding the author. It does not prove separate human identities or that a person visited the site.

## How a facility changes

An accessible observation needs an independent confirmation and a score of at least 45 to be verified. Before that it stays unverified. An unavailable feature immediately triggers a temporary barrier warning. Limited access produces a partial warning. Disputes and pending clearances take precedence. Two current reports disagreeing about the same feature also produce a dispute.

Across features the priority is disputed, blocked, partial, unverified, verified, then stale. Resolved observations are excluded. When none remain, the facility is unverified. Confidence is the lowest score among the reports determining the status, capped at 25 for disputes. A same-feature conflict uses all current reports for this conservative cap. Last verified reflects the latest active confirmation among the deciding reports.

Two independent visitors must report clearance within a rolling 24 hours, both after the most recent confirmation of the barrier. A subsequent confirmation invalidates earlier pending clearances. Accessible observations cannot be resolved. An author edit archives previous checks and starts another revision. Closed reports are read-only.

## API and storage

- Authenticated POST requests to `/api/v1/reports/:id/verify`, `/dispute` or `/resolve` under the same report accept only `{"revision":1}` with the current revision number. A successful check returns 201 and the first activity page. Self-checks return 403. Duplicate checks, obsolete revisions and closed reports return 409.
- Public GET `/api/v1/reports/:id/verifications?page=1` returns the current assessment and a ten-entry page across all revisions, newest first. Activity remains visible after expiry. The authenticated path `/api/v1/users/me/reports/:id/verifications` includes checked and canClear flags for the current viewer across all pages. Public activity omits contributor identifiers. Report reads include the assessment. Facility queries filter the persisted result before pagination.
- A partial unique MongoDB index enforces one current check per report and user. A transaction serializes writes on the facility, including checks, report assessments, facility status and the StatusTransition audit record. ReportHistory keeps the author's revision snapshots. The author and check records preserve the inputs needed to interpret changes.
- On startup the API evaluates pre-existing reports missing assessments. An indexed review queue schedules open evidence every minute. The server checks for due work every 15 seconds. Time-driven changes can lag by a review interval plus queue processing. Active browser queries refresh every minute (every 15 seconds in Explore) and mutations invalidate related data immediately. Signed-in visitors also get [live updates](live.md) after commit.
- Seeded fictional facilities keep illustrative conditions until a report is submitted. Use a real facility and independent accounts for production observations.

Run `npm run check` with the local replica set available. The tests cover scoring boundaries, conflicting conditions, concurrent duplicate requests, stale revisions, permission checks, expiry, discovery and browser workflows.
