# Administration and moderation

Sign in with an existing administrator account and open Administration from the profile. Both the page and API enforce the account role. No default administrator is provisioned. Test fixtures grant privileges only to temporary accounts in the test database.

## First local administrator

Register a local member account you control. From the repository root run `npm run admin:setup`, enter the exact account email when prompted and confirm with `yes`. This command works only in development against the workspace replica set and can initialize only the first administrator. It closes that account’s sessions and records the change in the audit log. Sign in again, then choose **My profile → Administration** or open [the dashboard](http://localhost:5174/admin). Use the existing AccessPlus password. Cloudinary permissions are unrelated.

| Page                                                 | Main tasks                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [Overview](http://localhost:5174/admin)              | Filter reports by period, check resolution rates and find active barriers on the map |
| [Moderation](http://localhost:5174/admin/reports)    | Review pending and disputed reports, approve, hide or restore                        |
| [User directory](http://localhost:5174/admin/users)  | Find a member, suspend access or reinstate an account                                |
| [Facilities](http://localhost:5174/admin/facilities) | Add places and edit coordinates or accessibility features                            |
| [Audit log](http://localhost:5174/admin/audit)       | Search recorded decisions and compare before and after values                        |

## Reviewing reports

New and edited reports appear immediately in public results and enter the pending queue. Older reports without a review state are pending. Approval records an editorial review and contributes no community verification. Disputed reports can overlap with pending or approved reports.

Hiding a report excludes it from discovery, direct public reads, edits, verification, facility assessment, contribution activity, reputation and inbox results. The underlying evidence, votes and history remain available for restoration. A previously shared public Cloudinary URL can still serve the image. Hiding is unsuitable for revoking access to sensitive media.

Restoration returns the report to approved status and recalculates the facility using current evidence. A MongoDB transaction commits the review, visibility changes, facility assessment and audit entry together. The submitted report revision and review version must both match. A conflict returns HTTP 409 and requires a fresh review. Change streams deliver refresh hints after commit.

## Reading the overview

The time filter applies to report creation dates over rolling seven-day or thirty-day windows, or all time. Figures reflect current assessments for those reports. The headline total includes hidden records. Resolution divides resolved visible barrier reports by all visible barrier reports, including stale ones. Accessible observations are excluded from that fraction. Open counts omit stale and resolved barriers and count reports, so multiple observations can describe the same issue.

The map and equivalent list show up to 50 facilities ranked by open report count. Feature and facility totals cover all matching records. Active account and directory counts are independent of the period. Development demo observations are labelled and production excludes demo reports and places.

## Managing access

Suspension revokes sessions and prevents login. Contributions remain visible unless separately moderated. Reinstatement requires a fresh login. Administrators cannot suspend themselves or another administrator. The interface does not grant roles or delete accounts.

Reasons are visible to administrators in the audit log. Keep them short and avoid sensitive personal information. Facility creation and edits also record the actor, target, time and change in the same transaction. Audit history is read-only through the API.

## API

All paths below use the /api/v1/admin prefix. List endpoints support page and literal search via q.

- GET /analytics accepts period of 7, 30 or all.
- GET /reports accepts state of pending, approved, hidden, disputed or all.
- PATCH /reports/:id/moderate accepts state of approved or hidden, revision, version and reason.
- GET /users searches display names and email addresses.
- PATCH /users/:id/access accepts active and reason.
- GET /logs returns recent decisions first.

Reasons require 5 to 400 characters. Facility operations reuse the [facility endpoints](discovery.md).
