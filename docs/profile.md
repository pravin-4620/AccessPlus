# Private contributor profile

The [profile](http://localhost:5174/profile) is available after sign-in. Each member can edit their display name, review the current state of their reports and browse activity across revisions. Email and account role are read-only here.

## Counting contributions

- Reports filed counts original submissions once. Editing a report creates a history entry without increasing this total.
- Checks made includes confirmations, disputes and clearance observations. An archived check stays in the contributor's history even after an author edits the report. The activity list shows the feature and condition at that revision. Opening the link shows the report as it exists now.
- Issues resolved counts the member's barrier reports closed after two independent clearance observations. A visitor who helps clear someone else's report receives a clearance check in their own activity.
- Places covered counts distinct facility IDs across reports and checks.
- Reputation is a current measure of evidence support. Each open report with at least one current confirmation and no current disputes contributes one point, up to ten. A single pending clearance is distinct from a dispute. Changes to verification, expiry or resolution can reduce the score. The [intelligence engine](intelligence.md) divides the points by ten when recording the contributor's reputation on a new report or check. Past snapshots retain their original value.

The totals describe contributions recorded in AccessPlus. They do not measure people helped, prove a visit or establish the cause of a repair. Demo activity is labeled in development and excluded from production.

## API

All routes require a current account. The server derives the owner from the session.

| Method and path                    | Behavior                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| GET /api/v1/users/me               | Current account identity                                                                                          |
| PATCH /api/v1/users/me             | Accepts only a JSON name field, trimmed to a nonempty string of up to 80 characters. Returns the updated account. |
| GET /api/v1/users/me/reports       | Current reports with the existing feed filters                                                                    |
| GET /api/v1/users/me/contributions | Returns impact and activity, plus matching entry count and page metadata                                          |

Use `filter=all`, `filter=checks` or `filter=resolved` and a positive `page` number on the contributions endpoint. Activity is ordered newest first, ten items per page. Filtering changes the timeline and page count while the impact totals remain account-wide.

Activity comes from MongoDB report history, verifications and resolved reports. The API joins verifications to the matching revision and omits other contributors' identities and evidence files. The client uses per-account private queries and invalidates them on submission, verification and [live updates](live.md).
