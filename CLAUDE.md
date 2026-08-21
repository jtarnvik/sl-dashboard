# CLAUDE.md

@../publicbackend/CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Session start

Before generating any TypeScript or React code, read `eslint.config.js` to avoid lint violations.

## Commands

```bash
npm run dev       # Start dev server (Vite)
npm run build     # Type-check + production build (tsc -b && vite build)
npm run lint      # Run ESLint
npm run preview   # Preview production build
```

There are no tests in this project.

## Purpose and general information

This is a personal project. It's main function is to give a quick dashbard for my personal bus stop and also make it easy
to return to that busstop when out and about. It is also used by a few close friends who are able to select different home bus stops.

The app is hosted on GitHub Pages and built via GitHub Actions. SL APIs are called directly from the browser — no API keys required. It has a companion backend (`publicbackend`) that handles Google OAuth2 login, user management, and settings persistence for logged-in users.

## Architecture

This is a React 19 + TypeScript + Vite + Tailwind CSS dashboard for Stockholm public transit (SL — Storstockholms Lokaltrafik). The UI is in Swedish. It calls SL's public integration APIs directly from the browser — no API keys required.

### App structure (`src/`)

**`App.tsx`** is the root. It manages:
- Authentication state (`user`: `undefined` = loading, `null` = not logged in, `User` object = logged in) and the `login` / `logout` / `updateSettings` functions.
- Three React contexts: `ErrorContext` (global error string + retry function), `UserContext` (auth state and actions), and `PageTitleContext` (current page heading shown in the navbar).

**`Main.tsx`** renders the main page (`/`). It derives `settingsData` with the priority chain: backend settings (logged-in) → `loadStopHint()` → `DEFAULT_SETTINGS`. It manages integer generation counters (`departuresGen`, `routesGen`, `deviationsGen`) used as `key` props on the panes — incrementing a counter forces a full remount and re-fetch of that pane.

**`Layout.tsx`** wraps all routes with `Navbar`, an `ErrorBoundary`, and the `Settings` and `About` modals. It owns their open state and listens for the `openSettings` / `openAbout` window events so either modal can be opened from any route. `Settings` is rendered only for logged-in users; `About` is not gated, since it says nothing user-specific.

### Login states and visible content

| State | Navbar right | Panes shown |
|---|---|---|
| Loading | Spinner | Departures only |
| Not logged in | "Logga in" (active) | Departures + LoginTeaser |
| Logged in | Hamburger menu | Departures + Routes + Deviations |

`LoginTeaser` (`src/components/pane/login-teaser/`) is a card shown below Departures when not logged in. It contains a teaser text and a link to the GDPR page.

### Navbar (`src/components/navbar/`)

`Navbar` is a fixed top bar. The logo is clickable and navigates to `/`. It shows the current page heading from `PageTitleContext`, and on the right: a spinner while auth loads, a login button when not logged in, or `NavMenu` when logged in.

`NavMenu` (`src/components/navbar/nav-menu/`) is the hamburger dropdown for logged-in users:
- Admin-only items at top: "Väntande användare" (with badge for pending count), "Användare", "Statistik"
- "Mitt konto" — navigates to `/my-account`
- "Inställningar" — dispatches `openSettings` window event (handled by `Layout`)
- "Om appen" — dispatches `openAbout` window event (handled by `Layout`)
- "Logga ut"

The hamburger icon shows a red badge when there are pending access requests. The count is fetched on mount and on every menu open.

### Views and routes

| View | Route | Auth | Description |
|---|---|---|---|
| `Main` | `/` | Any | Main dashboard with panes |
| `MyAccount` | `/my-account` | Logged in | Reset hidden deviations, delete account, GDPR link |
| `PendingUsers` | `/admin/pending` | Admin | Approve/reject access requests |
| `ExistingUsers` | `/admin/users` | Admin | List and delete allowed users |
| `Statistics` | `/admin/statistics` | Admin | Usage statistics (shared routes, AI queries, user count) |
| `SharedRouteView` | `/route/:id` | Any | View a shared journey; shows login teaser to non-logged-in users |
| `Gdpr` | `/gdpr` | Any | GDPR info page |
| `LiveTrafficView` | `/live-traffic` | Logged in | Aktuell trafik — route group selector and focus toggle, both remembered per user; schematic vehicle view (`live-traffic-graph`), polled every 8s. Accepts `?mode=&group=` to preselect a line, used by the departures pane |
| `Denied` | `/denied` | — | Shown when access is denied during OAuth2 |

All routes except `/denied` are rendered inside `Layout`, which wraps them with `Navbar` and an `ErrorBoundary`.

### Three main panes

| Component | What it does |
|-----------|-------------|
| `src/components/pane/departures/` | Polls SL departures API every 60s for the selected stop. Animates departing rows before removing them. Sends deviation texts to the backend for AI interpretation; rows with pending interpretations show a `ScanningUnderline` indicator. Shows a legend modal. |
| `src/components/pane/deviations/` | Fetches deviation messages for hardcoded lines: trains 43/44, bus 117, metro 17/18/19. Sends texts to the backend for AI interpretation. Shows colored transport icons (orange = has deviations); a `ScanningUnderline` indicator appears under each icon while its interpretation is in flight. |
| `src/components/pane/routes/` | On-demand route planner. Origin and destination are each a radio pair — the browser's geolocation or a named stop, the home stop or a named stop — and nothing is searched until `Sök` is pressed. Journey cards show AI-interpreted deviation info: the duration text turns orange and opens a deviation modal via `DeviationWrapper`; per-leg warning icons in `SldBreadCrumbs` indicate which segment is affected. |

### The routes pane query form

The pane is one form with one action. Two radio pairs name the ends of the journey — `Härifrån` / a stop, and
`Hem` / a stop — a third names the time, and `Sök` is the only thing that searches.

```
(•) Härifrån  ( ) [Från hållplats…]
(•) Hem       ( ) [Till hållplats…]
(•) Nu        ( ) Avfärd ( ) Ankomst [--:--]
                        [↺ Återställ] [🔍 Sök]
```

- **Nothing searches automatically.** Earlier the pane fired on picking a stop, on switching time mode and on
  the `Hem` button, so four handlers each had to decide whether to fire, and a handler that both set state and
  searched could not read the state it had just set — which is why the search function carried an overrides
  object. With an explicit `Sök` every handler is a plain setter and the search reads current state. Do not
  reintroduce an auto-fire without reckoning with that.
- **Results are not cleared when the query is edited**, only when `Sök` replaces them. Editing therefore leaves
  a result on screen that the controls above no longer describe — accepted, because it is what every route
  planner does and because clearing on edit collapses the card under the user's finger while they compose.
- **`Återställ` must bump `autocompleteKey`, not just reset state.** `StopAutocomplete` owns its query text and
  seeds it from `initialQuery` once, so clearing the pane's own state leaves the typed stop names sitting in
  both boxes. The key bump remounts them empty — the same trick the settings dialog uses for `Standard`. It
  also aborts any in-flight request, which would otherwise land afterwards and refill the panel just cleared.
- **`Återställ` is never disabled.** A user can type into a box without selecting anything, and that text lives
  inside `StopAutocomplete`, so "already at defaults" is not knowable from here — a disabled button would
  strand the stray text.
- `SLButton` gained a `secondary` variant (outlined, blue on white) so `Återställ` does not read as equal in
  weight to `Sök`. The default is the original filled style, so no other call site changed.
- **The placeholders are the labels.** The `"Ta mig till"` caption is gone, and nothing else distinguishes two
  identical `StopAutocomplete` boxes. The stop radios carry no text of their own, only an `aria-label`.
- **The stop fields are dimmed, not `disabled`.** Focusing one is a second way to select its mode, and a
  disabled input cannot take focus. Caught with `onFocusCapture` on the wrapper div, so `StopAutocomplete`
  needs no `onFocus` prop.
- **`Sök` requires a time in `Avfärd`/`Ankomst` mode.** An empty time field makes the URL omit the time
  parameters altogether, so without that condition those two modes would silently search from now. `Nu` needs
  no time and is always ready.
- **A named origin skips geolocation entirely.** A denied permission or the 5s `getCurrentPosition` timeout
  must not be able to block a search that never depended on where the user is.
- Each `StopAutocomplete` seeds its own recent-stops copy at mount, so a stop picked as an origin does not
  appear in the destination list until the pane remounts. Accepted: the backend list is shared, and a picked
  origin is a stop worth remembering.
- `URL_GET_TRAVEL_v2` takes a `TripOrigin` union (`coord` or `stop`) rather than positional lat/long. It
  replaced two builders that each inverted the pair — the coordinate triple is written long-first, and the two
  mistakes cancelled out.

### Aligning the routes and deviations panes (subgrid)

Both panes sit in the `1fr auto` grid in `main.tsx`, and both happen to have four rows. Making row N of the
form line up with row N of the icon column is **not** a matter of matching gaps or paddings: the rows have
genuinely different heights, and a native `input[type=time]` is taller than a radio label by an amount that
differs between desktop and iOS. Equal gaps cannot produce equal rows.

The outer grid therefore declares `grid-template-rows: repeat(4, auto)` and **both panes span all four with
`grid-rows-subgrid`**. Each row sizes to the taller of the two panes' content for that row, so alignment holds
whatever height the platform gives any control. No pixel values are involved, which is the point — fixed row
heights were the alternative and they clip rather than reflow.

Consequences, each of which looks arbitrary in isolation:

- **The deviations pane no longer uses `<Card>`.** Subgrid carries through exactly one level, and `Card` nests
  two divs between the grid item and its content. The pane renders `Card`'s classes directly instead. (`Card`
  is otherwise unchanged and still used elsewhere.)
- **The routes card is one grid doing two jobs**: `grid-rows-subgrid` for cross-pane alignment, plus its own
  `grid-cols-[auto_auto_1fr]` that keeps the two stop fields aligned despite `Härifrån` being far wider than
  `Hem`. Rows 1-2 are three cells each; rows 3-4 carry `col-span-3`.
