// -----------------------------------------------------------------------------
// The stop table (gtfs/) and the script that generates it.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  fold,
  nameIsShared,
  normalizeRoute,
  routeLabel,
  searchStops,
  stopByCode,
  stopsNear,
} from '../src/api/stops.js';
import {
  buildRoutes,
  buildStops,
  parseCsv,
  routeLabel as gtfsRouteLabel,
  zipEntries,
} from '../scripts/update-stops.mjs';
import { NETWORK, stopNameOf, tidyName } from '../src/network.js';

test('a stop code gives its name, its position and its GTFS stop_ids', () => {
  const stop = stopByCode('00345');
  assert.equal(stop.name, 'Brock / Regent');
  assert.deepEqual(stop.ids, ['00345']);
  assert.deepEqual(stop.query, ['00345']);
  assert.equal(stop.scheduleOnly, false);
  // Kingston codes have five characters: typed without the leading zeros,
  // the same stop; an exact code first (a few old stops have 3 digits).
  assert.equal(stopByCode('00436').name, 'Union / Beverley');
  assert.equal(stopByCode(' 00436 '), stopByCode('00436'));
  assert.equal(stopByCode('436'), stopByCode('00436'));
  assert.equal(stopByCode('445').code, '445');
  // "00445" is another stop: the exact code wins over the padding.
  assert.equal(stopByCode('00445').code, '00445');
  // The "S" belongs to the code: S09046 and 09046 are two stops; typed in
  // lower case, the same stop.
  assert.notEqual(stopByCode('S09046').name, stopByCode('09046').name);
  assert.equal(stopByCode('s02077'), stopByCode('S02077'));
  assert.equal(stopByCode('2077'), null);
  assert.equal(stopByCode('12a'), null);
  // The bus garage is not a stop of a rider.
  assert.equal(stopByCode('1154'), null);
  assert.equal(stopByCode('00000'), null);
});

test('a name two stops share carries the code in the device name', () => {
  assert.equal(nameIsShared('00283'), true);
  assert.equal(nameIsShared('00284'), true);
  assert.equal(nameIsShared('00345'), false);
  assert.equal(nameIsShared('99999'), false);
});

test('route ids become the labels riders use', () => {
  assert.equal(routeLabel('12'), '12');
  assert.equal(routeLabel('501'), '501');
  // Kingston route ids are the numbers riders read, letters included.
  assert.equal(routeLabel('2'), '2');
  assert.equal(routeLabel('19A'), '19A');
  assert.equal(routeLabel('N1'), 'N1');
  assert.equal(routeLabel('nope'), null);
  assert.equal(normalizeRoute(' 012 '), '12');
  assert.equal(normalizeRoute('0'), '0');
  assert.equal(normalizeRoute('45a'), '45A');
});

test('the stops near a point come closest first, within the radius', () => {
  // Union / Beverley.
  const near = stopsNear({ lat: 44.22663, lon: -76.50261 }, 350);
  assert.ok(near.length > 1);
  assert.ok(near.every((stop) => stop.distance <= 350));
  assert.deepEqual(
    near.map((stop) => stop.distance),
    [...near.map((stop) => stop.distance)].sort((a, b) => a - b),
  );
  assert.equal(near[0].code, '00436');
});

test('the search matches every word of the query, or the code itself', () => {
  // Two stops of a crossing share a name, not a code.
  const codes = searchStops('division york').map((stop) => stop.code);
  assert.ok(codes.includes('00283') && codes.includes('00284'), codes.join());
  assert.equal(searchStops('00345')[0].code, '00345');
  assert.deepEqual(searchStops('   '), []);
  assert.equal(fold('Côte-des-Neiges'), 'cote des neiges');
});

test('the feed names, in capitals, read in mixed case; acronyms stay', () => {
  assert.equal(tidyName('PRINCESS / PARKWAY'), 'Princess / Parkway');
  assert.equal(tidyName('KGH MAIN ENTRANCE'), 'KGH Main Entrance');
  // A name already in mixed case is the operator's choice (Kingston's are).
  assert.equal(tidyName('Bath / Queen Mary'), 'Bath / Queen Mary');
  // Kept as they come, capitals inside a word included (r1, M7).
  assert.equal(tidyName('Princess / Parkway'), 'Princess / Parkway');
  assert.equal(tidyName('McBurney Park'), 'McBurney Park');
  assert.equal(tidyName('Cataraqui Centre - SLC Bay'), 'Cataraqui Centre - SLC Bay');
  // A double space inside is one.
  assert.equal(stopNameOf('Princess  / Parkway '), 'Princess / Parkway');
  assert.equal(stopNameOf('Union / Beverley'), 'Union / Beverley');
  assert.equal(stopByCode('S02077').name, 'Cataraqui Centre');
  assert.equal(
    gtfsRouteLabel({ route_id: '501', route_short_name: '501', route_long_name: 'Express' }),
    '501',
  );
});

