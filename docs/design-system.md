# AccessPlus design system

## Public shell

The home illustration and the status guide describe how to interpret access information. They contain no facility records. The illustrated city is fictional. The primary action opens Explore. The secondary link jumps to three common conditions. Each links to a specific explanation in the six-state guide. The service status link in the footer opens the live API health check.

| Path          | Purpose                                    |
| ------------- | ------------------------------------------ |
| /             | Home and access overview                   |
| /how-it-works | Reading observations, evidence and repairs |
| /guide        | Searchable glossary with fragment links    |
| /status       | Backend and replica set readiness          |

## Tokens

The Tailwind theme in `frontend/src/styles.css` defines the shared palette, type families, control radius and dialog shadow. Use the paper background and ink text for reading surfaces. Use violet for primary actions, lime for selected navigation, lilac for discovery controls and pink for illustration accents. Preserve distinct status colors and icons. Use rules and space to separate groups. The home and account artwork is an original inline SVG in `CityRide`. Its entrance, wheel, pin and highlight animations settle in under five seconds. The wordmark uses the SVG mark and live text.

Bricolage Grotesque sets headings, Manrope sets body text and controls, and IBM Plex Mono labels sections and sequence numbers. All are self-hosted through npm. Use rem for text, fluid gutters, and the Tailwind spacing scale for controls.

## Components and behaviour

- `Shell` owns route titles, landmarks, skip navigation, focus on route changes and the mobile disclosure. Keep routes keyboard accessible. Place the current destination in the navigation only when it works.
- `Action` performs an operation. `NextLink` changes the route. `SearchField` includes a programmatic label. `Feedback` announces changes without moving focus.
- Pair `StatusMark` with its visible title. A check means verified, a minus means partial and a cross means blocked. A question mark, clock and opposing arrows distinguish unknown, stale and disputed information. Status definitions are editorial copy. The evaluation service supplies facility conditions.
- The native modal supports Escape and returns focus to its opener. Preferences use local storage when available. Text enlargement sets the root size to 125%. Reduced motion honours the operating system and the local preference. High contrast strengthens text and boundaries.
- At 900 CSS pixels the navigation collapses. At 760 pixels the illustration and status list stack. Larger text triggers earlier stacking. Check mobile, tablet and desktop layouts whenever a route is added.

## Interior pages

The illustrated headers share the inline SVG designs in `Sticker.tsx`. Profile and admin totals use a four-color strip with labels and icons. The map’s quick filters use the same URL state and status icons as the expanded filter. Color is never the only signal. The selected map pin moves briefly when selected, while the other markers stay still. Entrance and interaction animations honor both motion preferences.

## Checks

Run `npm run check` with the local replica set running. Playwright uses Chrome and axe to check public routes and the unknown-route page at 320, 820 and 1440 CSS pixels. Tests also exercise keyboard focus, the modal, display persistence, search, and service recovery. Automated results do not establish WCAG conformance. Include assistive technology users and manual screen reader checks before release.