- **The results panel is `row-start-5`**, since the panes now occupy rows 1-4.
- **`ModalDialog` renders no wrapper element.** It used to wrap `Dialog` in a bare `<div>`, which is always in
  the DOM even when closed — as a grid child that is a phantom row. Headless UI renders nothing when closed and
  portals when open, so the wrapper was pure cost everywhere: in any flex or grid parent with gaps it also
  added a spurious gap. Removing it touches all ten components that render a modal.
- **The time input and the compact `StopAutocomplete` are pinned to the same `h-6`.** iOS sizes time inputs
  natively and ignores the padding and line-height that size the stop fields, so identical classes produced
  different heights. `appearance-none` strips the native control; `h-6` then matches. **Change either height
  and the other must follow** — a comment in each file points at the other.
- **`appearance-none` also removes the control's intrinsic width**, so an empty time field collapses to a few
  pixels. Hence `min-w-[4.5rem]` — a minimum rather than a fixed width, so empty and filled occupy the same
  space and a device on 12-hour time can still grow for its AM/PM segment.

### SL API endpoints (`src/communication/constant.ts`)

- **Departures**: `https://transport.integration.sl.se/v1/sites/{4-char-stop-id}/departures`
- **Journey planner**: `https://journeyplanner.integration.sl.se/v2/trips`
- **Deviations**: `https://deviations.integration.sl.se/v1/messages`
- **Stop search**: `https://journeyplanner.integration.sl.se/v2/stop-finder`

Stop IDs come in multiple formats (4-char, 9-char, 16-char). The departures endpoint uses the last 4 chars of the 16-char ID.

Documentation for the SL APIs is available at https://www.trafiklab.se/api/our-apis/sl/.

### Key patterns

- **Axios + AbortController**: All API calls store the controller in a `useRef`. New requests abort the previous one. `isAbortError()` in `src/types/communication.ts` suppresses abort errors.
- **`useVisibility` hook** (`src/hook/use-visibility.ts`): Refreshes data when the browser tab becomes visible again.
- **`TransportationMode` enum** and `LineCommon` component (`src/components/common/line/`) are the central abstraction for rendering transport icons with line badges. Two variants exist: `LineJourney` (for departures, uses `sl-responses` types) and `LineTransportation` (for journey legs, uses `sl-journeyplaner-responses` types).
- **`DeviationWrapper`** (`src/components/common/deviation-wrapper/`) wraps any text or element to show deviation indicators inline and open a deviation modal on click. Used in both the departures pane (time cell) and the routes pane (journey duration).
- **`ScanningUnderline`** (`src/components/common/scanning-underline/`) wraps any element and shows an animated 8px scanning line beneath it when `active` is true. Used to indicate that AI interpretation of deviation texts is in flight. A `lineOffset` prop shifts the line down to clear icon background colors.
- **`useUserLoginState` / `useUser`** (`src/hook/use-user.ts`): Custom hooks for consuming `UserContext`. `useUserLoginState()` returns a `UserLoginState` enum (`Loading` | `NotLoggedIn` | `LoggedIn`) derived from the `user` value (`undefined` = loading, `null` = not logged in, `User` object = logged in). `useUser()` returns the full context including `login`, `logout`, and `updateSettings` actions. Prefer these hooks over calling `useContext(UserContext)` directly.

### Type files

- `src/types/sl-responses.ts` — types for the departures API (`Departure`, `Line`, `Journey`, `SlDeparturesResponse`)
- `src/types/sl-journeyplaner-responses.ts` — types for the journey planner API (`Journey` as trips, `Leg`, `Transportation`)
- `src/types/deviations.ts` — types for the deviations API
- `src/types/common.d.ts` — global ambient types (`SettingsData`)
- `src/types/backend.ts` — types for the backend API (`User`, `UserSettings`)

### Settings architecture

Settings (selected stop point) are only available to logged-in users:
- **Logged-in users**: stored in the backend database. `GET /api/auth/me` always returns a non-null `settings` object (backend defaults to Skogslöparvägen if none saved). Saved via `PUT /api/protected/settings`. After a successful save, `updateSettings(data)` patches the local `UserContext` state without a round trip, and also writes a localStorage hint via `saveStopHint()`.
- **Loading / not logged in**: `Main.tsx` uses the priority chain `loadStopHint() ?? DEFAULT_SETTINGS` so the app shows the last-known stop immediately rather than flashing the hardcoded default. The Settings modal is not rendered for non-logged-in users.

**The live traffic view remembers itself** — route group and focus switch, stored per user in three
`user_settings` columns (changeset 041) and delivered inside `SettingsResponse.liveTrafficView`, so the view
restores without a fetch of its own. Saved on every change via `PUT /api/protected/settings/live-traffic-view`,
deliberately a separate endpoint from `PUT /settings`: that one is the settings dialog's and requires a stop
point the live view does not own, and disjoint columns mean neither can clobber the other.

- **`focused` null is not false.** Null means the switch has never been operated, so the group's own default
  (focused-on wherever a window exists) still applies. A locked group — the metro, forced on; the buses, no
  window — sends null so that merely *selecting* it cannot overwrite the flag a group with an operable switch
  is relying on. Both `persistView()` in the view and `saveLiveTrafficView()` in the service apply that rule.
- **One global focus flag, not one per group.** Only the train group is adjustable today, so the two are
  indistinguishable; revisit if a second adjustable group is ever configured.
- The stored group is matched against the groups the backend currently serves. A line dropped from
  `gtfs_monitored_route`, or a failed parse, leaves it matching nothing and `DEFAULT_GROUP_DISPLAY_NAME`
  ('117') takes over — which is why that constant is still there.
- The view reads the stored value through a **ref**, not from `user` in the fetch effect. Saving patches the
  user context, so a dependency on it would re-run the effect, refetch the route groups, reset the selection
  and save again.
- **That effect is not a mount effect, whatever it looks like.** `setError` is a plain function declared in
  `App`'s body, so it is a new value on every `App` render and the effect re-runs with it. Two consequences,
  both fixed and both easy to reintroduce: the promise needs a `cancelled` guard, or a reply arriving after
  the user has left will run `navigate('/live-traffic', { replace: true })` and replace the page they went to
  — which is what made the navbar logo need two clicks; and `initialParamsRef` has to be emptied once
  consumed, since the ref outlives the run that read it and a re-run would re-apply the arrival over a
  selection made since. Memoizing `setError` in `App` would remove the cause rather than the symptoms, but it
  touches every effect in the app that lists it.

`DEFAULT_SETTINGS`, `URL_BACKEND_SETTINGS`, and `STOP_HINT_KEY` are defined in `src/communication/constant.ts`. `saveSettings()` is in `src/communication/backend.ts`. `loadStopHint()` / `saveStopHint()` are in `src/util/stop-hint.ts`.

### `Deviation` type name collision

Three different types are all named `Deviation` across three files:

| Name | Source file | Used for |
|------|-------------|----------|
| `Deviation` | `src/types/sl-responses.ts` | Inline deviations on a departure |
| `Deviation` | `src/types/deviations.ts` | Deviations from the deviations API |
| `DeviationInfo` | `src/components/common/deviation-modal/index.tsx` | Normalized internal type used for display |

When importing more than one of these in the same file, use `as` aliases (e.g. `import { Deviation as DeviationSearch } from "../../../types/deviations"`). The `DeviationInfo` interface in `deviation-modal` is the common format that both `convertDeviations()` and `convertInfoMessages()` produce.

### Hardcoded lines in the Deviations pane

The monitored lines in `src/components/pane/deviations/` are **not** driven by the user's selected stop. They are hardcoded in `src/communication/constant.ts`:
- Trains: 43, 44
- Bus: 117
- Metro: 17, 18, 19

### `ignoreDeviation` filter

`ignoreDeviation()` in `src/components/common/deviation-modal/index.tsx` silently drops elevator outage messages. Any new deviation source added to the app should pass messages through this filter before displaying them.

### CSS approach

Primarily Tailwind utility classes. Several components also have a companion `index.css` for things Tailwind can't express — for example the departure row removal animation (`departure-row-removing`), the custom CSS grid layout (`departures-grid`), and the tram badge pill shape (`tram-badge-bulge`). Check for a sibling `index.css` before adding workaround inline styles.

Two custom font classes are defined in `tailwind.config.js`:
- `font-signage` — Bitter (serif), used for line number badges to mimic real SL signage
- `font-sans` — Roboto, the default body font

**Typography conventions** — do not add explicit font-size classes without a reason; let elements inherit the
body default (Roboto, 16px). Specific patterns:
- Interactive labels and checkbox labels: `font-medium text-gray-700` (no size class)
- Card/pane body text: `text-gray-800` (no size class)
- Supplementary / helper text below a control: `text-sm text-gray-500`
- Error or status text inside a card: `text-sm text-gray-600`

### Responsive design

The app is mobile-first. Default styles target mobile (iPhone-sized screens). Use `md:` (≥ 768px) and larger breakpoints to adapt for tablet and desktop. Do not write desktop-only styles without a mobile baseline.

For simple spacing or visibility changes, Tailwind responsive prefixes (`md:`, `lg:`) are fine. For complex multi-column layouts where column alignment across rows matters, use `grid-template-areas` in a companion `index.css` file with plain CSS `@media` queries — Tailwind utility classes do not guarantee cross-row column alignment.

### Global window events

Custom events dispatched on `window` are used for cross-tree communication between components that have no natural parent-child relationship. When adding a new event, document it here.

