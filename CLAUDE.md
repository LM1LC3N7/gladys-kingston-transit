# CLAUDE.md

Guidance for Claude Code (and any other contributor) working in this repository.

## What this project is

An **external Gladys Assistant integration** for the buses of Kingston
(Ontario), run by the City of Kingston (Kingston Transit). It runs as a Docker
container next to a Gladys instance, talks to Gladys through the official SDK
(`@gladysassistant/integration-sdk`, v0.16), and publishes **read-only**
devices: one per watched stop, one for the status of the eight Express routes
(501, 502, 601, 602, 701, 702, 801, 802).

Unofficial: not affiliated with nor endorsed by the City of Kingston or
Kingston Transit. Data: the City's static GTFS (shipped as a stop table in
`gtfs/`), its GTFS-Realtime TripUpdates and service alerts (keyless), under
the City of Kingston Open Data Licence 1.0, and Transitous (directions, stop
descriptions). **No key anywhere. No logo, and no displayed name carries
"Kingston Transit"** (the licence grants no right to the City's names,
crests, logos or official symbols; see TODO.md "Decisions"). The attribution
statement ("Contains information licensed under the Open Data Licence – City
of Kingston") is in the docs, the README, THIRD_PARTY_NOTICES.md, the
manifest links and the status line whenever a created device shows data
(`NETWORK.attribution`; review r1, I1).

**Inactive shared code.** Kingston has no docked bike share in the open data
(`NETWORK.bike` is null): `src/api/bikes.js` and `src/devices/bikeStation.js`
stay, unused, to keep the code identical to the sister repositories, and so
do the `stopFeed` and `lineAlerts` paths of the TTC, the `scheduleOnly`
timetable path and the `tidyHeadsign` hook of MiWay (London's JSON alerts
decoder is gone: Kingston serves the protobuf). `NETWORK.realtime.keyless`
hides every key setting, button and message.

**Design goal: usable by somebody who is not technical.** Nothing to type to
start: the house location (`location: true`) gives the suggested stops, there
is no key, and the connection status line (`src/status.js`) says what to do
next. Keep it that way: every new setting needs a default that works, and
every failure a message that says what to do.

**Sister integrations.** `gladys-translink`, `gladys-octranspo`,
`gladys-rtc-quebec`, `gladys-ttc`, `gladys-calgary-transit`,
`gladys-edmonton-transit`, `gladys-york-region-transit`,
`gladys-mississauga-transit`, `gladys-hamilton-transit`,
`gladys-london-transit` (the base of this one) and this one share this code
base, derived from `gladys-stm` (Montréal). Everything that names the network
lives in `src/network.js`, its data in `gtfs/`, its texts in the manifest and
the docs. Added here, for the sisters too: `NETWORK.gtfs.stopCode` (a GTFS
without `stop_code`: the code riders type is the `stop_id`), a code looked up
in upper case too ("s02077"), `nameIsShared` in `src/api/stops.js` (a name
two stops share: the device name carries the code), `NETWORK.attribution`
(the licence statement in the status line), and `closedStopsText` in
`src/network.js` (a stop closure without any text names its stops).

## Commands

```bash
npm ci
npm test               # node --test --test-timeout=60000, no network access
npm run lint           # eslint
npm run format         # prettier --write .
npm run format:check   # what CI checks
npm run update-stops   # regenerate gtfs/ from the City's static GTFS (network)
node scripts/mutants.mjs   # mutants of scripts/mutants.json: each must fail the suite
npx github:GladysAssistant/integration-store .   # store admission checks
```

Run `npm test`, `npm run lint` and `npm run format:check` before every commit:
CI (`.github/workflows/ci.yml`) runs the three. The CI minutes are counted:
batch the pushes (one push a day at most, unless asked otherwise).

## Layout

```
index.js                      builds the SDK object, starts src/app.js
src/app.js                    SDK wiring: handlers, lifecycle, status (tested on a fake Gladys)
src/network.js                the network: operator, feeds, key, lines, bike share
src/config.js                 defaults, type coercion, watch-list mini-syntax, request estimate
src/configLoader.js           getConfig() on `connected`, tried again until it answers
src/api/http.js               fetch with timeout, User-Agent, pause per source (/data), bounded bodies
src/api/stops.js              the stop table (gtfs/): code → stop_ids, search, nearby, route labels
src/api/gtfsRealtime.js       minimal GTFS-Realtime decoder (watched stops only; alerts)
src/api/realtime.js           operator feeds (key or open): departures, feed caches, errors
src/api/lines.js              line status from the service alerts (GTFS-RT or translated JSON)
src/api/bikes.js              bike share GBFS client, per-cycle cache, station search
src/api/transitous.js         Transitous: departures of a stop code, descriptions
src/status.js                 the connection status line: what the user must do next
src/devices/index.js          device registry (typed + suggested + created) + manifest actions
src/devices/suggestions.js    the stops and bike stations closest to the house
src/devices/stop.js           one device per watched stop
src/devices/lineStatus.js     the line status device
src/devices/bikeStation.js    one device per watched bike station
src/devices/pollSchedule.js   drops the poll ticks inside the configured interval
src/devices/stateCache.js     drops the states that did not move since the last read
src/devices/publish.js        publishes only to the features the created device has
src/devices/readings.js       last reading per device, shared with the widgets
src/devices/refreshLoop.js    the container's own ticker over the created devices
src/devices/outage.js         3 failed reads and 3 min: unknown states, status line
src/scenes/triggers.js        scene events, computed between two polls of a device
src/scenes/actions.js         scene actions: a fresh read handed to the scene
src/widgets/index.js          dashboard widgets
scripts/update-stops.mjs      generates gtfs/ from the static GTFS (ZIP + CSV, no dependency)
gtfs/                         the stop table, shipped with the image
test/                         node:test suites; helpers: fake SDK, fetch stub, GTFS-RT encoder, fixtures
docs/en.md, docs/fr.md        user documentation (re-hosted by Gladys)
gladys-assistant-integration.json   the store manifest
```

Keep the separation: `index.js` holds no transit logic, `src/api/` only reads
the sources, `src/devices/` only turns a reading into features, `src/scenes/`
and `src/widgets/` only turn a blueprint's `read` into events, outputs and
cards.

## Data sources: what is known and how

- **Static GTFS**: `https://api.cityofkingston.ca/gtfs/gtfs.zip` (3.4 MB,
  Mobility Database mdb-733; not listed in the Open Data Kingston catalogue,
  same server as the real-time feeds, see TODO.md). Checked on the GTFS of
  2026-12-17 (feed_info "1/20261217 10:29:58", valid 2026-12-16 to
  2027-12-17, published by Consat Telematics): 793 stops, **no
  `stop_code`**, no `parent_station`, no `location_type`. The `stop_id` is
  the number of the signs and of the City's alerts ("Stop 00283 Division /
  York"): 685 of 5 digits, 99 of an "S" + 5 digits ("S02077", a distinct
  stop: "S09046" is not "09046"), 9 of 3 or 4 digits (old stops; "445"
  and "00445" are two stops). The bus garage ("KT Garage - 1181", 1154) is
  left out (`keepStop`). Names are mixed case ("Princess / Parkway"); 193
  names are shared by several stops (both sides of a street, the eight bays
  of Cataraqui Centre): the device name then ends with " · <code>".
