// -----------------------------------------------------------------------------
// The Express route status, from the Kingston GTFS-Realtime service alerts.
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAlert,
  fetchLineStatus,
  boundMessage,
  isActive,
  MAX_MESSAGE,
  LINE_STATUS,
  parseAlerts,
  pickText,
} from '../src/api/lines.js';
import { clearRealtimeCache } from '../src/api/realtime.js';
import { decodeAlerts } from '../src/api/gtfsRealtime.js';
import { normalizeConfig } from '../src/config.js';
import { NETWORK } from '../src/network.js';
import { alertsFeed, lineAlert, routeOf } from './helpers/fixtures.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';

const NOW_MS = 1_760_100_000_000;
const NOW = NOW_MS / 1000;
const ALERTS = new URL(NETWORK.realtime.alertsUrl).pathname;

const feedAt = (alerts) => alertsFeed(alerts, NOW);
const statuses = (status) => Object.fromEntries(status.lines.map((line) => [line.id, line.status]));
const read = (alerts, language = 'en') =>
  parseAlerts(decodeAlerts(alertsFeed(alerts)), { language, now: NOW_MS });

beforeEach(() => clearRealtimeCache());
afterEach(() => restoreFetch());

test('no alert: every line runs normally', () => {
  const status = read([]);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL && !line.message));
  assert.deepEqual(
    status.lines.map((line) => line.id),
    NETWORK.lines.map((line) => line.id),
  );
});

test('a line alert disrupts its line only, with its message', () => {
  const status = read([lineAlert('501')], 'fr');
  assert.equal(statuses(status)['501'], LINE_STATUS.DISRUPTED);
  assert.equal(statuses(status)['601'], LINE_STATUS.NORMAL);
  // No French text: the English one rather than nothing.
  assert.equal(
    status.lines.find((line) => line.id === '501').message,
    '501 Express: detour on Wellington Rd.',
  );
});

test('accessibility and future alerts leave the line running', () => {
  const status = read([
    // An elevator: an accessibility issue.
    lineAlert('601', 'Elevator out of service', { effect: 11 }),
    // Next weekend's closure, announced today.
    lineAlert('501', 'Weekend closure', {
      activePeriods: [{ start: NOW + 86_400 * 5, end: NOW + 86_400 * 6 }],
    }),
  ]);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL));
});

test('a Kingston alert naming a stop of the route is a notice, never a disruption', () => {
  // Kingston names the route and the stop of a closure.
  const closed = lineAlert('701', 'Dundas at Egerton EB will be closed.', {
    effect: 1, // NO_SERVICE, at that stop
    severity: 4,
    informedEntities: [{ routeId: routeOf('701'), stopId: '00283' }],
  });
  const status = read([closed]);
  assert.equal(statuses(status)['701'], LINE_STATUS.NOTICE);
  assert.equal(
    status.lines.find((line) => line.id === '701').message,
    'Dundas at Egerton EB will be closed.',
  );
  assert.equal(statuses(status)['501'], LINE_STATUS.NORMAL);
  // A route-wide alert of the same line still wins over the stop notice.
  const both = read([closed, lineAlert('701', 'No service on route 94.')]);
  assert.equal(statuses(both)['701'], LINE_STATUS.DISRUPTED);
  assert.equal(both.lines.find((line) => line.id === '701').message, 'No service on route 94.');
  // The sisters' rule, kept in the code: a stop alert leaves the line alone.
  const sisters = parseAlerts(decodeAlerts(alertsFeed([closed])), {
    language: 'en',
    now: NOW_MS,
    stopAlertsAsNotices: false,
  });
  assert.equal(statuses(sisters)['701'], LINE_STATUS.NORMAL);
});

test('a detour is a notice, the worst status wins, messages of that status only', () => {
  const status = read([
    lineAlert('701', 'Buses run on a modified schedule.', { effect: 6 }),
    lineAlert('601', 'Detour on Adelaide.', { effect: 4 }),
    lineAlert('601', 'No service between Cataraqui Centre and Downtown.'),
  ]);
  assert.equal(statuses(status)['701'], LINE_STATUS.NOTICE);
  const express = status.lines.find((line) => line.id === '601');
  assert.equal(express.status, LINE_STATUS.DISRUPTED);
  assert.equal(express.message, 'No service between Cataraqui Centre and Downtown.');
});

test('helpers: texts, periods, effects', () => {
  const texts = [
    { text: 'Hello', language: 'en-CA' },
    { text: 'Bonjour', language: 'fr' },
  ];
  assert.equal(pickText(texts, 'fr'), 'Bonjour');
  assert.equal(pickText(texts, 'en'), 'Hello');
  assert.equal(pickText([{ text: 'Only' }], 'fr'), 'Only');
  assert.equal(pickText(undefined, 'fr'), '');
  assert.equal(isActive({ activePeriods: [] }, NOW), true);
  assert.equal(isActive({ activePeriods: [{ start: NOW - 10 }] }, NOW), true);
  assert.equal(isActive({ activePeriods: [{ end: NOW - 10 }] }, NOW), false);
  assert.equal(classifyAlert({ effect: 3 }), LINE_STATUS.DISRUPTED);
  assert.equal(classifyAlert({ effect: 7, severity: 4 }), LINE_STATUS.DISRUPTED);
  assert.equal(classifyAlert({ effect: 7 }), LINE_STATUS.NOTICE);
});