| Event name | Dispatched by | Handled by | Purpose |
|---|---|---|---|
| `"unauthorized"` | `backend.ts` (Axios response interceptor) | `App.tsx` | Forces logout when any API call returns 401 |
| `"pendingCountChanged"` | `pending-users.tsx` (after approve/reject) | `NavMenu` | Refreshes the pending access request count badge |
| `"openSettings"` | `NavMenu` (Inställningar menu item) | `Layout` | Opens the settings modal |
| `"openAbout"` | `NavMenu` (Om appen menu item) | `Layout` | Opens the about modal |
| `"deviationHidden"` | `deviation-modal/index.tsx` (after successful hide) | `Departures`, `Deviations`, `Routes` panes | Removes the hidden deviation (by `detail.id`) from each pane's local state |
| `"hiddenDeviationsReset"` | `MyAccount` (after successful clear-all) | `Main` | Increments `departuresGen` and `deviationsGen` to force remount and re-fetch of both panes |
| `"backendOffline"` | `backend.ts` (Axios response interceptor) | `App.tsx` | Sets `backendOffline = true` and clears `user` when any API call gets no response (network failure). Triggers the yellow offline banner and reverts UI to the not-logged-in view. A 30s retry loop restores state when the backend comes back. |

### Component conventions

- All components use **named exports**, not default exports (`App.tsx` is the only exception).
- Each component lives in its own directory with an `index.tsx` entry point.

## GTFS and live traffic

The backend mechanics — services, tables, phase timings, the RT field-availability table — are in
`publicbackend`'s `CLAUDE.md`, which this file includes. This chapter holds what is not derivable from the
code: the feed's quirks, and the reasoning behind the live model and the schematic.

### Data sources and quotas

- **Static:** `https://opendata.samtrafiken.se/gtfs/sl/sl.zip`, published daily 03:00–07:00. Bronze tier,
  **50 calls/month** — which is why the DB is the durable cache and one download per day is a hard rule.
- **Realtime, TripUpdates:** `https://opendata.samtrafiken.se/gtfs-rt/sl/TripUpdates.pb`, same key, same
  quota, its own `samtrafiken.gtfs-trip-updates-url`. Confirmed available on 2026-08-20 after this file had
  asserted for months that it did not exist, and polled alongside the positions since 2026-08-21. It reports
  how late a vehicle *was* at the platforms it has passed; for trains it says nothing about where it is
  going, while buses and the metro do carry forward predictions we have not adopted. The full finding is
  under "GTFS-RT TripUpdates Feed" in the backend `CLAUDE.md`.
- **Realtime, VehiclePositions:** `https://opendata.samtrafiken.se/gtfs-rt/sl/VehiclePositions.pb`. Upgraded July 2026 to
  **2,000,000 calls per rolling 30 days** — the two feeds have separate keys and separate tiers. Requires an
  `Accept-Encoding: gzip` header or the API returns 406.
- The realtime quota is effectively a non-constraint: ≈46 calls/minute sustained, against the 12/minute a
  5-second poll interval uses. Request-driven polling — nothing runs when nobody is watching — came from the
  old Bronze limits and is kept for other reasons: CPU, and good manners toward a free API.
- `GtfsPipelineService.verifyRealtimeFeed()` fetches once at the end of each static run and discards the
  result, to keep the API exercised and to surface credential/quota/format problems in a log that is being
  read anyway.

### What the feed does and does not give you

- `/tmp` is the working area for parsing; the DB is the durable store.
- Files that matter: `routes.txt` (line names/types), `trips.txt` (trip→route join), `stops.txt`
  (names/coords), `stop_times.txt` (stop sequences), `shapes.txt` (polylines, for a future real map).
- Lookup chain from the realtime feed: `trip_id` → `trips.txt` → `route_id` → `routes.txt`. The RT feed never
  populates `route_id`, `current_stop_sequence` or `stop_id`, so stop placement has to be geometric.
- What varies daily is which trips are active, controlled by `calendar_dates.txt`. `calendar.txt` holds
  validity periods only and is unused by Samtrafiken.
- **`gtfs_stop` includes parent stations** (`9021001…`, `location_type=1`) as well as platform stops
  (`9022001…`). Two-pass parse: the first collects platform stops and their `parentStation` ids, the second
  retains those parent rows. Parent stations are the direction-neutral reference points the schematic is drawn
  from.
- Startup runs `validateRouteGroupConsistency()` twice — once via the pipeline, once from
  `GtfsAccessService.onApplicationReady()`. Cheap and in-memory; the duplicate `rebuildDataset()` that used to
  accompany it is guarded by an `isEmpty()` early return.

### Monitored routes and focus windows

**`gtfs_monitored_route` is the source of truth for which lines are tracked.** Seeded via Liquibase: 43/44
(TRAIN), 112/117 (BUS), 17/18/19 (METRO). 112 exists to exercise route presentation logic and is not shown in
the deviation pane. Variant matching (e.g. 43X) is a uniform regex rule in `GtfsNameUtil`, not a per-row flag.

`focus_start` / `focus_end` (nullable) bound the sub-corridor shown on the schematic; `only_focused` hides the
full route for branching lines. The ids must be **parent stations**, because that is what `LiveStop` resolves
to — platform ids would never match — and must be in **chain order** (start nearer `stops[0]`); nothing sorts
them.

| Group | focus_start | focus_end | only_focused |
|---|---|---|---|
| TRAIN 43/44 | Kungsängen `9021001006081000` | Älvsjö `9021001005141000` | false |
| METRO 17/18/19 | Åkeshov `9021001001241000` | Medborgarplatsen `9021001001511000` | **true** |
| BUS 112, 117 | — | — | false |

*Why the metro window ends before Gullmarsplan:* Gullmarsplan is the last station all three green lines share —
19 branches to Hagsätra right after it, 17/18 continue via Skärmarbrink. Ending at or before it keeps the whole
window on common track, so no vehicle can be projected onto a branch that is not drawn. Medborgarplatsen, two
stations earlier, was chosen purely to fit fewer stations on screen — that part is preference, the
at-or-before-Gullmarsplan part is a constraint. `only_focused` is set for the metro because the unfocused view
would have to render a fork the schematic cannot draw.

`GtfsAccessService.validateRouteGroupConsistency()` enforces three rules at startup, aborting with
`IllegalStateException` (all violations are logged before the abort, so one startup shows the full picture):
1. All rows in a group carry identical focus config.
2. Both ends of the window are set, or neither.
3. `only_focused` requires a complete window.

### The live route model (`model/gtfs/livetraffic/`)

**The core problem it solves:** a route group contains hundreds of trips per day that differ in stop count
(short turns, forks, depot runs). The schematic needs *one* canonical stop chain per group, not hundreds. The
design picks a single **identity trip** — the one trip that traverses the whole line — and treats every other
trip as a variation on it.

**`GtfsDataset.organizeRoutes()`** groups `tripInfoById.values()` by `GtfsTripInfo.getGroupKey()`, resolves a
selector per group, and stores the result in `Map<GroupKey, LiveTrip> liveTrips`. Built in the constructor; a
`GtfsLiveException` is caught and logged as a warning so a bad group cannot prevent the dataset from loading at
all. `hasLiveSupport()` reports whether any group produced a `LiveTrip`. It is a plain `for` loop over the
grouped entries rather than a stream, so that `GtfsLiveException` could stay checked.

**`GroupKey`** — `record (TransportMode, int routeGroup)`, the same pair the frontend sends to `/route-data`.
`GtfsAccessService` still declares two *local* `GroupKey` records of its own (in `getMonitoredRouteGroups()`
and `validateRouteGroupConsistency()`) — candidates for consolidation onto this type.

**`GtfsTripInfoSelector`** (abstract) — per-line strategy holding an expected `stationCount` and a start
terminus (`ParentStopIdentifier`). `findIdTrip()` scans the group for the trip matching both. Subclasses
`Train43`, `Bus112`, `Bus117`, `MetroGreen` are registered in a static map in `GtfsTripInfoSelectorFactory`
keyed by each class's `getGroupKey()`; an unregistered group throws
`GtfsNoRegisteredSelectorForGroupKeyException`.

*Why hardcoded station counts and termini:* the GTFS feed has no field that says "this is the full line". Trip
length plus start station is the only reliable discriminator, and both are stable per line. The cost is that a
permanent line extension means editing the selector — deliberate, since such a change needs a look at the
schematic anyway.

**`LiveTrip`** — the canonical chain for one group: `direction`, `stopHeading`, `List<LiveStop>`, plus
`Map<Integer, RouteVariant> edgeVariants` (terminus per direction) and `List<RouteVariant> routeVariants`.
`reverseTrip()` flips the chain in place, recomputing `shapeDistTraveled` from the total so distances still run
from zero at the new start.

**`LiveStop`** always resolves the **parent station**, never the platform — the schematic is direction-neutral.
It implements `GeoPosition`, so it feeds straight into `GtfsGeometryUtil.locateOnRoute()`. A missing parent or
stop throws (`GtfsNoParentForStopException` / `GtfsNoStopInfoException`) rather than silently placing a stop at
the wrong coordinates.

**`variations/`** — `RouteVariant` (abstract) with three kinds: `EndStopRouteVariant` (expected terminus per
direction), `RouteForkVariant` (a branch as a `List<LiveForkStop>`), `AtypicalRouteVariant` (a stop plus an
info message). `MetroGreen` declares its forks as `ForkPart(start, end, length)` records — Skärmarbrink →
Farsta strand (9) and Skärmarbrink → Skarpnäck (6) — resolved by `getRouteForkVariant()` scanning trips for a
matching sub-sequence. The variant classes currently only hold data; no behaviour yet.

**`GtfsUtil`** (`livetraffic/util/`) — `getParent()` / `getSafeParent()` / `getParentId()` /
`getReverseDirection()`. Distinct from `service/util/GtfsNameUtil`, which does line-name matching.

### Locating a vehicle

`GtfsGeometryUtil.locateOnRoute()` returns `VehicleLocation(int segIdx, double t)`:
- `segIdx` — zero-based index of the first stop in the closest segment (the vehicle is between `stops[segIdx]`
  and `stops[segIdx+1]`)