- **Routes**: `route_id` equals the short name ("1", "19A", "501", "N1").
  The Express routes are 501/502, 601/602, 701/702, 801/802 (one route per
  direction, long names "Express - …").
- **Real time**: `https://api.cityofkingston.ca/gtfs-realtime/tripupdates.pb`,
  keyless, HTTPS, `Content-Type: application/x-protobuf`, no Last-Modified
  nor ETag, header rebuilt every few seconds (steps of 6 to 12 s seen,
  2026-12-20). Same stop_ids, trip_ids and route_ids as the static GTFS
  (2026-12-20 at 04:33 UTC: 24 trips, 556 stop time updates, 203 of 203
  stop_ids in the table). `vehicleupdates.pb` exists, unused.
- **Line status**: `https://api.cityofkingston.ca/gtfs-realtime/alerts.pb`,
  same header timestamp as the TripUpdates. 13 alerts on 2026-12-20: **no
  `header_text`**, the news in `description_text` (no language, paragraphs
  in CR LF); route-wide alerts (route without stop: 501, 502, effect
  OTHER_EFFECT), route + stop alerts (detours: the stops not served), and
  long-running stop closures (effect NO_SERVICE, open-ended, a route and a
  stop per informed entity, **no text at all**: `closedStopsText` writes
  "Stops not served: 00283, S00399"). `stopAlertsAsNotices`: a stop alert
  is a notice of its route, never a disruption.