test('a Kingston alert has no title: its description is the message, on one line', async () => {
  const described = (lineId, description, extra = {}) => ({
    effect: 7, // OTHER_EFFECT: a notice
    informedEntities: [{ routeId: routeOf(lineId) }],
    headerText: [],
    descriptionText: [{ text: description }],
    ...extra,
  });
  stubFetch({
    [ALERTS]: feedAt([
      described(
        '501',
        'Works on Princess Street are complete.  Express 501 will no longer service the following stops:\r\n\r\n- Stop 00283 Division / York',
      ),
      // A title, when there is one, is kept before the description.
      described('502', 'Long text.', { headerText: [{ text: 'Detour on Princess' }] }),
      // A closure without any text names its stops (the numbers on the signs).
      described('701', '', {
        effect: 1,
        descriptionText: [],
        informedEntities: [
          { routeId: routeOf('701'), stopId: '00283' },
          { routeId: routeOf('701'), stopId: 'S00399' },
        ],
      }),
    ]),
  });
  const status = await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  const message = (id) => status.lines.find((line) => line.id === id).message;
  assert.equal(
    message('501'),
    'Works on Princess Street are complete. Express 501 will no longer service the following stops: - Stop 00283 Division / York',
  );
  assert.equal(message('502'), 'Detour on Princess');
  assert.equal(message('701'), 'Stops not served: 00283, S00399');
  assert.equal(statuses(status)['501'], LINE_STATUS.NOTICE);
  // A stop closure is a notice of the route, never a disruption.
  assert.equal(statuses(status)['701'], LINE_STATUS.NOTICE);
  const french = await fetchLineStatus(normalizeConfig({ language: 'fr' }), { now: NOW_MS });
  assert.equal(
    french.lines.find((line) => line.id === '701').message,
    'Arrêts non desservis : 00283, S00399',
  );
});

test('the status is read from the open alerts feed, without a key', async () => {
  const calls = stubFetch({ [ALERTS]: feedAt([lineAlert('501')]) });
  const status = await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  assert.equal(statuses(status)['501'], LINE_STATUS.DISRUPTED);
  assert.equal(calls[0].url, NETWORK.realtime.alertsUrl);
  // Some operators refuse a strict protobuf Accept header (HTTP 406): */* is kept.
  assert.match(calls[0].headers.Accept, /\*\/\*/);
  // Kingston: the GTFS-Realtime protobuf (src/network.js).
  assert.match(calls[0].url, /\/alerts\.pb$/);
});

test('the closure text: one stop, many stops, none', () => {
  const tidy = (alert) =>
    NETWORK.realtime.tidyAlerts({ timestamp: 1, alerts: [{ effect: 1, ...alert }] }).alerts[0]
      .headerText;
  const stops = (count) =>
    Array.from({ length: count }, (_, index) => ({ routeId: '501', stopId: `0${1000 + index}` }));
  assert.equal(tidy({ informedEntities: stops(1) })[0].text, 'Stop not served: 01000');
  assert.equal(tidy({ informedEntities: stops(1) })[1].text, 'Arrêt non desservi : 01000');
  // Five numbers at most, then an ellipsis; a stop named twice counts once.
  assert.equal(
    tidy({ informedEntities: [...stops(7), ...stops(2)] })[0].text,
    'Stops not served: 01000, 01001, 01002, 01003, 01004…',
  );
  // No stop: no text made up.
  assert.deepEqual(tidy({ informedEntities: [{ routeId: '501' }] }), []);
  // Another effect without text: nothing made up either.
  assert.deepEqual(tidy({ effect: 4, informedEntities: stops(1) }), []);
  // An empty translation is no text: the closure still names its stops (r1, M7).
  assert.equal(
    tidy({
      informedEntities: stops(2),
      headerText: [{ text: '' }],
      descriptionText: [{ text: ' ' }],
    })[0].text,
    'Stops not served: 01000, 01001',
  );
  // A text of the feed wins, flattened; a huge one is cut before any regex.
  assert.equal(
    tidy({ informedEntities: stops(1), headerText: [{ text: 'Closed\r\nfor works' }] })[0].text,
    'Closed for works',
  );
  assert.ok(
    tidy({ informedEntities: stops(1), headerText: [{ text: 'x '.repeat(100_000) }] })[0].text
      .length <= 2_000,
  );
});

test('the messages of one line are told apart, not run together', () => {
  const status = read([
    lineAlert('501', 'The following stops will be closed: A'),
    lineAlert('501', 'The following stops will be closed: B'),
  ]);
  assert.equal(
    status.lines.find((line) => line.id === '501').message,
    'The following stops will be closed: A · The following stops will be closed: B',
  );
});

test('the real-time feeds are the City of Kingston ones, in HTTPS', async () => {
  assert.match(NETWORK.realtime.alertsUrl, /^https:\/\/api\.cityofkingston\.ca\/gtfs-realtime\//);
  assert.match(
    NETWORK.realtime.tripUpdatesUrl,
    /^https:\/\/api\.cityofkingston\.ca\/gtfs-realtime\//,
  );
  const calls = stubFetch({ [ALERTS]: feedAt([]) });
  await fetchLineStatus(normalizeConfig(), { now: NOW_MS });
  assert.equal(new URL(calls[0].url).protocol, 'https:');
});

test('the message of a line is bounded, cut at a word', () => {
  const long = Array.from({ length: 4000 }, (_, index) => `word${index}`).join(' ');
  const status = read([lineAlert('501', long)]);
  const message = status.lines.find((line) => line.id === '501').message;
  assert.ok(message.length <= MAX_MESSAGE, `length ${message.length}`);
  assert.ok(message.length > MAX_MESSAGE - 20);
  assert.ok(message.endsWith('…'));
  assert.match(message.slice(0, -1), /word\d+$/);
  assert.equal(boundMessage('short'), 'short');
  assert.equal(boundMessage('x'.repeat(MAX_MESSAGE)), 'x'.repeat(MAX_MESSAGE));
  assert.equal(boundMessage('x'.repeat(MAX_MESSAGE + 1)).length, MAX_MESSAGE);
});