- `t` — fraction [0,1] along the **straight line** between those two stops (dot-product projection + cosLat
  correction), **not** a route-distance fraction

`GtfsStopTimeInfo.shapeDistTraveled` is cumulative metres along the route shape polyline from trip start.
Combined with `t`, vehicle position as a percentage of total trip distance:

```java
double dStart = stopTimes.get(segIdx).getShapeDistTraveled();
double dEnd   = stopTimes.get(segIdx + 1).getShapeDistTraveled();
double dTotal = stopTimes.get(stopTimes.size() - 1).getShapeDistTraveled();
double pct    = (dStart + t * (dEnd - dStart)) / dTotal * 100.0;
```

For short inter-stop segments the difference between the straight-line and the true route-distance fraction is
negligible; over longer segments with significant bends it drifts, but stays good enough for the schematic.

### Serving the live view

`GtfsRealtimeCache` (inner class in `GtfsRealtimeService`) is a request-driven poll loop on a virtual thread:
5-second interval, 5-minute **sliding** window renewed by each request, so a long viewing session never hits a
mid-session blocking fetch and polling stops promptly when the user leaves.

`getRouteData()` resolves the group's `LiveTrip` first, so a misconfigured group cannot trigger an upstream
call. It then locates every vehicle against the **full** chain and crops afterwards — geometry never depends on
which view was asked for. When focused, the chain is a cropped copy and vehicle `segIdx` values are rebased
onto it, so the frontend always receives a self-contained picture. `onlyFocused` groups are forced focused
server-side rather than trusting the caller. Vehicles outside the window are dropped and counted in
`RouteFocus` — **approaching only**, since a vehicle that has already left tells the viewer nothing about when
the next one arrives.

### The schematic (`live-traffic-graph`)

A vertical axis at `AXIS_X_PERCENT` — one constant drives the axis, the stop rows and both label lanes. Stop
names hug the left edge with a flexbox leader dash that fills the remaining space and ends on the axis, so
names of any length line up with no measuring. Triangles ride 8px off the axis (▼ right / ▲ left) so opposing
vehicles never overlap; destination labels sit in lanes either side, approaching counts further out in a muted
pill. Truncated ends get a ⋮ at the very end of the axis with the stops inset by `TRUNCATION_INSET`.

- **Equal (schematic) stop spacing, not proportional.** `stopY(i) = i / (n-1)`. Proportional fails badly on
  line 43: 74 km over 20 stops puts inner-city stations ~8px apart in a 600px box. Consequence: screen speed no
  longer reflects real speed, and `shapeDistTraveled` is not consulted at all. Both position functions are pure
  and swappable if a to-scale mode is ever wanted.
- **Positioned divs, not SVG.** Everything here is axis-aligned lines plus text, which divs do well — and SVG
  `<text>` has no wrapping or ellipsis, which long Swedish station names need. Switch to SVG when branches
  (metro forks), rotation, or curves arrive.
- Responses are stored with a `requestKey` (group + focused) and ignored if they no longer match the selection
  — a late reply for a previous line would otherwise paint the wrong vehicles onto the new chain.
- `LiveVehicle.getDestination()` reads the vehicle's **own** trip (`stop_headsign`, falling back to its last
  stop's parent station). Deriving destination from the chain's end was wrong for short turns, which are
  routine on the metro and on 117 at rush hour.
- Focus toggle state is derived from the group: train enabled and defaulting on, metro locked on, buses locked
  off (no window). Switching group resets the flag to that group's default.
- **An `(i)` button in the footer opens "Om vyn"** — the symbols, and more importantly the drawing's limits.
  `Legend` lives in `components/common/legend/` and is shared with the departures and deviations panes; the
  rows here render the real components, so the badge and the triangle in the modal are the same code the
  schematic draws. Goal 2 step 4.
- **A vehicle running late enough carries a badge inside its destination pill** — amber from 3 minutes, red
  from 10, nothing below and nothing for early running. The rule is `util/lateness.ts` and the drawing is
  `live-traffic-graph/lateness-badge/`; the two are split because the pill's `aria-label` must agree with the
  badge. Only an SL-measured delay is badged, never the geometric fallback. Goal 2 step 3 has the reasoning.

### Vehicle selection and stop times

Clicking a vehicle dims the rest and writes a countdown on each leader dash from that vehicle onwards. The
component is split: `LiveTrafficGraph` holds the guard returns, `Schematic` holds every hook — the guards run
before any hook, so they cannot sit in one component.

- **`selectedTripId` lives in the view, not the schematic**, so it survives the poll replacing `routeData`
  every 8s. It is cleared in the listbox and focus handlers — never in an effect watching the data, which
  would fight the poll loop. The selected vehicle is *derived* (`vehicles.find(...)`), so a vehicle missing
  from one response shows no times and comes back on the next rather than clearing the selection.
- **Dimmed vehicles keep their triangle but lose their destination label.** Not only decluttering: the upward
  label lane is anchored at `right: calc(35% + 1.25rem)`, exactly where the leader dashes are, so leaving them
  up would cover the countdowns the selection exists to show.
- Both the triangle and the label are click targets with `p-2 -m-2` padding — the triangle is a 10px glyph and
  is unhittable on a phone without it. The container deselects on click, so the buttons stop propagation.
- **The countdown clock ticks unconditionally** (10s), rather than only while something is selected. Gating it
  would mean seeding a fresh `now` when a selection starts, which is a `setState` inside an effect — the rule
  the improvements list wants driven back to zero — and the saving is nothing beside the 8s poll.

### Resolving a departure row to a vehicle (`GtfsTripMatchUtil`)

Clicking an en-route departure opens the live view with that vehicle already selected. SL's `journey.id` and
GTFS `trip_id` share no namespace, so the two are joined on **content**: line, stop, timetabled second and
destination. All four verified against a live SL feed and the same day's static extract.

- **`stop_area.id` is the national stop area number**, so the stop leg is an exact id join, not a name match:
  `9021001` + the six-digit area number + `000`. Skogslöparvägen 12273 → `9021001012273000`, Kungsängen 6081,
  Älvsjö 5141, Åkeshov 1241. Every one of the 7231 parent stations in the feed follows the format. It is the
  *site* id (`9091001000003715`) that is foreign and unconvertible — the one the departures URL is built
  from. Because the encoding is inferred rather than documented, `stopAreaName` rides along as a fallback.
- **The scheduled times agree to the second** — 09:52:52, 10:08:18, 10:11:30 all identical on both sides.
  Both come out of the same SL planning system. So does `destination` against `stop_headsign`, including
  metro short turns (Alvik, Åkeshov). The 30s tolerance in the util is slack against a future rounding
  change, not something any observed data needs.
- **Destination is required, not a tiebreaker.** At Älvsjö two line 43 departures leave at exactly 10:00:00,
  for Västerhaninge and for Kungsängen. Line, stop and time alone match both. That collision is what
  `GtfsTripMatchUtilTest` is built around.
- **The search runs over live vehicles, not the timetable** — a few dozen against thousands of trips per
  group per service day, and a trip with no vehicle behind it cannot be pointed at on a schematic anyway.
- Resolving goes through `getContinously()` on purpose, renewing the poll window: the caller is on their way
  into the live view, so warming the loop makes their first route-data request a cache hit.
- **SL sends `scheduled` with no offset** (`2026-08-07T10:21:01`). The endpoint therefore takes a
  `LocalDateTime` and `GtfsTimeUtil.toInstant` applies Europe/Stockholm. An `Instant` parameter would have
  400'd every real request while passing every hand-written test — `ResolveTripEndpointTest` uses the raw SL
  string for exactly that reason.
- **`@Validated` must not go on the controller class.** It routes parameter constraints through an AOP proxy,
  which throws `ConstraintViolationException` → 500; Spring 6.1+ built-in method validation gives 400 for the
  same `@NotBlank` when the class is left unannotated.

**Only en-route rows are clickable.** `isTrackableJourney` in `util/journey-state.ts` requires one of the four
`*PROGRESS` states and rejects `prediction_state` of `LOSTCONTACT`/`UNRELIABLE` — SL saying it still shows the
journey as moving while admitting it cannot see the vehicle, which is exactly when a search comes back empty.
A "Planerad" row has no vehicle in the realtime feed, so there would be nothing on the schematic to point at.
That module also owns the styling classification `Destination` uses, so the click rule and the grey-text rule
cannot drift apart. Observed hit rates: 1 of 6 rows en route at Skogslöparvägen, 24 of 42 at Älvsjö, 19 of 26
at Medborgarplatsen — at a bus stop on a 15-minute headway only the imminent departure qualifies, which is
the one worth clicking.

**Failure is a note, never an error.** The view opens on the line regardless; `resolve=<outcome>` in the url
becomes one dismissible amber line. The "matched but not drawn" case is *not* answered by the backend — the
pane cannot know what focus the view will use — so the view derives it after its first poll: selected trip
absent from `vehicles` while `focus` reports truncation. Requiring actual truncation is what stops it firing
on the ordinary gap where a vehicle misses one poll. `handleShowWholeLine` deliberately keeps the selection
that `handleFocusChange` drops, since here the selection is the whole reason for widening.

### Predicted times (`GtfsPredictionUtil`, `GtfsTimeUtil`)

**No predicted time arrives from upstream, for any mode**, so a stop time is always the timetable shifted by
a delay: a raw scheduled time would be wrong by exactly however late the vehicle is, which is when someone is
looking. **Where the delay comes from is `DelaySource`, and there are two sources.**

