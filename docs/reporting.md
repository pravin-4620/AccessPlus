# Reporting and photographic evidence

Use [Reports](http://localhost:5174/reports) for recent and nearby observations. Start a [new report](http://localhost:5174/report) from the feed, a facility page or your profile. Sign-in returns you to the selected facility. Reports on fictional facilities carry a demo label and are excluded in production.

Reports are public observations. They update [facility status and confidence](intelligence.md) when saved. The observer can correct their report and replace or remove the photo. A new observation at a different facility requires a new report.

## REST API

All paths use the `/api/v1` prefix. Use the configured client origin and account cookies for writes.

| Route                 | Behaviour                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| GET /reports          | Public feed, most recent observation first                                                             |
| GET /reports/nearby   | Longitude and latitude via `lng` and `lat`, optional radius in metres up to 50,000, sorted by distance |
| GET /reports/:id      | Public report detail                                                                                   |
| GET /users/me/reports | Signed-in contributor’s reports                                                                        |
| POST /reports         | Create an observation as the signed-in contributor                                                     |
| PATCH /reports/:id    | Author-only edit with the current revision                                                             |

Feeds accept `facilityId`, `feature`, `condition`, `page` and `limit`. A new report includes `facilityId`, the exact GeoJSON `location` from that facility, a UUID `submissionId`, `feature`, `condition`, `description` and ISO UTC `observedAt`. The server derives the author and demo flag. The condition is Accessible, Limited access or Unavailable.

Send JSON for text alone. To include evidence, use multipart form data with a JSON string field named `report` and a single file field named `photo`. Include `revision` on PATCH. Omitted fields stay unchanged. Send `removePhoto: true` to remove a photo. Stale revisions and repeated submission IDs return HTTP 409. Each accepted mutation creates a history snapshot in the same MongoDB transaction.

## Cloudinary

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` only in the backend environment. Use the product environment cloud name and a key with permission to create and delete image assets in that environment. For folder-restricted keys, pre-create `accessplus/test` for live tests and `accessplus/development` for local development. Grant the key upload and deletion rights only in the folders it needs. Use a separate key for `accessplus/production`. Restart the API after changing its environment. Never add these values to the Vite environment. A missing provider returns 503 for requests with valid photos. Upload failure returns 502. Neither creates a text-only report automatically.

The server accepts one JPEG, PNG or WebP file up to 5 MiB and 25 megapixels. It checks the declared and decoded formats, rejects animation, rotates the image, limits the longest edge to 2048 pixels and encodes a JPEG without original metadata. Photos are publicly viewable. Avoid identifiable people and private information.

The application stores the secure delivery URL and asset ID. It attempts to remove replaced photos after commit and newly uploaded photos after a database failure. Cloudinary cleanup is best effort. Failed cleanup logs the asset identifier for follow-up.

## Checks

- `npm run check` uses MongoDB, Express and Chrome. It checks image decoding and metadata removal, rejected uploads, missing provider behaviour, author permissions, conflicting writes, geospatial feeds and browser flows. It does not use a Cloudinary account.
- `npm run test:cloudinary` requires a configured Cloudinary test account and the local replica set. It uploads generated, non-personal test images under `accessplus/test`, exercises upload, replacement and removal through both the API and Chrome, checks decoded image dimensions after delivery and verifies both Cloudinary deletion responses in the API test. It cleans up test records and attempts to delete test assets. A missing configuration fails this check explicitly.

## Explore and community follow-up

The server records the signed-in display name when a member submits or edits a report. The form explains that this name will be public. Changes to profile names do not rewrite published reports. Earlier reports without a name show “Community member” until edited.

Explore prioritizes the newest open, non-stale barrier at each place, then falls back to the newest visible observation. Open the facility for all reports. Signed-in viewers receive live refresh events after commit. Explore also polls every 15 seconds while active. Demo facilities remain separate from production.

Open **Check report** and choose **Barrier cleared** after seeing the fix. The first clearance challenges the original condition. A second independent visitor within 24 hours closes the issue if no newer confirmation intervenes. The facility is reassessed using remaining evidence. A closed barrier alone does not prove accessibility. Report a recurrence as a new observation.
