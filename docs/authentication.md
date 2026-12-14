# Accounts and sessions

New accounts start as community members. The application never accepts a role from the registration form. The [administration area](administration.md) requires a current administrator session. The browser and API tests assign and remove a role on their own temporary MongoDB records. No default administrator account is created.

See [profile management](profile.md) for account editing and contribution activity.

## API

All paths below are relative to `/api/v1`. Submit JSON from the exact configured client origin with credentials enabled. The browser stores both cookies. Responses use the shared success or failure envelope.

| Route                          | Request               | Result                                                     |
| ------------------------------ | --------------------- | ---------------------------------------------------------- |
| POST /auth/register            | Name, email, password | 201 with the signed-in account, or 409 for duplicate email |
| POST /auth/login               | Email and password    | 200 with the account or 401                                |
| GET /auth/me and GET /users/me | Current session       | 200 with ID, name, email and role                          |
| POST /auth/refresh             | Empty object          | 200 with the current account and renewed cookies, or 401   |
| POST /auth/logout              | Empty object          | 200 with null data and expired cookies                     |
| GET /admin/users?page=1        | Admin session         | 20 users per page, ordered by newest ID first              |

Invalid input returns 400. A missing identity returns 401 and a missing role returns 403. An origin mismatch on writes returns 403. Registration and login share a limit of 20 requests per IP per 15 minutes. Renewal has a separate limit of 120. These limits use per-process memory. Review the proxy configuration and rate limit storage before running multiple API instances.

## Session lifecycle

Registration commits the account and its initial session together. Passwords use bcrypt with cost 12. The shared form contract requires at least 12 characters and rejects input beyond 72 UTF-8 bytes.

Access JWTs expire after 15 minutes. Tests use four seconds to exercise automatic renewal. Refresh JWTs expire 30 days after sign-in. Each successful rotation atomically replaces the MongoDB digest and keeps the original deadline. MongoDB expires session records through a TTL index. Protected requests explicitly check expiration, revocation, current role and account status. Logout revokes the current session. Other independently signed-in devices remain signed in.

TanStack Query caches the account. Web Locks serialize cookie updates across supported browser tabs. A single-tab promise queue is the fallback. BroadcastChannel tells other tabs to refetch after account changes. An expired access cookie triggers renewal when the client next checks the account or loads the directory. The client never persists raw credentials in web storage.

## Configuration

Use distinct random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, each at least 32 characters. Local development uses the ignored backend environment file. Use separate deployment secrets in production. Production requires an HTTPS client origin and sets Secure cookies. Both cookies use HttpOnly, SameSite Strict and the API path. Host the web client and API on the same site and serve both over HTTPS in production.