SL's own measurement at the last platform the vehicle passed (`TRIP_UPDATES`) is preferred wherever there is
one — recorded rather than inferred, with no distance guard and no mid-segment bias. The geometry
(`GEOMETRY`) is the fallback and is still needed for the roughly one vehicle in ten that has only just left
its origin: `GtfsGeometryUtil.locateOnRoute()` is run a second time against the vehicle's **own** trip, the
scheduled time at that point is interpolated, and the gap from **the moment the vehicle was at that
position** is added to every remaining stop. Two guards stop a bad geometric match producing a confident
wrong number — a projection over 1000 m off the trip yields no delay at all, and a delay from either source
is clamped to ±30 min.

**A delay of null is not a delay of zero.** Null means nothing could be measured; zero means the vehicle was
measured and is on time. Never average or threshold the two together.

- **That moment is not the report's timestamp**, and the difference is the whole of `GtfsPositionAnchors`.
  The train feed repeats one position for minutes at a time and sometimes refreshes the timestamp on it
  anyway; every second of that gap would otherwise read as delay. The observation is therefore anchored to
  the **position** — the first moment the feed sent these coordinates — and a restamp against unchanged
  coordinates is ignored. Reported live as a train five minutes out where the platform sign said one, with
  the countdown snapping to the truth as the train arrived. The bus feed never had the problem: live GPS,
  positions every two seconds, `speed` populated. Measured numbers and the diagnostic that produced them are
  under "Position freshness" in the backend's `CLAUDE.md`.
- **The cost of anchoring is deliberate and asymmetric.** A vehicle genuinely standing still is
  indistinguishable from a stale report, so its delay is frozen at the moment it stopped rather than growing
  while it waits — an understatement that self-corrects the instant it moves, traded against an overstatement
  of minutes that did not.
- **The anchoring above matters only to the geometric path now.** A measured delay is a platform reading and
  owes nothing to when a position was observed, so `TRIP_UPDATES` vehicles are unaffected by a stale report —
  which is most of them, and is why the trains improved most.
- **The geometry is not where the error was**, which is worth knowing before optimising it. Replaying
  `estimateDelay` against the real `shapes.txt` polyline for a full line 43 trip, for a train exactly on time,
  gives a median error of +1 s and a p99 of +19 s — the chord-instead-of-track approximation costs seconds.
  The same replay did find that 146 of 2487 shape points (6% of the route, all on Bålsta–Bro–Kungsängen–
  Kallhäll, worst 1220 m) project beyond the 1000 m guard, where the correction silently switches off and the
  raw timetable is served with nothing on the wire to say so. Not yet addressed.
- **GTFS times are not clock times.** Hours run past 24, and the instant is built as *noon minus twelve hours*
  on the service date rather than midnight — that is the spec's definition and it is what survives a DST
  changeover, where the two differ by an hour.
- The service day is resolved by trying yesterday/today/tomorrow and keeping whichever scheduled span sits
  closest to the observation. Deliberately independent of `calendar_dates.txt`: the vehicle is on the road, so
  the question is not whether the service runs but which midnight its times count from.
- The chain counts in **parent stations**, the trip's stop times in **platforms** — joined via
  `GtfsUtil.getParentId()`. A chain stop the trip never calls at (short turn, `43X` variant) yields nothing,
  which is the normal case, not a fault.
- Predictions are computed against the full chain and filtered in `rebase()`, the same rule the geometry
  follows. Sent for **every** vehicle each poll so selection costs no round trip; absolute epoch seconds, not
  minutes, so the browser counts down between polls.

### Favourite stops

Stored per user as JSON in `user_settings.favourite_stops` (changeset 040) and delivered on `GET /api/auth/me`
inside `SettingsResponse`, so the live traffic view needs no fetch of its own.

**There are two ways in, and they are not interchangeable.** The settings dialog owns the whole list; the
schematic toggles one stop at a time by a tap on its name, through
`PUT /api/protected/settings/favourite-stops`.

- **Bold is the only marker, and the name is the whole hit target.** A star on every row does not fit a
  chain of 20 stops in a phone-height box. `StopRow`'s padding widens the touch target and must stay
  symmetric — the row is centred by `-translate-y-1/2`, which halves the padded box, the same constraint
  the vehicle triangle carries.
- **The toggle must `stopPropagation`.** `Schematic`'s root clears the vehicle selection on any click, so
  without it every favourite toggle would also wipe the countdowns drawn on those same rows.
- **Its own endpoint, for the reason `live-traffic-view` has one:** the live view does not own
  `stopPointId` / `useAiInterpretation`, and echoing them back on every tap would overwrite a stop changed
  in the dialog meanwhile. Unlike `/settings`, a null list is a 400 — no cached-bundle callers to indulge.
- **The cap is refused client-side**, in the amber notice bar at top priority. The backend truncates
  silently, so leaving it to decide would leave the eleventh stop bold until the next reload.
- The save is optimistic and reverts on failure, and unlike `saveLiveTrafficView` it does surface an error:
  the user asked for this change and will look for it again later.
- **The dialog is still the only way to remove an orphaned favourite** — a stop outside every focus window,
  or one that has left the timetable, is on no schematic to be tapped.

- **The stored `stopName` is load-bearing, not cosmetic.** The stop catalogue is empty whenever a parse has
  failed or a stop has left the timetable, and the stored name is then the only way the dialog can render an
  existing selection. Hence the "Valda (ej i aktuell trafikdata)" section, which is what lets such a favourite
  still be removed.
- **`favouriteStops: null` in `PUT /settings` means "leave unchanged"**, `[]` means clear. The frontend is a
  static bundle on GitHub Pages, so a user on a cached older bundle sends no such field — with `@NotNull` their
  entire settings save would 400 and they could no longer even change their stop. Elements are unvalidated for
  the same reason; the service drops blanks, dedupes by id and truncates to 10 silently.
- **Two id namespaces.** `FavouriteStop.stopId` is a GTFS parent station id (`9021001…`), matching
  `LiveStop.stopId`. `UserSettings.stopPointId` / `RecentStop` use SL journey planner site ids — never
  interchangeable, which is why `FavouriteStop` is its own type rather than a reuse of `RecentStop`.
- `GET /api/protected/gtfs/route-group-stops` serves the catalogue, deliberately separate from `/route-groups`
  (fetched on every live view mount, would grow ~30× for data it never uses) and fetched lazily when the dialog
  opens. Stops are **not** deduplicated across groups — Alvik is on the green line and is the 112 terminus, and
  seeing it under both is how a user looks for it; selection is by id so both checkboxes tick together, and the
  cap counts unique ids.
- The whole chain is offered, not just the drawable focus window: favouriting a stop outside a window simply
  never shows, and widening a window later does not orphan anything already chosen.
- The dialog uses local error state, not `ErrorContext` — `Layout` renders no `ErrorHandler`, so a global error
  would be invisible behind the modal backdrop.

### Open question — FAILED vs ERROR_IN_PARSE

`FAILED` is set when the pipeline catches an exception in any phase (`GtfsDownloadService` or
`GtfsParseService.handlePipelineFailure()`), and an `errorMessage` is saved. `ERROR_IN_PARSE` is set by
`GtfsDownloadService.recoverIfNeeded()` at startup when the status is stuck at `PARSE_START` — the parse died
without anything catching it, so there is no message.

The behavioural difference is in `GtfsAccessService.rebuildDataset()`: `isErrorState()` covers only
`ERROR_IN_PARSE`, which forces an empty dataset and leaves live traffic unavailable, while `FAILED` proceeds
normally and loads yesterday's rows from the DB. The reasoning was that a caught exception means the
transaction rolled back cleanly, whereas a crash left the DB state uncertain.

**To review:** OOM is a `java.lang.Error` and `@Transactional` does roll back on `Error`, so the tables are in
fact safe after a crash too. The forced-empty dataset is conservative rather than necessary — decide whether to
keep it.

## Planned Improvements

Committed follow-ups, to be done in sequence.

1. **Add frontend tests.** The frontend has no tests today, which makes refactoring the effect-heavy panes
   risky — there is nothing to catch a silent regression. Add a test setup (Vitest + React Testing Library is
   the natural fit for Vite) and cover the panes and views that own non-trivial effect/fetch logic. This is
   step 1 specifically so that step 2 can be done safely.

2. **Learn, then fix `react-hooks/set-state-in-effect`.** The `eslint-plugin-react-hooks` 7.1 bump added this
   rule; it is currently downgraded to `warn` in `eslint.config.js`. Three sites trigger it: `views/shared-route.tsx`,
   `pane/departures`, `common/deviation-modal`. First understand *why* synchronous setState
   in an effect causes cascading renders, and which of the three are true positives versus conservative warnings
   (several set state after an `await`, which React considers acceptable). Then fix them deliberately, one at a
   time — ideally after (1) so the changes are covered by tests. Restore the rule to `error` once the sites are
   clean.

---

## Future plans

This project is a learning tool first — the focus is on experimenting with new technologies rather than quickly shipping features. Steps are intentionally small to aid understanding and AI collaboration skills.

I may default to Java-style patterns in TypeScript/React without realising it — feel free to point this out.

FE - means frontend
BE - means backend
ME - Stuff for me to do, remind me if this gets to number 1.

Prefer 125 character wide lines in this file where the format allows it.

Implementation Steps

Work is organised as a short ordered list of goals. A goal is broken into steps only when it is started; steps
are intentionally small to aid understanding and AI collaboration.

When discussing or designing a goal or step, read the relevant source files first before asking clarifying
questions or proposing steps. Design suggestions based on assumptions about the code rather than the actual code
produce steps that may be subtly wrong. If it is unclear which files are relevant, identify and read them before
starting the discussion.

When rewriting a goal, a step or a completed entry, preserve the motivating context — the "why" behind design
choices that are not obvious from the code — as inline notes where a non-obvious constraint or decision was
made. Do not remove existing "why" notes when rewriting. Conversely, remove planning text once it has been
carried out: what is left should be what helps future work, not a record of how the work was scheduled.

## Goals, in order

