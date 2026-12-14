# Release guide

The single-origin build serves the React application, REST API and Socket.IO through one Express process. Development still uses Vite and the separate API. No deployment service or cloud account is required to check a build.

## Check a candidate

Use the Node, npm, Chrome and MongoDB prerequisites in the [setup guide](../README.md). On a clean checkout run the following from the repository root.

```sh
npm ci
npm run db:start
npm run check:release
```

The command runs formatting, lint, TypeScript, unit and MongoDB integration tests, the regular build and browser suite, then the compiled release tests. The release browser suite starts the compiled server on localhost port 15180 with temporary signing keys and the test replica set. It uses HTTP and test cookies. A separate integration test checks production cookie attributes using an HTTPS client origin. These checks do not exercise your public TLS endpoint.

Run `npm run test:cloudinary` separately with a dedicated test environment to verify actual upload, replacement and removal. This writes temporary assets to Cloudinary. The regular suite needs no Cloudinary credentials.

## Build and run

Use `npm run build:release` to produce the three workspace builds without running tests. The frontend uses the relative API path `/api/v1`, so the same bundle can run at different origins. Serve at the domain root. Keep the workspace layout, production dependencies, shared build, backend build and `frontend/dist-release` together. The ordinary `frontend/dist` may target a development server and is never served by this mode.

Provide runtime configuration through the server environment. Use a separate production replica set with a database name and a dedicated database user. The application needs transactions, change streams and index creation. Use separate, independently generated JWT access and refresh secrets. Never include local environment files in a release artifact.

| Setting                                                             | Value                                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| CLIENT_URL                                                          | Exact public HTTPS origin without a trailing slash                                                                                   |
| PORT                                                                | Internal Node listener port                                                                                                          |
| MONGODB_URI                                                         | Production database connection URI                                                                                                   |
| JWT_ACCESS_SECRET and JWT_REFRESH_SECRET                            | Two distinct private values of at least 32 characters each                                                                           |
| CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET | All three for photos, or omit all three for text-only reports                                                                        |
| LOCAL_PROXY                                                         | Set to 1 for a reverse proxy on the same host. The app then listens on 127.0.0.1 and trusts only loopback proxies. The default is 0. |
| NOMINATIM_URL                                                       | Optional geocoding search endpoint                                                                                                   |

Run `npm run start:release` from the root on macOS or Linux. This sets production mode and enables web serving. With a local TLS proxy, forward the original host and origin, set the client address at the proxy and forward WebSocket upgrades on `/api/v1/socket.io/`. Only expose the HTTPS listener publicly. Without a trusted proxy the per-process rate limiter sees the direct peer address. This configuration targets one API instance. Revisit rate limiting before scaling horizontally.

Set the public `VITE_TILE_URL` at build time if using a separate HTTPS map tile provider. Verify attribution and usage limits for both tiles and geocoding before opening public traffic.

## Verify and recover

1. Check that `GET /api/v1/health` returns HTTP 200 and a current timestamp. HTTP 503 indicates the database primary is unavailable.
2. Open `/status` directly, then refresh `/explore`. Check that map tiles and the facility list load. Confirm the target database has real facilities. Demo records are filtered in production.
3. Sign in with a designated test account. Verify live connection, session renewal and sign-out over HTTPS. Check moderator access separately with an existing administrator.
4. Keep API responses out of shared caches. Revalidate HTML and unversioned images. Hashed assets can be cached for a year. Avoid removing assets still in use by open tabs.
5. For a server error, correlate the displayed reference with the request ID in the API logs. Record the time and operation without copying cookies, report contents or credentials.

Keep a previous build and a verified database backup before rollout. On failure, withdraw the new instance from traffic, stop it with SIGTERM and restart the previous compatible build with its matching frontend. Recheck readiness and sign-in. Avoid restoring an older database over newer community reports.

An offline banner warns that displayed conditions may have changed. Failed writes require a deliberate retry. Browser drafts are not durable offline storage. A failed route download offers a manual reload while keeping the main navigation available.
