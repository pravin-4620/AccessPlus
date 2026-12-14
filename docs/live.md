# Live updates and notifications

Signed-in visitors can follow a facility, report, map or feed without refreshing the page. The bell opens [Notifications](http://localhost:5174/notifications). Report authors receive an in-app notification for a confirmation, dispute, clearance observation or completed resolution. A single clearance observation keeps the issue open. Opening a notification links to the current report. Marking it read is explicit and synchronizes across tabs.

## HTTP contracts

- `GET /api/v1/notifications?page=1` returns the current user's newest 15 entries, plus page, totalPages and unread under meta. Each entry references the report revision that was checked.
- `PATCH /api/v1/notifications/:id/read` accepts an empty JSON object and returns the updated entry. Repeated reads are safe. A missing entry or a different recipient returns 404. Both endpoints require authentication. Mutations require the configured client origin.

## Delivery

The verification transaction also saves a notification with a unique verification reference. Each API instance observes committed MongoDB changes and sends Socket.IO hints to its local clients. The stream watches transition inserts, notification writes, and session or account revocations. Rollbacks produce no events. The public hints contain a transition ID and affected resource IDs. Private hints contain only the notification ID.

Clients connect at `/api/v1/socket.io` using the existing HTTP-only cookies. The server checks the client origin, access JWT, active account and MongoDB session. The established connection follows the server session. Logout and deactivation disconnect affected clients. A periodic session check provides a fallback. New connections need a valid access token and use the normal HTTP renewal flow.

Only the server assigns user and session rooms. Clients send `watch` with a validated scope and receive `watch:ready`. A new scope replaces the previous public subscription. Facility and report pages use individual rooms. Discovery and feed pages subscribe to all public transitions so newly matching filters can appear. Other pages receive personal updates only.

| Committed change                          | Event                                     |
| ----------------------------------------- | ----------------------------------------- |
| Report created or edited                  | `report:created` or `report:edited`       |
| Confirmation or dispute                   | `report:verified` or `report:disputed`    |
| Pending clearance or completed resolution | `report:clearance` or `report:resolved`   |
| Facility assessment, including time decay | `facility:status-updated`                 |
| Inbox entry created or marked read        | `notification:new` or `notification:read` |

Socket delivery is best effort. The client remembers up to 512 delivery keys and combines invalidations over 80 ms. Related report and facility events share a transition ID. Active views fetch their current state through REST on subscription and reconnection. Stream recovery requests a fresh sync. Guest views and interrupted connections retain periodic HTTP refreshes. Time-driven changes depend on the [assessment schedule](intelligence.md).

## Running and deploying

The existing development replica set supports database change streams. Use a MongoDB replica set or sharded cluster with permission to watch the application database. Forward polling requests and WebSocket upgrades under the socket path. With multiple API processes, route each polling session to the same instance. Every instance consumes its own change stream. No additional message broker is required.

Run `npm run check` to exercise authenticated room delivery, rollback isolation, logout, private notification ownership, interrupted connections, browser map updates and synchronized read state. The tests use a separate local database.