**2 - FE/BE, Lateness and freshness on the live traffic view.**
**Unblocked on 2026-08-20**, when the anchoring fix was finally checked against platform signs on real
journeys. (Numbered 2 because 1 belongs to a completed goal below.)

Two numbers, deliberately different in kind, and the point is that they answer different questions:

- **Lateness** is a fact about the *network*. Not about catching this train — the countdown already answers
  that, and whether a train arriving in 15 minutes was due 8 minutes ago changes nothing about when to walk
  to the platform. It answers "how is the system doing", and it is predictive: if everything is late now,
  later will be worse. That makes it most valuable **in aggregate**, across a whole route group, rather than
  per vehicle.
- **Freshness** is a fact about *our knowledge*, not about the world. It says how much to trust everything
  else on screen. It exists as a number only because `GtfsPositionAnchors` tracks the moment a position was
  really observed; before that the code assumed every report was current and could not have asked.

### What the journeys of 2026-08-20 established

Four observations from riding line 43. They reshaped the goal more than the offline measurements did.

1. **The countdowns are right.** Schematic times agreed with the platform signs to within about 30 s, SL's
   sign updating sooner. The anchoring fix works, and it works *despite* the drawn positions being visibly
   wrong — which is exactly its design: it freezes the delay rather than inflating it while a position
   repeats. **Anchoring is settled; do not re-litigate it.**
2. **Train positions are quantised by distance, not sampled by time.** The triangle jumps in large steps
   between stations and in smaller, more frequent ones on the approach. A fixed-interval feed on a
   decelerating train would give smaller jumps at the *same* rate — getting both means the report advances
   when the train enters a new track section, and block sections shorten towards a station. This also
   explains `speed` being 0.0 or ~-0.3 noise on every train while it is populated for buses: the train
   position is signalling data, not GPS.
3. **The residual train error is a sawtooth, not staleness.** The countdown runs pessimistic just after a
   departure and corrects downward into the next station, once per segment. Two mechanisms push the same way
   and both decay to zero at the station: `estimateDelay` interpolates scheduled time linearly against
   straight-line distance, ignoring that an accelerating train has used more of its time budget than of its
   distance; and a block-quantised position reported at the block's *start* places the train behind where it
   really is, by an amount proportional to block length.
4. **Buses are as good as they looked.** Continuous live GPS, positions correct. None of the above is about
   them, and per-mode handling follows from that rather than from taste.

Points 2 and 3 are inferred from watching one line and are **untested**. `rt_freshness.py` already walks
consecutive report pairs, so recording jump distance and inter-update interval against distance-to-next-stop
would confirm or kill 2 in a single rush hour.

### Sketch to argue from, not a specification

- **A number for lateness, a visual channel for freshness.** Lateness is a signed magnitude where the sign
  matters and a minute is the meaningful unit; a colour would throw that away. Freshness is ordinal and
  low-precision — trust it / mostly / don't — so it needs no digits and no space of its own.
- **Freshness cannot be "seconds since the position was observed".** That was the plan, with per-mode
  thresholds off the measured medians (2 s buses, 29 s trains). Observation 2 kills it: if updates are
  quantised by distance, a train at line speed mid-section is *legitimately* over a minute old and one on
  the approach is seconds old, with an identically healthy feed. A time threshold would therefore light up
  most trains in the middle of the map and go dark near stations — brightest precisely where nothing is
  wrong, quiet where the data is best. Two ways out, and the first is the recommendation:
  - **Loss of contact only**, thresholded well above the longest plausible block traversal. Rare, and it
    satisfies "show nothing when everything is fine" honestly rather than by luck.
  - **Express it as distance rather than time** — uncertainty is roughly age times line speed, so "this
    triangle is good to ±2 km". It shrinks naturally into the station, which is the true behaviour, and it
    answers the question actually being asked: is the triangle where the train is?
- **Show nothing when everything is fine.** Both indicators should be absent in the normal case rather than
  reassuring, or they become decoration on an already dense schematic.
- **Opacity is already spoken for.** Selecting a vehicle dims the others, so freshness cannot also be
  opacity however well fading suits "we are losing sight of it". Desaturation, or a hollow triangle past a
  threshold, stays orthogonal to the existing dimming.
- **Round to whole minutes and suppress under a minute.** Train timetables are whole minutes and the
  geometry is good to ~20 s, so anything finer is false precision. A trickle of `+0` markers is noise.
- **Negatives are real, at least on buses.** The original note here said trains do not run early and a
  negative delay is usually a coarse match. With a measured source that is only half true: trains bottomed
  out at 0 s, but a bus was observed 109 s early at a timing point, and the metro 18 s. Suppress small
  negatives if they read badly, but do not clamp them away as errors — on a bus the number is correct.
- **An aggregate line for the group is probably the strongest part** — one figure over all vehicles on the
  line answers the curiosity directly, where per-vehicle numbers serve a journey nobody is making. It was
  also the *first* thing the geometry's mid-segment bias would have ruined, which is why sourcing the delay
  from SL rather than fixing the arithmetic was the right order to do this in.

### Work, in order

**0. Establish where the delay should come from. — DONE, 2026-08-20.** The answer is `TripUpdates.pb`,
which exists on our existing realtime key and which this project had spent months asserting did not. The
probe is `publicbackend/scripts/rt_tripupdates.py` and the full finding is under "GTFS-RT TripUpdates Feed"
in the backend `CLAUDE.md`. What matters here:

- **It is an observation feed, not a prediction feed.** Stops already passed carry SL's own measured delay
  to the second; every stop ahead carries `delay = 0` and a raw timetable time. So it supplies the delay
  and nothing else — `GtfsPredictionUtil`'s timetable-plus-offset design survives intact, and feeding its
  forward rows straight through would be *worse* than what is shipped today.
- **It removes the sawtooth by construction**, along with the projection and the 1000 m guard: a platform
  arrival measured by SL is not interpolated from anything, so there is no mid-segment bias for an
  aggregate to inherit. The second hard dependency below is therefore discharged by the source rather than
  by a fix, and "measure at the last passed stop" turns out to be what SL already does.
- **Coverage is good but not total** — 76 of 84 monitored trips had a passed stop to report; the rest had
  only just left their origin. A fallback is genuinely needed, not a formality.
- Cost is one extra fetch per poll cycle: 24 calls/minute against the ~46 the quota sustains.

*The instrument was wrong twice before it was right, which is worth remembering the next time a feed is
probed.* `observed_delay()` first read `stop_updates[0]` — the trip's **origin**, not its latest stop — so
the first delay distribution described how late each train had left an hour earlier. And the change
detector fingerprinted the first three stop_time_updates, which for a vehicle mid-journey are past stops
whose delays are final and never change again; it therefore reported 68% "static" for a feed that was
updating normally. Both were only caught by reading one train's raw stop list against the wall clock.

**The SL departures API is no longer needed for this**, but the observation that made it a candidate should
survive: `Departure` carries both `scheduled` and `expected` (`src/types/sl-responses.ts`) and we have never
used the pair. It remains the natural source if TripUpdates is ever withdrawn, and `GtfsTripMatchUtil`
already joins a departure row to a `trip_id`. Two probe stops at the ends of a focus window cover every
vehicle inside it, within SL's 60-minute horizon.

**1. Make the delay explicit and nullable on the wire. — DONE, 2026-08-21.** `GtfsPredictionUtil.predict`
now returns a `VehiclePrediction(delay, delaySource, stopPredictions)` instead of the stop times alone, and
`LiveVehicle` carries all three plus `observedAt`, the anchored moment from `GtfsPositionAnchors`. On the
wire: `delaySeconds` (nullable), `delaySource`, `observedAt`.

- **A null delay is the whole point.** `estimateDelay` used to return `Duration.ZERO` both for a punctual
  vehicle and for one whose projection exceeded `MAX_MATCH_METRES`; it now returns null for the second, and
  `departuresAhead` applies `Duration.ZERO` in its place so the timetable is still served uncorrected. A
  measured zero and an absent measurement are no longer the same value anywhere — see hard dependency one
  below, which this discharges.
- **`DelaySource` declares only what something produces.** `GEOMETRY` today, `TRIP_UPDATES` for step 2. SL
  departures and a last-passed-stop reworking of the geometry are named in the enum's Javadoc as considered
  and unimplemented, rather than as constants nothing can ever return.
- **`rebase()` in `GtfsRealtimeService` was rebuilt from `toBuilder()`.** It listed each field on a fresh
  builder, so cropping a focused view would have silently dropped every field added here. Cropping must
  change how much is sent and nothing else.
- **`observedAt` cannot be re-derived downstream** — only the anchor map knows a restamped position from a
  fresh one — so it rides on the vehicle even though nothing reads it until step 5.

**2. Fetch `TripUpdates.pb` and read the delay off the last passed stop. — DONE, 2026-08-21.**
`SamtrafikenProvider.fetchTripUpdates()` is polled in the same cycle as the positions and cached with them in
one `RealtimeSnapshot`, so the two views of a vehicle are never a cycle apart. `GtfsPredictionUtil.predict`
prefers the measurement and falls back to the geometry, which is still needed — a vehicle that has only just
left its origin has no passed platform to report. Backend mechanics are under "GTFS-RT TripUpdates Feed" in
the backend `CLAUDE.md`; what belongs here is what the design turns on.

- **The boundary is the stop sequence, never the clock — and this is the whole safety argument.** A row
  ahead of the vehicle sits at its *timetable* time, which for a late vehicle has usually already passed, so
  "the last row timed before now" reads that row's zero and reports the vehicle punctual. It fails exactly
  for the vehicles worth badging. `GtfsPredictionUtil.measuredDelay` therefore takes the segment the geometry
  already computed and asks `GtfsTripUpdate.delayAtOrBefore` for the last row at or before it. The probe
  script's own `observed_delay()` uses the clock and is unsafe here; the application deliberately does not
  follow it.
