# Third-party notices

Kingston Ontario Transit for Gladys (gladys-kingston-transit)
Copyright 2026 the gladys-kingston-transit contributors, Apache License 2.0
(see LICENSE).

## Code

This product includes software adapted from:

- gladys-transport-commun-lyonnais
  (https://github.com/prohand/gladys-transport-commun-lyonnais), licensed
  under the Apache License 2.0: src/devices/pollSchedule.js, stateCache.js,
  readings.js, featureRange.js, publish.js, refreshLoop.js, and the
  structure of index.js, src/devices/index.js, src/scenes/ and src/widgets/.
- integration-template-js
  (https://github.com/GladysAssistant/integration-template-js), licensed
  under the Apache License 2.0: the GitHub workflows, the release script, the
  Dockerfile and the lint configuration.
- gladys-london-transit (https://github.com/LM1LC3N7/gladys-london-transit),
  gladys-mississauga-transit, gladys-stm and their sister integrations,
  licensed under the Apache License 2.0: the rest of the code.

The only runtime dependency, @gladysassistant/integration-sdk, is licensed
under the Apache License 2.0.

## Data

Contains information licensed under the Open Data Licence – City of Kingston.

City of Kingston Open Data Licence 1.0:
https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf

This product includes data derived from the City of Kingston static GTFS
(gtfs/stops.json, gtfs/routes.json: stop numbers, names and positions, route
numbers).

The data are provided "as is", without warranty. The Corporation of the City
of Kingston assumes no responsibility for inaccurate or inconsistent data and
does not accept any responsibility for reliance thereon. Their use here does
not suggest any official status, nor that the City of Kingston endorses this
software. No name, crest, logo or other official symbol of the City of
Kingston is used beyond naming the source of the data.

Data sources (not distributed with this software):

- City of Kingston static GTFS (https://api.cityofkingston.ca/gtfs/gtfs.zip);
- City of Kingston GTFS-Realtime trip updates and service alerts
  (https://api.cityofkingston.ca/gtfs-realtime/tripupdates.pb,
  https://api.cityofkingston.ca/gtfs-realtime/alerts.pb), listed in the Open
  Data Kingston catalogue
  (https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f)
  under the licence above;
- Transitous (https://transitous.org/sources/), community routing service
  built on the Kingston timetables and OpenStreetMap (© OpenStreetMap
  contributors, ODbL).

## Trademarks

Kingston Transit and the names of the City of Kingston are marks of their
owner; this integration is unofficial, not affiliated with nor endorsed by
the City of Kingston or Kingston Transit.
