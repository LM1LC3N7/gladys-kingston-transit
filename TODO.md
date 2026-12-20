# TODO

## Decisions

- **Version 0.1.0** set by hand in package.json, the lock, the manifest and
  `docker_image` (first release; the Release workflow takes over after). No
  test pins it (`test/hygiene.test.js` and `test/release.test.js` only check
  that the four agree); the User-Agent reads `package.json`.
- **Base**: gladys-london-transit (published at lot 31, 0.1.2), sister of
  gladys-hamilton-transit and gladys-mississauga-transit (the neighbours named
  by the lot), copied whole: `src/app.js` tested outside `index.js`,
  `src/devices/outage.js` (outage visible after 3 failed reads or 5 minutes),
  empty / headerless / stale / future alerts never "Normal", growing pause
  per source after 429/5xx (`Retry-After` read on both), bounded bodies,
  monotonic clock, category `transport`, 30 s floor, stop alerts as notices.
  Only `src/network.js`, `gtfs/`, the texts, the tests' landmarks and the
  additions below differ. The template's dead code (camera, light, plug,
  motion sensor, switch, weather station, scenes, widgets, weather) is gone.
- **Access and terms re-checked 2026-12-20**: the Open Data Kingston DCAT
  catalogue (`opendatakingston.cityofkingston.ca/data.json`) lists "Kingston
  Transit Trip Updates / Service Alerts / Vehicle Positions
  (GTFS-realtime)", each pointing at `api.cityofkingston.ca/gtfs-realtime/…`
  and at the **City of Kingston Open Data Licence 1.0** (PDF read in full,
  based on OGL-Ontario 1.0): worldwide, royalty-free, perpetual,
  non-exclusive; copy, modify, publish, adapt, distribute, commercial use
  included; attribution required ("Contains information licensed under the
  Open Data Licence – City of Kingston." and, where possible, a link);
  exempted: personal information, third-party rights, **the names, crests,
  logos and other official symbols of the City**; no suggestion of official
  status or endorsement; "as is"; Ontario law. Each dataset adds a
  disclaimer (no responsibility for inaccurate or inconsistent data), quoted
  in the docs. The three feeds answered 200 without key, account or form.
- **Static GTFS not in the catalogue**: `api.cityofkingston.ca/gtfs/gtfs.zip`
  is not listed in Open Data Kingston (searched "gtfs", "transit", "bus",
  "schedule" in the DCAT catalogue on 2026-12-20); it is the City's own
  archive on the same server as the licensed real-time feeds, and the
  Mobility Database lists it with them (mdb-733, active). Read as covered by
  the same City licence; the table keeps only facts (stop numbers, names,
  positions, route numbers) and names its source and licence in
  `gtfs/*.json`. Open question for Louis below.
- **Attribution** (licence clause 4): the statement and the licence link in
  README.md, docs/en.md, docs/fr.md, THIRD_PARTY_NOTICES.md, the manifest
  links, `gtfs/*.json` and the "Connected" status line
  (`NETWORK.attribution`, the data being on display). A test checks the
  status line.
- **No logo, cover without logo**: the licence excludes the names, crests,
  logos and official symbols of the City; the cover is the generated bus card
  of the sisters in colours of its own (plum and lime). Trademark notice
  ("Kingston Transit is a name and mark of the Corporation of the City of
  Kingston; unofficial, not affiliated nor endorsed") in README, docs/en.md,
  docs/fr.md and THIRD_PARTY_NOTICES.md.
- **Name** "Kingston Ontario Transit" in the store (24 characters): the city,
  never the brand, and tells it apart from Kingston (Jamaica) and Kingston
  upon Thames. No displayed name carries "Kingston Transit": device prefix
  "Kingston – ", `NETWORK.operator` "Kingston", manifest, widgets and labels
  in "Kingston" (a test forbids the brand in the manifest, the network texts
  and the code). "Kingston Transit" stays only in the trademark notice and
  the docs. Repository name `gladys-kingston-transit` kept (decision of the
  lot).
- **Stop codes**: Kingston publishes no `stop_code`; the `stop_id` is the
  number of the signs and of the City's alerts, hence `NETWORK.gtfs.stopCode`
  (shared hook, default `stop_code`). Five characters, typed without the
  leading zeros (`stopCodeDigits: 5`; an exact code first: "445" and
  "00445" are two stops), in any case ("s02077"). The bus garage is left out.
- **Shared names**: 193 stop names belong to several stops (both sides of a
  street, eight bays at Cataraqui Centre). A device named from the table then
  ends with " · <code>" (`nameIsShared`); the suggestions already told their
  labels apart the same way.
- **Lines device** "Kingston – Express": the eight Express routes, ids `501`,
  `502`, `601`, `602`, `701`, `702`, `801`, `802` (forever; route_id equals
  the short name; one route per direction as the GTFS has them). Named "501
  Express"… without the corridor (the long names are "Express - Cataraqui
  Centre - Downtown" for both 501 and 502).
- **Alerts**: the protobuf `alerts.pb` (fresh: same header as the
  TripUpdates). Kingston alerts have no title: the description is the
  message, flattened to one line, cut to 2,000 characters before any regex
  and to 500 at a word. A stop closure without any text (effect NO_SERVICE)
  gets "Stops not served: <up to 5 numbers>…" in English and French; any
  other alert without text stays without message. Stop alerts are notices
  (`stopAlertsAsNotices`), never disruptions.
- **Rhythm**: departures every 60 s by default (floor 30 s), lines every
  120 s; the feeds are rebuilt every 12 to 18 s.
- **Landmarks** (tests, docs): Brock / Regent 00345, Cataraqui Centre S02077
  (501 Express) / S02078 / S02079, Union / Beverley 00436 (the test house,
  near Queen's University). The routes the tests make call there are
  synthetic.
- **Tests**: no real response is committed; fixtures are synthetic
  (`test/helpers/gtfsRealtimeEncoder.js` encodes the alerts as protobuf).
  The live feeds and the static GTFS were read from the VM (results in
  CLAUDE.md "Data sources").
- **Workflows**: the template's `.github/` is kept as created; nothing
  changed by hand.
- **Dockerfile**: the neighbour's (copies `gtfs/`, `LICENSE` and
  `THIRD_PARTY_NOTICES.md`).
- **No `keywords`** in the manifest; `countries: ["CA"]` with
  `gladys_version: ">=5.3.0"`; category `transport`.

## Open questions for Louis

- The static GTFS (`api.cityofkingston.ca/gtfs/gtfs.zip`) is not itself
  listed in Open Data Kingston: read as under the City licence of its
  real-time siblings (same server, same operator). If in doubt, the City's
  open data contact can confirm before the first release.

## Next

- Mutants: run `node scripts/mutants.mjs` after any change of a guard (list
  in `scripts/mutants.json`: London's, minus its generic-title, stop-number
  and plain-HTTP ones, plus the Kingston ones: closure text, stop_id as
  code, padding, case, shared names, garage, attribution, HTTPS).
- Check a route-wide Kingston alert with a disrupting effect (NO_SERVICE,
  REDUCED_SERVICE) when one comes: none on 2026-12-20.
- Check in the daytime that every route is in the TripUpdates (only 12 of 26
  routes ran at 23:30 local on 2026-12-19).