- **Trains restate the timetable ahead; buses and the metro predict.** Measured 2026-08-21 over monitored
  trips mid-journey: 0 of 15 trains had a real delay on a row ahead, against 7 of 7 buses and 42 of 42 metro
  runs. The earlier "every stop ahead carries `delay = 0`" was a generalisation from one line 43 trip. Those
  forward predictions are **unused and are a genuine improvement still on the table** — SL's own prediction
  for the stop the vehicle is heading to, against our measurement at the stop behind it.
- **No distance guard on the measured delay**, unlike the geometric one. The guard exists because
  interpolating a scheduled time along a chord far from the track is meaningless; asking *which stops have
  been passed* survives a poor projection easily. So the 6% of line 43 where the geometry gives up now gets
  a delay after all, and the worst a bad match can do is serve a measurement a stop or two stale.
- **A vehicle standing at a platform reads the stop before it.** It projects onto the segment it has just
  finished, so its delay is one inter-stop interval stale even though SL has recorded the arrival. Advancing
  to the next stop when a vehicle projects near it was the obvious fix and is wrong: a vehicle *approaching*
  a stop looks identical, and that row is the timetable zero. Pinned by
  `aVehicleStandingAtAPlatformReadsTheStopBeforeIt`.
- **A trip updates failure costs the better number, not the view.** Positions take the poll cycle down with
  them; trip updates return an empty map and every vehicle falls back to the geometry.
- `verifyRealtimeFeed()` now checks both feeds separately, so one being down does not hide the state of the
  other — the design question step 6 asked to settle. The notification itself is still step 6's.

**3. Lateness display — per vehicle, inside the destination pill. — DONE, 2026-08-21.** Two levels and
nothing below the lower one: **3–9 min amber, 10+ min red, 0–2 min no marker at all.** Early running gets no
marker either — buses genuinely do run ahead of the timetable, but a negative number answers a question
nobody watching this view is asking, and it is read against a timetable the user does not know by heart.

The marker is a small badge inside the vehicle's destination pill — `Västerhaninge (4)` — carrying the whole
minutes late as its only text. The colour is the level, the number is the magnitude, and the unit is
implicit because the pill has no room to spell it.

- **The rule lives in `util/lateness.ts`, not in the component.** `latenessMinutes()` decides whether
  anything is shown at all and the badge only draws it, because the pill's `aria-label` has to reach the
  same answer — the same reason `journey-state.ts` owns both the click rule and the grey-text rule.
- **A fallback-sourced delay is not badged at all.** `latenessMinutes` requires
  `delaySource === "TRIP_UPDATES"`. SL's measurement changes only when a vehicle passes a stop, so it is a
  step function that holds for minutes and needs no hysteresis; the geometric estimate's sawtooth would walk
  a vehicle across the threshold once per segment, which reads as a bug. Not badging beats damping.
  **A null `delaySeconds` is likewise not a zero** and shows nothing.
- **Rounded, not truncated**, so the number shown and the threshold that admitted it always agree —
  truncating would let a vehicle 2:50 late pass a 3-minute test and then display "2".
- **`PILL_CLASS` lost its `truncate`, and that is load-bearing.** The pill is capped at
  `max-w-[30%]`/`max-w-[38%]`, so on a phone a long destination is already being clipped, and a badge inside
  that truncating string is the first thing to go — exactly when it has something to say. The button is now
  a flex row: `truncate` sits on a span holding the name, the badge is `shrink-0`. The approaching-count
  pill has no such row and carries `truncate` itself.
- **The `aria-label` spells out the unit** the badge leaves implicit, on both the pill and the triangle. A
  colour on a nested span is all a screen reader would otherwise get.
- **Both badges are ringed, and not in the same colour.** `bg-amber-400` with `ring-amber-950`,
  `bg-red-500` with `ring-white/60`. Settled by looking at them, not by reasoning — every intermediate
  state was put on screen against a temporary mockup that faked both levels on line 117.

  A ring sits *outside* the badge, between it and the SL blue pill, so it has two neighbours to contrast
  with, and no one colour serves both fills. White separates red, which otherwise abuts the blue as two
  saturated mid-darks; on amber the same white laid a pale blue hairline beside a light yellow — a third hue
  and no definition, which is what it was seen to do. A dark ring does the reverse, and would vanish into
  the blue if it were used on red. **Ringing only red was tried and rejected**: it read as two different
  components rather than as two states of one. `ring-amber-950` is the badge's own text colour;
  `ring-amber-900` was the softer version and lost.
- The lighter reds considered as alternatives all read as *less* urgent than the amber they escalate from,
  which inverts the levels — the argument for a saturated red plus a ring rather than a paler one.
- A dimmed vehicle loses its pill, so no other vehicle's lateness is visible while one is selected.
  Consistent with the existing rule and accepted, but it does mean the line cannot be scanned for lateness
  and read for times at the same time.
- **The thresholds are display constants**, module-level in `util/lateness.ts` — not user settings and not a
  column, per the open question above. They are one weekday-morning snapshot and the app is the feedback
  loop: if 3 minutes marks every train on the line, that is obvious within a day of looking.

The aggregate line is still unspecified and independent of the badge: "+3 min i snitt (5 av 7 fordon)",
stating its sample so a partial one is visible rather than implied. It can follow.

**4. An info modal for the schematic. — DONE, 2026-08-21.** An `(i)` button in the footer row of
`views/live-traffic.tsx`, left of `Tillbaka till startsidan`, opening a `ModalDialog` titled "Om vyn": two
`Legend` blocks — `Fordon` and `Linjen` — and an `Att tänka på` block of prose.

- **`Legend` moved to `components/common/legend/`.** It was in `pane/departures/` and already generic, and
  the live view importing it across panes would have been the wrong dependency. **Three** call sites, not
  one — the deviations pane imported it too, which only surfaced at the type-check. Both panes keep their
  own `legend-data.tsx`; the live view has its own beside the graph.
- **The rows render the real components.** `LatenessBadge` and a new `VehicleTriangle` are drawn directly,
  and the pill, countdown and favourite-name classes are imported from the graph rather than restated. That
  needed `PILL_CLASS` split into `PILL_SHAPE_CLASS` plus its positioning, since a legend row cannot carry
  `absolute -translate-y-1/2`.
- **Exported constants, not exported functions.** `react-refresh/only-export-components` is configured with
  `allowConstantExport`, so a component module may export a constant but not a helper — which is why
  `stopNameEmphasis` stayed private and `STOP_NAME_FAVOURITE_CLASS` came out of it.
- **The caveats sit collapsed behind a `Detaljer` chevron**, a Headless UI `Disclosure`. The symbols answer
  "what am I looking at" and belong open; the details answer "how far should I trust this" and are read
  once, but open they are most of the modal. The chevron rotates via `group-data-open:` — which needs the
  `group` class on the `DisclosureButton`, not on any wrapper.
- **The caveats are the point, and they are prose rather than legend rows.** Five of them, in the order
  they are most likely to mislead: the stops are not to scale, so screen distance and apparent speed mean
  nothing; the times are the timetable corrected by a measured delay rather than SL's own predictions; the
  delay steps when a vehicle reaches a stop rather than updating continuously; nothing is badged under 3
  minutes or for early running; and a drawn position can lag the true one, markedly on the trains — so when
  the triangle and the countdown disagree, the countdown is the one to trust. That last is what otherwise
  makes someone distrust the whole view the first time they notice it unaided.
- `scrollable` on the dialog, since the caveats do not fit a phone screen.
- Revisit when freshness lands — that step adds a visual channel this modal will then be the only
  explanation of.

**5. Freshness**, as redefined above.

**6. Notify when the realtime feed check fails.** Independent of the chain above and doable at any point,
but best done alongside step 2, which is already in `SamtrafikenProvider`.

`GtfsPipelineService.verifyRealtimeFeed()` catches a failed check, logs at ERROR and swallows it, so the
realtime feed going away is **silent** — the first sign is live traffic quietly empty, or someone reading
the log. The static feed has no such gap: its failure aborts the pipeline and fires
`PushoverProvider.sendGtfsPipelineErrorNotification`. The asymmetry is backwards from where the risk is,
since the static key is loud precisely because 50 calls a month exhausts instantly, while the realtime key
is the one carrying the upgraded quota.

- **Notify from inside the existing catch; do not rethrow.** The swallow is correct and the Javadoc says
  why — the static pipeline has already succeeded by that point and a realtime outage is no reason to call
  it into question. The bug is only that nothing is *said*. `sendNotification` swallows its own failures
  too, so a call there cannot turn a logged problem into a thrown one.
- **It fires on every restart, not once a day.** `runPipeline()` calls `verifyRealtimeFeed()`
  unconditionally, past the per-date download guard, and runs on `ApplicationReadyEvent` as well as the
  05:00 cron. So restarting three times while investigating an outage sends three notifications. Acceptable
  as it stands — production is a manually started foreground process and restarts are rare — but it is a
  choice, and the alternative is to notify only from the scheduled run.
- **Name the feed in the message.** After step 2 there are two realtime fetches on two URLs, and
  "realtime feed failed" stops being enough to act on. A new `sendGtfsRealtimeErrorNotification(feed,
  message)` rather than reusing the pipeline-error method, which is about phases and would misreport this
  as a pipeline failure when the pipeline in fact succeeded.
- Whether the check should cover TripUpdates as well as VehiclePositions is part of step 2's design, not
  this one — but the two questions want answering together.

**Hard dependency one — discharged by step 1.** `estimateDelay` returned `Duration.ZERO` both for a vehicle
that was genuinely on time and for one whose projection exceeded `MAX_MATCH_METRES` and fell back to the raw
timetable, and that was invisible on the wire. An aggregate built over those zeros would have read as a
punctual network — confidently wrong, which is worse than absent — and line 43 hits the guard on 6% of its
route (Bålsta–Bro–Kungsängen–Kallhäll, worst 1220 m), so it is not rare. The rule it leaves behind: **never
count a null delay as a zero**, in an average, a threshold or a badge.

