# Kingston Ontario Transit for Gladys

External integration for [Gladys Assistant](https://gladysassistant.com) that
brings the buses of Kingston (Ontario) into your smart home, from the City of
Kingston open data:

- **next Kingston bus departures in real time** for every stop;
- **status of the Express routes** (501, 502, 601, 602, 701, 702, 801, 802),
  from the service alerts.

**Nothing to configure, no key, no account:** the integration reads the
location of the house from Gladys and offers the closest stops in the
Discover tab, named the way people know them ("Kingston – Union / Beverley
(1 → Montreal Street, 2 → Division Street, N1 → Bus Terminal)").

**Unofficial**: not affiliated with, nor endorsed by, the City of Kingston or
Kingston Transit. Kingston Transit and the names of the City of Kingston are
marks of their owner; no logo is used (the City of Kingston Open Data Licence
grants no right to the names, crests, logos or other official symbols of the
City).

Contains information licensed under the Open Data Licence – City of Kingston
([City of Kingston Open Data Licence 1.0](https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf),
[Open Data Kingston](https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f)).
The City of Kingston assumes no responsibility for inaccurate or inconsistent
data and gives no warranty on it.

User documentation: [français](docs/fr.md) · [English](docs/en.md).

## What you get in Gladys

| Kind                  | Content                                                                                      |
| --------------------- | -------------------------------------------------------------------------------------------- |
| Devices               | one per stop (minutes to wait, route, summary), one for Express (status + message per route) |
| Dashboard widgets     | departures board, Express route status                                                       |
| Scene triggers        | departure approaching (1–15 min), route disrupted / restored / notice                        |
| Scene actions         | read the next departures of a stop, read the status of an Express route                      |
| Configuration buttons | find a stop by name                                                                          |

Requires Gladys **5.3.0** or later.

## How it works

- **The stop table** (`gtfs/stops.json`, `gtfs/routes.json`) is generated
  from the City's static GTFS (`api.cityofkingston.ca/gtfs/gtfs.zip`) by
  `npm run update-stops` and ships with the image. It answers the stop
  search and the "near my home" suggestions without any request. Kingston
  publishes no `stop_code`: the stop number riders read ("00283",
  "S02077") is the `stop_id` of every feed. A number typed without its
  leading zeros ("283") finds its stop, except `445`, `518` and `779`, stops
  of their own: type the five digits for `00445`, `00518`, `00779`; the "S"
  belongs to the number ("S09046" and "09046" are two stops). Both sides of a
  street often share a name: the device name then carries the number.
- **Departures**: the GTFS-Realtime TripUpdates
  (`api.cityofkingston.ca/gtfs-realtime/tripupdates.pb`, open, no key,
  HTTPS), read once a minute for every watched stop at once (never under
  30 s; the City rebuilds it every few seconds). Same stop, trip and route ids
  as the static GTFS.
- **Express route status**: the GTFS-Realtime service alerts
  (`api.cityofkingston.ca/gtfs-realtime/alerts.pb`), every 2 minutes. An
  empty or unreadable answer, or a header older than 10 minutes (or dated in
  the future), is a failed read: after about 3 minutes every route is `Unknown`,
  with the cause in its message when the feed is frozen, never `Normal`. A
  TripUpdates header older than 10 minutes is a failed read too: 999 and "No
  data", never countdowns of a frozen feed. Kingston alerts have no title: the
  description is the message. A closed stop of an Express route is a notice of
  that route, never a disruption; a closure without any text is shown with the
  numbers of its stops.
- **Directions and stop descriptions**: [Transitous](https://transitous.org/sources/).
- **Politeness**: a User-Agent naming the integration, one read of each feed
  per interval whatever the number of stops, bodies bounded (8 MB), and a
  pause per source after a 429, a 5xx or no answer (1 minute doubling up to
  6 hours, `Retry-After` kept), saved in `/data/pauses.json`.

## Development

```bash
npm install
npm test               # node --test, no network access
npm run lint           # ESLint
npm run format:check   # Prettier, as the CI runs it
npm run update-stops   # regenerate gtfs/ from the City's static GTFS
node scripts/mutants.mjs   # the mutants of scripts/mutants.json, each must fail a test
npx github:GladysAssistant/integration-store .   # store admission checks
```

The project follows the official
[integration template](https://github.com/GladysAssistant/integration-template-js):
Node 22+, ES modules, the Gladys SDK as the only runtime dependency, a Docker
image published to GHCR by the Release workflow. It shares its code with
[gladys-london-transit](https://github.com/LM1LC3N7/gladys-london-transit),
[gladys-mississauga-transit](https://github.com/LM1LC3N7/gladys-mississauga-transit),
[gladys-hamilton-transit](https://github.com/LM1LC3N7/gladys-hamilton-transit),
[gladys-stm](https://github.com/LM1LC3N7/gladys-stm) and the other Canadian
networks: the network lives in `src/network.js`. See [CLAUDE.md](CLAUDE.md)
for the architecture and the conventions.

### Publishing a version

1. In GitHub: **Actions → Release → Run workflow**. It bumps the version
   everywhere, rolls the changelog, tags, builds the multi-arch image
   (`linux/amd64`, `linux/arm64`) and creates the GitHub Release.
2. The first time only: make the GHCR package **public**
   (`github.com/LM1LC3N7/gladys-kingston-transit/pkgs/container/gladys-kingston-transit`
   → Package settings → Change visibility). The store refuses an image it
   cannot pull.
3. Add the topic `gladys-assistant-integration` to the repository: the store
   indexer picks the integration up within the hour.

## Data and licences

- Stop list, real time and alerts: contains information licensed under the
  Open Data Licence – City of Kingston
  ([licence 1.0](https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf):
  worldwide, royalty-free, perpetual, non-exclusive licence to copy, modify,
  publish and distribute for any lawful purpose, commercial included;
  attribution required; no right to the names, crests, logos or other
  official symbols of the City; no endorsement implied; provided "as is").
  The stop list comes from the City's static GTFS, on the same server but not
  listed in the catalogue: read under the same City licence (as Transitous
  does), which the City's open data service can confirm.
  The three GTFS-Realtime feeds are listed in the
  [Open Data Kingston](https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f)
  catalogue under this licence, with the City's disclaimer (no responsibility
  for inaccurate or inconsistent data, no warranty).
- Directions and stop descriptions: [Transitous](https://transitous.org/sources/)
  (free community service; the integration sends a User-Agent naming it and
  caches every description for a day).
- Code: Apache License 2.0. Parts of `src/devices/` are adapted from
  [prohand/gladys-transport-commun-lyonnais](https://github.com/prohand/gladys-transport-commun-lyonnais)
  (Apache-2.0), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
