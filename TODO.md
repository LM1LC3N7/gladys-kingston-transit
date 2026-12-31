# TODO

## Decisions

- **Outage** (2026-12-31, from gladys-edmonton-transit): 3 failed reads in a row
  and 170 s since the first; the approaches are forgotten after 5 min of
  failures. The pauses of `src/api/http.js` (1, 2, 4… min after a 429 or a 5xx)
  make a failure of 4 min last about 7 min here: some thresholds are still lost
  then. `lastKnownLines` is not needed here: alerts too old are a failed read,
  never an unknown line.
- **Version 0.1.0** set by hand in package.json, the lock, the manifest and
  `docker_image` (first release; the Release workflow takes over after). No
  test pins it (`test/hygiene.test.js` and `test/release.test.js` only check
  that the four agree); the User-Agent reads `package.json`.
- **Base**: gladys-london-transit (published at lot 31, 0.1.2), sister of
  gladys-hamilton-transit and gladys-mississauga-transit (the neighbours named
  by the lot), copied whole: `src/app.js` tested outside `index.js`,
  `src/devices/outage.js` (outage),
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
  links, `gtfs/*.json` and the status line whenever a created device shows
  data (`NETWORK.attribution`): "Connected", but also "Ready: … to add" once
  one device is created, and a partial outage (review r1, I1). Not when
  nothing is created, nor when every device is in outage (nothing shown).
  Tests: "1 created out of 3 discovered", "1 device in outage out of 2".
- **No logo, cover without logo**: the licence excludes the names, crests,
  logos and official symbols of the City; the cover is the generated bus card
  of the sisters in colours of its own (plum and lime). Trademark notice
  ("Kingston Transit is a name and mark of the Corporation of the City of
  Kingston; unofficial, not affiliated nor endorsed") in README, docs/en.md,
  docs/fr.md and THIRD_PARTY_NOTICES.md. Review r1, M5: no trademark line
  could be read at the source (kingstontransit.ca shows only "© 2026
  Kingston Transit", the City site and the licence none naming Kingston
  Transit, 2026-12-20), so the notice says "Kingston Transit and the names
  of the City of Kingston are marks of their owner" ("marques de leur
  titulaire"), never "a mark of the City".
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
  120 s; the feeds are rebuilt every few seconds (steps of 6 to 12 s seen).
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

- **Review r1 (2026-12-20)**:
  - I2: the docs no longer say the static GTFS is listed on Open Data
    Kingston: the real time and the alerts are listed there under the
    licence; the stop list comes from the static GTFS on the same server,
    not in the catalogue, read under the same City licence (as Transitous),
    which the City's open data service can confirm (docs en/fr, README).
    The question stays open below.
  - M1: an alerts header more than 10 minutes old (or more than 5 minutes in
    the future) is a failed read (`StaleFeedError`, a `RealtimeApiError`
    with a user message), no longer "every line Unknown" published as a
    good read with `connected` true: the last status stands for two reads,
    then the outage circuit shows every line `Unknown` with the cause in
    its message (`outageStates` gets the error) and in the status line.
    The message carries no age, being published once.
  - M2: a TripUpdates header more than 10 minutes old is refused the same
    way (Hamilton's `FrozenFeedError` pattern): 999 and "No data" after 3
    reads, never "5 min" of a frozen feed, never "No upcoming departure".
  - M3: the floor of the feed cache gets the tolerance of the poll schedule
    (`max(interval, 30 s) × 0.9`): at the 30 s minimum, the tick at 29.9 s
    reads the network (40 reads in 40 ticks, tested with `mono`).
  - M4: `445`, `518`, `779` (stops of their own) named in the docs and the
    README: type the five digits for `00445`, `00518`, `00779`.
  - M6: the Discovery example is the real label of Union / Beverley; "every
    few seconds" for the rebuild (steps of 6 to 12 s seen).
  - M7: tests kill both survivors (an empty translation of a NO_SERVICE
    closure; `tidyName` of a mixed-case name with inner capitals).
  - M8 judged acceptable (decision of the lot, left as is): the device
    covers the eight Express routes only, like the sisters, and says so;
    alerts of other routes are not shown; a closure without text lists
    stop numbers, not names.
  - M9: London leftovers removed (LTC comments, `ltc-pauses-` prefixes, the
    unused JSON alerts decoder, its tests and its mutants).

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

## Next patch

Next patch: r2 minors (test pinning the 10 min TripUpdates staleness threshold; TripUpdates without header timestamp treated like alerts).

Next patch: the memory of a removed stop stays until the restart (src/scenes/triggers.js:83); a bus seen again just after it left starts its remaining thresholds; retry once an event Gladys refuses

Next patch: say in the docs (EN, FR) that after an outage a threshold may start late, and advise {{minutes}} in the message