- **The decoder** (`src/api/gtfsRealtime.js`) is the sisters' one,
  cross-checked against `gtfs-realtime-bindings` 2.2.0. Re-run such a check
  if you touch the wire-format code.
- **Transitous**: ids are `ca-on-Kingston-Transit_<stop_id>`
  (`ca-on-Kingston-Transit_S02077`), Kingston real time included
  (`realTime: true`); its `stoptimes` of a terminal answers for the nearby
  bays too (filtered by stop_id). Usage policy: open-source non-commercial,
  User-Agent with a contact, stay light — keep the caches.
- **Politeness** (`src/api/http.js`): every request names the integration;
  a 429, a 5xx or no answer pauses that source (origin + path) for 1 minute
  doubling to 6 hours, never shorter than `Retry-After` (capped at 6 h);
  pauses run on the monotonic clock and are saved in `/data/pauses.json`
  dated on the wall clock; bodies are read up to 8 MB (errors 64 KB).
- Requests in flight together that fail together are one failure
  (`failuresInARow`: only a request sent after the last failure adds to the
  count); a good answer already on its way keeps the pause and puts the count back
  to one.
- "Departure approaching" fires once per passage (`passage` of a departure: its
  trip and its call at the stop) and threshold; the thresholds fired survive
  a long outage (5 min) and a configuration change (`forgetSceneReading`), not a
  restart.

## Conventions

- ES modules, Node >= 22, no runtime dependency besides the SDK. Do not add
  one without a strong reason (the 256 MB sandbox is why the GTFS-RT decoder is
  hand-written).
- Prettier decides formatting; ESLint decides the rest.
- Comments explain **why**, in full sentences, in English.
- Every user-visible string in the manifest, actions and widgets is bilingual
  (`{ en, fr }`); text features follow the `language` setting.
- **External ids, feature keys, manifest keys are forever**: Gladys keys the
  devices, their history, the scenes and the dashboards on them. The line ids
  of `src/network.js` (`501`, `502`, `601`, `602`, `701`, `702`, `801`,
  `802`) are feature keys.
- **Features follow the core model.** Every feature has a numeric `min` and
  `max` (0/0 for text, `src/devices/featureRange.js`), `read_only` and
  `has_feedback`: Gladys answers HTTP 422 otherwise
  (`test/helpers/coreFeature.js` checks every device kind). Every device
  carries `poll_frequency` and `should_poll: true`: Gladys 5.3 polls them,
  and `src/devices/refreshLoop.js` covers the devices created before.
- **Created devices** are rebuilt from their params (`stop_code`, `routes`,
  `station_id`): never rename those params.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json` / the manifest, nor the `docker_image` tag, by hand.
- **Changelog**: every user-visible change adds a line under
  `## [Unreleased]` in `CHANGELOG.md`.
- **Never commit a personal stop**: use network landmarks in examples and
  tests (Brock / Regent 00345, Cataraqui Centre S02077 / S02078 / S02079 with
  the 501 Express, Union / Beverley 00436 near Queen's University, the test
  house).
- Tests never touch the network: `test/helpers/stubFetch.js` routes `fetch`.
  They do read the real `gtfs/` table: a regeneration that drops a landmark
  shows there.

## Roadmap ideas

- Vehicle positions (`gtfs-realtime/vehicleupdates.pb`), if a "where is my
  bus" feature is wanted.
- Stop names with the street side ("Division / York (north side)") if the
  City publishes it in the GTFS, instead of the code after shared names.
- Ask the Transitous team for an explicit OK before the integration gets many
  users (their policy asks to be contacted for heavy use).
- Screenshots in the user documentation.