**Hard dependency two — discharged by step 0 rather than fixed.** Kept because the reasoning still governs
any fallback path, which is still the geometry: the sawtooth of observation 3 does not average away.
At any instant **most vehicles are mid-segment**, where the bias is largest and always in the same
direction, so a geometry-sourced aggregate would read the network as systematically later than it is. That
is the same failure mode as the zeros arriving by a second route. Either fix the bias or source the delay
elsewhere before computing any aggregate; per-vehicle display survives better, since 30–60 s mostly rounds
away under a 3–5 min threshold — which is exactly where hysteresis stops being optional.

*This was going to be fixed by measuring delay at the last passed stop instead of interpolating — no speed
model, no block model, no straight-line approximation.* That turned out to be exactly what SL already
publishes, measured at the platform rather than inferred from a position, so the fix arrived as a data
source. Worth keeping in mind for the geometry fallback, where it is still the better arithmetic.

*Open questions, to settle before building. The lateness ones are a guess to be tested by use — the app is
the feedback loop.*

- **What counts as late? — bounded, 2026-08-20, one weekday-morning snapshot.** Medians are small (TRAIN
  27 s, BUS 22 s, METRO 19 s) and the tails are what matter: TRAIN p90 245 s, BUS p90 146 s, METRO p90 67 s.
  At a **3 min** threshold, 15% of trains and 7% of buses are marked and no metro is; at 5 min, nothing at
  all is. So 3 min is the candidate — visible without painting the line — and 5 min is too high to say
  anything. Small samples (n = 13–43 per mode), so re-run `rt_tripupdates.py` across a few days before
  freezing it. The metro barely moves at all, which is the real argument for per-mode thresholds here.
- **Using the threshold tests it faster than measuring it.** If 3 min marks every train on the line, that is
  obvious within a day of looking at the schematic — and it is a display constant, not a schema, so getting
  it wrong is cheap and reversible. That is the argument for shipping a measured guess rather than building
  something to derive it.
- **Absolute minutes, or relative to headway?** 4 min late on a metro running every 3 min barely registers;
  the same on a 15-minute bus is most of a headway. Absolute matches the stated interest — network health,
  comparable across modes. Headway-relative is the better model of impact, and the more useful one to a
  friend catching the 117. They give different numbers, so pick deliberately.
- **Per vehicle type?** Yes for freshness, but no longer because the medians differ — because the *shape* of
  the feed differs, quantised by distance for trains and by time for buses. Less obvious for lateness, where
  the underlying question is whether "late" means the same thing on a commuter train and a suburban bus.
- **Where do the thresholds live?** Recommendation: **not user settings**, at least at first — three modes
  times two thresholds is six knobs nobody tunes twice, and it drags in a dialog, a column and a migration.
  Ship measured defaults and let the moments you wish they were different be the evidence. If they must
  vary, `gtfs_monitored_route` is the natural home rather than `user_settings`: it is already the per-group
  source of truth, already carries per-group display config (`focus_start`, `focus_end`, `only_focused`)
  with a startup consistency check, and gives per-line rather than merely per-mode granularity. How late a
  117 typically runs is a property of the line, not an opinion of the person looking at it.
- **Hysteresis is not optional.** Any threshold over a live value flickers on and off every 8-second poll
  for a vehicle sitting near it. Show at 3, stop showing at 2 — or it reads as a bug. Rounding to whole
  minutes hides some of this but not at the boundary, and the sawtooth walks a train across the boundary
  once per segment. Cheap now, expensive once the display logic has grown.
- **Static thresholds or adaptive?** Recommendation: measured constants, documented with the date and the
  script that produced them. Self-calibrating thresholds sound better than they are — the first time
  someone asks "why is that one amber" the answer should be readable, not a rolling distribution.
- **Does the aggregate need history to be worth anything? — no, and say what it is instead.** "How it will
  look later if everything is late now" is inherently temporal, and a single instantaneous median is only a
  proxy for it. Ship the proxy: the figure means "how the line is doing right now", not a forecast, and the
  wording on screen should not imply otherwise. Storing a history to do better was goal I, which is retired.

**I - BE, Continuous statistics gathering for a baseline. Decided against, 2026-08-20. Do not build this.**
A scheduled job sampling the realtime feed into delay and freshness distributions, so the thresholds goal 2
needs would be measurements rather than guesses.

Rejected because `rt_tripupdates.py` answers the same question in a single request, against SL's own
measured platform delays rather than anything reconstructed here, and because a threshold that turns out
wrong is a display constant — cheap and reversible. Set against that: a table, a Liquibase changeset, a
scheduled job, a retention policy, and a standing exception to "nothing polls when nobody is watching", all
to choose two numbers. Freshness stopped needing a distribution at all once observation 2 above turned it
into a loss-of-contact check.

What is genuinely lost is the trend over time, and the ability to ask "what fraction were over X" after the
fact. Neither is needed to draw a marker on a triangle. If a trend is ever wanted as a feature in its own
right, that is a new goal — not a revival of this one as plumbing for goal 2.

**3 - FE/BE, Bus tracking with push notification.** The most personally useful of these.
A schematic of bus 117 — which now exists — where the user marks a specific bus as the one they intend to catch,
and the backend sends a push notification when it passes a designated trigger stop. The use case is knowing when
to leave for the stop, six minutes' walk away.
- Everything needed is already in place: `vehicleId` and `tripId` are in the response, stop sequences are in the
  dataset, and Pushover is integrated for error notifications. This is additive rather than blocked.
- The one design question: a tracked bus has to survive the backend forgetting it. The poll loop shuts down five
  minutes after the last request, so a "notify me" registration must outlive it and drive its own polling.

**4 - FE, Journey planner route map.**
Show the routes suggested by the route planner pane on a map — the whole journey and each individual leg. The
coordinates are already in the journey planner API response, so no GTFS realtime data is involved. Choosing and
integrating a map library (Leaflet or MapLibre) is part of this goal; the frontend has none today.
- Unlike the schematic, this one genuinely needs a map. It also touches no GTFS data at all, so it is the one
  goal here that depends on nothing else in this file.

---

## Completed

The design notes worth keeping from these live in the GTFS chapter above. The rest is in the code.

- **1 — FE/BE, Searching A → B.** The routes pane names both ends of the journey and searches on an explicit
  `Sök`; the design notes are in "The routes pane query form" above. Sharing such a route needed no work of its
  own: a shared journey is the whole `Journey` object serialised and `SharedRouteView` renders it through the
  same `SldJourney` component, so a stop-to-stop trip round-trips exactly as a `Härifrån` one does.
  - Incidental benefit: a journey planned from a named stop no longer embeds the sharer's GPS position in the
    publicly readable `shared_route` payload.
- **A/B — BE, GTFS pipeline and in-memory dataset.** Nightly download → unzip → parse → rebuild dataset →
  verify realtime feed. Five DB tables on natural GTFS keys; transaction design and the
  `entityManager.detach(entry)` lock-avoidance pattern are in the `GtfsParseService` class Javadoc.
- **C — BE/FE, Live traffic view.** `/live-traffic`: a schematic of the selected route group with live vehicles
  on it, polled every 8 seconds.
- **D — BE/FE, Favourite stops.** Up to 10 stops per user, marked in the settings dialog, rendered bold on the
  schematic.
- **F — BE/FE, Vehicle selection and arrival times.** Click a vehicle on the schematic: the others dim and
  every stop ahead of it gets a countdown on its leader dash. A departure row for a monitored line opens the
  view on that line. Design notes are in "Vehicle selection and stop times" and "Predicted times" above; the
  one thing to remember without reading them is that **the times are the timetable corrected by a delay,
  because nothing upstream publishes a predicted time.** Where that delay comes from changed under goal 2
  and the correction design did not.
- **G — BE/FE, Resolve a departure row to a specific vehicle.** Clicking an en-route departure opens the live
  view with that vehicle selected, matched on content rather than id via
  `GET /api/protected/gtfs/resolve-trip`. Design notes are in "Resolving a departure row to a vehicle" above;
  the two things to remember without reading them are that **`stop_area.id` converts straight to a GTFS
  parent station id** — the goal was written assuming no id bridge existed, and that turned out to be true
  only of the *site* id — and that **rows that are not moving are not clickable**, because a planned
  departure has no vehicle in the realtime feed to point at.

- **H — FE/BE, About dialog.** "Om appen" in the nav menu opens a modal with the application name, the
  running backend version from `GET /api/public/version`, and the same contact address the GDPR page
  publishes. The version endpoint is public and reads `BuildProperties`, reporting `"unknown"` when the app
  runs from a build without `build-info` — the same optional-bean handling the terminal dashboard's
  `VersionItem` uses.

- **E — BE/infra, Backend moved from Render to the home Mac Mini (August 2026).** `sl.tarnvik.com` now talks to
  `api2.tarnvik.com`; the application code was unchanged, only where it runs. Render and Supabase are gone and
  there is no rollback target. Live traffic works in production for the first time — Render's 512 MB cap was
  why it did not. The deployment itself is documented in `publicbackend`'s `CLAUDE.md`.

  Two lessons that outlived the move, because both are reusable:
  - **A parked deployment is not an idle one.** Render kept downloading `sl.zip` daily to the very end: the
    profile gate that suppressed the in-memory dataset sat inside `rebuildDataset()` rather than around the
    download, and the per-date guard is a DB row, so two backends never coordinated — roughly 62 calls against
    a 50-calls-per-month quota. Gate the *work*, not where the result is stored.
  - **Rollback insurance decays on its own.** Once the old OAuth redirect URI was dropped and the old database
    went a day stale, "roll back to Render" was no longer one commit and would have discarded everything since
    cutover. Decide when the insurance stops existing rather than assuming it still does.

---

## Issues

No current issues.