test('the code riders type is the stop_id when the GTFS has no stop_code', () => {
  const rows = [
    { stop_id: '00283', stop_name: 'Division / York', stop_lat: '44.2', stop_lon: '-76.5' },
    { stop_id: 'S02077', stop_name: 'Cataraqui Centre', stop_lat: '44.3', stop_lon: '-76.6' },
  ];
  const name = (row) => row.stop_name;
  assert.deepEqual(
    buildStops(rows, name, new Set(), NETWORK.gtfs.stopCode).map((stop) => stop[0]),
    ['00283', 'S02077'],
  );
  // Without the hook, a GTFS without stop_code gives no code at all.
  assert.deepEqual(buildStops(rows, name), []);
  assert.equal(NETWORK.gtfs.keepStop({ stop_name: 'KT Garage - 1181 (Sktgar1)' }), false);
  assert.equal(NETWORK.gtfs.keepStop({ stop_name: 'Princess / Parkway' }), true);
});

test('the CSV parser handles quotes, commas in fields and a byte order mark', () => {
  const rows = parseCsv('﻿stop_id,stop_name\r\n1,"Main St, ""North"""\n2,Plain\n');
  assert.deepEqual(rows, [
    { stop_id: '1', stop_name: 'Main St, "North"' },
    { stop_id: '2', stop_name: 'Plain' },
  ]);
});

test('the stop table groups the platforms of a station under its code', () => {
  const rows = parseCsv(
    [
      'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station',
      'S,3009,RIDEAU,45.4262,-75.6917,1,',
      'A,3009,RIDEAU A,45.4261,-75.6916,0,S',
      'B,3009,RIDEAU B,45.4263,-75.6918,0,S',
      'E,,RIDEAU ENTRANCE,45.4263,-75.6918,2,S',
      'X,0513,WOODROFFE / STRANDHERD,45.27,-75.75,0,',
      'Y,0513,STRANDHERD / WOODROFFE,45.27,-75.75,0,',
      'Z,,NO CODE,45,-75,0,',
    ].join('\n'),
  );
  const stops = buildStops(rows, (row) => row.stop_name);
  assert.deepEqual(stops, [
    ['0513', 'WOODROFFE / STRANDHERD', 45.27, -75.75, ['X', 'Y'], ['X', 'Y']],
    ['3009', 'RIDEAU', 45.4262, -75.6917, ['S', 'A', 'B'], ['S']],
  ]);
  assert.equal(gtfsRouteLabel({ route_id: '1', route_short_name: '099' }), '99');
  // A network versioning its route_ids (ETS): the short name maps too.
  assert.deepEqual(
    buildRoutes([
      { route_id: '201-20786', route_short_name: '201' },
      { route_id: '201-20801', route_short_name: '201' },
      { route_id: '7', route_short_name: '7' },
    ]),
    { 7: '7', 201: '201', '201-20786': '201', '201-20801': '201' },
  );
  assert.equal(
    gtfsRouteLabel({ route_id: '2', route_short_name: '', route_long_name: 'Expo Line' }),
    'Expo Line',
  );
});

test('the ZIP reader finds a deflated file in an archive', () => {
  const name = Buffer.from('stops.txt');
  const content = Buffer.from('stop_id\n1\n');
  const data = deflateRawSync(content);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  const zip = Buffer.concat([local, name, data, central, name, end]);
  const entries = zipEntries(zip);
  assert.equal(entries.get('stops.txt')().toString(), 'stop_id\n1\n');
  assert.throws(() => zipEntries(Buffer.alloc(40)), /Not a ZIP/);
});

test('the City of Kingston Open Data Licence travels with the data and every text', async () => {
  const { readFileSync } = await import('node:fs');
  const url = NETWORK.gtfs.termsUrl;
  assert.equal(
    url,
    'https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf',
  );
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  for (const path of ['README.md', 'docs/en.md', 'docs/fr.md', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(read(path).includes(url), `${path} lacks the terms URL`);
  }
  for (const path of ['gtfs/stops.json', 'gtfs/routes.json']) {
    assert.equal(JSON.parse(read(path)).terms, url, `${path} lacks the terms field`);
  }
  assert.ok(read('scripts/update-stops.mjs').includes('NETWORK.gtfs.termsUrl'));
});
