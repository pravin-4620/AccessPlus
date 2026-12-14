# AccessPlus

A building can have a wheelchair ramp and still be inaccessible when a delivery van blocks it. AccessPlus lets visitors check recent conditions before travelling, report barriers and confirm when access returns.

[Open the temporary live demo](https://osculant-joanne-nonpolemically.ngrok-free.dev/) · [See screenshots and walkthrough](#demo) · [Run locally](#local-setup)

On the first visit, ngrok may show a **Visit Site** button. The demo runs while the host computer and tunnel are online. Explore works without an account. Use a fictional name and a unique test password to try reporting. This public sandbox has its own database, 15 fictional places and text-only reporting. Please leave personal information out of public reports.

![AccessPlus home page with Explore map and Status guide actions](docs/screenshots/home.png)

## What visitors can do

- Search for nearby facilities, filter by feature or condition and switch between map markers and a keyboard-accessible list.
- Check when a feature was observed, who reported it and how strong the evidence is. Submit a dated observation with optional photographic evidence.
- Confirm or dispute another visitor’s report, report a fix and receive updates about contributions. A new or edited report displays the poster’s profile name publicly.
- Review contribution history, adjust motion and contrast preferences, or sign in as an administrator to moderate reports, manage facilities and accounts, and inspect the audit log.

## Demo

The screenshots show fictional Chennai facilities on a real map. The elevator observation is an example added after seeding. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

![Explore shows the map, filters and an unavailable elevator reported at Botanical Walk](docs/screenshots/explore.png)

![Facility detail shows the barrier, verification date, evidence score and listed features](docs/screenshots/facility.png)

### Try a resolution in three browser profiles

1. Start the app with the seed step below. Register three different accounts in isolated browser profiles. Use fictional display names.
2. In Explore, open Egmore Reading Room and add a report for an unavailable ramp. Describe the obstruction and confirm the location. Keep Explore open in another signed-in profile to see the update.
3. As the second member, open **Check report** and choose **Barrier cleared**. Explore shows one pending clearance.
4. As the third member, confirm clearance within 24 hours. Both checks must follow the last confirmation of the barrier. The issue closes and remains in history. With no other evidence the place becomes unverified. Other open barriers still count.

## MERN architecture

| Layer        | Implementation                                                                                                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser      | React, Vite, TypeScript and React Router. Tailwind CSS, Framer Motion and Lucide provide styling, motion and icons. Leaflet renders map tiles and clusters markers.                                |
| API          | Express on Node.js. Middleware checks input, sessions and roles. Controllers delegate to services for reporting, scoring and moderation. Axios sends requests and TanStack Query caches responses. |
| Storage      | MongoDB and Mongoose. GeoJSON points and 2dsphere indexes support nearby queries. Transactions keep reports, checks, status transitions and notifications consistent.                              |
| Contracts    | Shared Zod schemas validate data at runtime and supply TypeScript types to both workspaces.                                                                                                        |
| Updates      | MongoDB change streams deliver committed changes to the Socket.IO service. Signed-in browsers refresh affected REST queries. Active Explore views also poll every 15 seconds.                      |
| Integrations | OpenStreetMap tiles, Nominatim place search and optional Cloudinary image storage. Sharp checks and processes images before upload.                                                                |

The [scoring service](backend/src/services/intelligence.ts) weighs age, photos, contributor history and independent checks. Its score describes evidence strength. A 32/100 score does **not** mean a visitor has a 32% chance of entering.

## Local setup

Use Node.js 24.6 or newer, npm, MongoDB Community with `mongod` on PATH, and Google Chrome for browser tests. The database helper targets macOS and Linux. Run commands at the repository root.

On a fresh checkout, create the local files once. Keep existing configuration if already present.

```sh
git clone https://github.com/pravin-4620/AccessPlus.git
cd AccessPlus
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

## Validation and error handling

A report passes through the React form, Axios, Express middleware and a service before MongoDB stores it. Shared Zod schemas validate the request and response. The API derives the reporter name from the signed-in account. A successful submission returns HTTP 201. A committed transition then prompts subscribed browsers to refresh their view.

| Case                                    | API response | Recovery                                                 |
| --------------------------------------- | ------------ | -------------------------------------------------------- |
| Invalid observation or coordinates      | 400          | Correct the form and resubmit.                           |
| Missing session                         | 401          | Sign in to submit or check a report.                     |
| Author tries to verify their own report | 403          | Ask a different visitor to check it.                     |
| Outdated revision or repeated check     | 409          | Reload the latest observation and review its activity.   |
| Photo service unavailable               | 503          | Remove the photo to submit a text report or retry later. |

## Verification

Use `npm run check:release` to include the compiled single-origin browser suite.

Run `npm run check` with the local replica set running. This builds shared contracts, checks formatting, lint and TypeScript, runs Vitest unit and Supertest integration suites, builds all workspaces and runs Playwright. Browser tests build an isolated frontend in `frontend/dist-e2e` and start separate servers on ports 15100 and 15174. For Playwright Chromium instead of Chrome, install it with `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

Use `npm run format` to format sources. After `npm run build`, run the compiled API with `npm start -w backend`. The static frontend bundle is in `frontend/dist`.

## Testing and limitations

The clean-install release check passed 25 unit tests, 35 integration tests against MongoDB, 21 browser tests and 3 compiled-release tests. The suites use Vitest, Supertest, Playwright and axe. The separate live Cloudinary suite requires credentials and was excluded from this run.

- Seed records are fictional and excluded from production. No citywide live outage feed is connected. A separate account cannot prove a separate person or a physical visit.
- Observations lose half their weight every 48 hours and can become stale after 96 hours without fresh checks. Scheduled recalculation can lag by a review interval.
- Map tiles and geocoding depend on external providers. The facility list remains available when tiles fail. Local MongoDB needs replica-set support for transactions and change streams.
- Automated accessibility checks cover specific flows. Further testing with assistive technology users would improve confidence.

## AI-assisted development

OpenAI Codex assisted with implementation and testing. The checks below describe automated verification. Code0 was unavailable during development, so these activities used Codex.

| Activity               | Assistance                                                                                        | Verification and outcome                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Geographic discovery   | Implemented the facility preview query and map/list links.                                        | [API tests](backend/tests/integration/reports.test.ts) check that nearby results and details contain the saved report and reject a forged reporter name.                       |
| Community verification | Updated the voting service to let a returning visitor report a fix.                               | [Integration tests](backend/tests/integration/reports.test.ts) verify that a replacement archives the old check, a duplicate returns 409 and two visitors can close a barrier. |
| Live updates           | Connected Explore previews to query refreshes and added a multi-session scenario.                 | [Browser tests](e2e/reports.spec.ts) observe the new complaint, pending clearance and resolution across signed-in sessions.                                                    |
| Debugging              | Traced an ambiguous browser assertion during navigation to duplicate bylines in the map and list. | Scoped the assertion to the report detail page and reran the full suite. Both Explore links remain available.                                                                  |

## Technical guides

[Discovery](docs/discovery.md) · [Reporting](docs/reporting.md) · [Scoring](docs/intelligence.md) · [Live delivery](docs/live.md) · [Authentication](docs/authentication.md) · [Profiles](docs/profile.md) · [Administration](docs/administration.md) · [Design](docs/design-system.md) · [Release](docs/release.md)
