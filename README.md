# AccessPlus

Phase 10 adds a [single-origin release build, browser recovery and deployment checks](docs/release.md). Phase 09 introduced [administration, moderation and reporting analytics](docs/administration.md). Phase 08 introduced [private profiles, contribution history and reputation](docs/profile.md). Earlier phases introduced [live map updates and notifications](docs/live.md). It builds on [community checks and evidence scoring](docs/intelligence.md), [community reports](http://localhost:5174/reports) and [photographic evidence](docs/reporting.md). See [geographic discovery](docs/discovery.md), [authentication](docs/authentication.md) and [the design system](docs/design-system.md).

## Local setup

Use Node.js 24.6 or newer, npm, MongoDB Community with `mongod` on PATH, and Google Chrome for browser tests. The database helper targets macOS and Linux. Run commands at the repository root.

On a fresh checkout, create the local files once. Keep existing configuration if already present.

```sh
npm ci
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
node scripts/auth-keys.mjs
npm run db:start
npm run seed # optional fictional Chennai facilities
npm run dev
```

Open [the homepage](http://localhost:5174). The [service status page](http://localhost:5174/status) uses Axios and TanStack Query to read [GET /api/v1/health](http://localhost:5100/api/v1/health) and display the server timestamp. The API checks MongoDB for a writable replica set primary on each request. A failed check returns HTTP 503. The browser retries every 30 seconds while active or immediately on request.

Use Ctrl+C to stop the development servers. Run `npm run db:stop` separately to stop the workspace database. Local data persists in the ignored `.local/mongo` directory. The loopback-only development service uses a single member and no credentials. Keep production data and secrets out of this instance.

For the first local administrator, follow the [administrator setup instructions](docs/administration.md#first-local-administrator).

## Configuration

- The API reads `PORT`, `CLIENT_URL`, `NODE_ENV` and `MONGODB_URI` from the backend environment. Use an exact browser origin without a trailing slash. The database URL must include the database name. Run `node scripts/auth-keys.mjs` once to populate blank JWT key fields in the local backend environment. Existing nonempty fields are preserved. Text reports work without Cloudinary. Photo uploads and the live `npm run test:cloudinary` suite require all three backend Cloudinary settings.
- Vite exposes `VITE_API_BASE_URL` to the browser. Keep all private settings in the backend. If changing the web port in `frontend/vite.config.ts`, update `CLIENT_URL` too. If changing the API port, update the frontend URL.
- The helper starts the `accessplus` replica set on 127.0.0.1 port 27018. The API defaults to `accessplus_dev`. Tests always use `accessplus_test` on that local replica set regardless of the development URI.

## Verification

Use `npm run check:release` to include the compiled single-origin browser suite.

Run `npm run check` with the local replica set running. This builds shared contracts, checks formatting, lint and TypeScript, runs Vitest unit and Supertest integration suites, builds all workspaces and runs Playwright. Browser tests build an isolated frontend in `frontend/dist-e2e` and start separate servers on ports 15100 and 15174. For Playwright Chromium instead of Chrome, install it with `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

Use `npm run format` to format sources. After `npm run build`, run the compiled API with `npm start -w backend`. The static frontend bundle is in `frontend/dist`.

## Workspace boundaries

- `shared` exports Zod response contracts. npm builds it during installation and watches it during development.
- `backend` separates configuration, routing, controllers, readiness checks and error handling. Node strips TypeScript in development. TypeScript emits JavaScript with rewritten import extensions for compiled execution.
- `frontend` owns Vite, React, Tailwind, the query client, the HTTP client and the readiness view.
- `e2e` checks live browser communication, failure while offline and recovery with a new response timestamp.
