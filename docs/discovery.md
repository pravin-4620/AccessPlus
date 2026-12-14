# Facility discovery

Run `npm run db:start`, `npm run seed` and `npm run dev`. Open [Explore](http://localhost:5174/explore). The seed inserts 15 fictional Chennai facilities into the local development database. Repeating the command preserves existing records. Production queries exclude demo records.

**The map geography is real. Demo names, accessibility observations, timestamps and scores are fictional. Do not use them for travel decisions.** New facilities start unverified with no score or verification date. Administrators can add and edit directory information but cannot assign verification results. [Community evidence](intelligence.md) drives the status filters.

## Using Explore

- Submit a facility name or street to search the current area. Combine any category, listed feature and status. A listed elevator does not establish that it works.
- Select a map pin or list row to highlight the same place in both views. The arrow beside a row opens its profile without requiring map interaction. Numbered markers expand grouped locations.
- Pan or zoom and select **Search this area** to apply the visible bounds. The map shows the current page of results. Public area and filter choices can be shared through the URL.
- Open the area selector to look up a city or neighbourhood, or choose **Use my location**. Location permission is requested only on that action. The browser passes coordinates to the API for nearby queries. They are kept out of the shared URL in radius mode. Map providers receive requests for the viewed geography.
- Site administrators see **Add place** in Explore and **Edit place** on facility profiles.

## API

Paths below use the `/api/v1` prefix. GeoJSON coordinates are ordered longitude, latitude.

| Endpoint               | Contract                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GET /facilities        | Optional `bbox=west,south,east,north` and `sort=name` or `newest`                                                |
| GET /facilities/nearby | Required `lat` and `lng`, optional `radius` in metres up to 50,000, default 3,000. Sorted by spherical distance. |
| GET /facilities/:id    | A single facility with features, status and available evidence metadata                                          |
| POST /facilities       | Admin only. Name, category, address, GeoJSON Point location and feature array                                    |
| PATCH /facilities/:id  | Admin only. One or more directory fields                                                                         |
| GET /geocoding/search  | Explicit area query `q` of 3 to 100 characters                                                                   |

Both list endpoints support literal case-insensitive `q`, `category`, `feature`, `status`, `page` and `limit` (default 30, maximum 100). The envelope includes total count and pages. MongoDB runs a geographic containment query for bounds and an indexed 2dsphere proximity query for distance. Bounds use one rectangle without crossing the antimeridian.

## Providers and checks

`VITE_TILE_URL` sets the Leaflet tile template at build time. `NOMINATIM_URL` selects the server-side search provider. The defaults use [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) and [Nominatim](https://operations.osmfoundation.org/policies/nominatim/). Area lookup is submit-only, with a bounded 24-hour cache and one upstream request at a time, spaced by at least 1.1 seconds. Throttling and caching are per API process. Choose appropriate providers and coordinate limits before scaling beyond one process.

The repeatable Playwright suite deliberately blocks public tile requests to check the fallback and keep external services out of automated runs. It uses real Leaflet interactions, the local test API and MongoDB. To check providers separately, load Explore, confirm street tiles are visible, then submit an area such as Egmore, Chennai and select a result.
