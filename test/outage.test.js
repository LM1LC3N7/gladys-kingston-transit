// -----------------------------------------------------------------------------
// What the devices show when the feeds go wrong: an alerts feed that cannot be
// told from "no alert" (empty, no header, stale) is never "Normal", and a
// source that keeps failing leaves "Unknown" / 999 on screen, not the last
// values (review r1, I1 and I2).
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from './helpers/fakeGladys.js';
import { restoreFetch, stubFetch } from './helpers/stubFetch.js';
import { alertsFeed, lineAlert } from './helpers/fixtures.js';
import { encodeFeed } from './helpers/gtfsRealtimeEncoder.js';
import { normalizeConfig } from '../src/config.js';
import { pollDevice } from '../src/devices/index.js';
import { clearPollSchedule } from '../src/devices/pollSchedule.js';
import { clearStateCache } from '../src/devices/stateCache.js';
import { clearReadings } from '../src/devices/readings.js';
import {
  clearOutages,
  OUTAGE_AFTER_FAILURES,
  OUTAGE_AFTER_MS,
  recordReadFailure,
  recordReadSuccess,
  setOutageListener,
} from '../src/devices/outage.js';
import { NO_DATA_SUMMARY, NO_DEPARTURE_MINUTES } from '../src/devices/stop.js';
import { clearSceneMemory } from '../src/scenes/triggers.js';
import { clearRealtimeCache, STALE_FEED_SECONDS, StaleFeedError } from '../src/api/realtime.js';
import { GtfsRealtimeDecodeError } from '../src/api/gtfsRealtime.js';
import { clearPauses } from '../src/api/http.js';
import { fetchLineStatus, LINE_STATUS } from '../src/api/lines.js';
import { describeStatus } from '../src/status.js';
import { NETWORK } from '../src/network.js';

const TRIPS = new URL(NETWORK.realtime.tripUpdatesUrl).pathname;
const ALERTS = new URL(NETWORK.realtime.alertsUrl).pathname;
const LINES_ID = 'transit-lines:network';
const STOP_ID = 'transit-stop:00345';

const config = normalizeConfig({ stops: '00345', language: 'fr', max_departures: 2 });

function createdGladys() {
  const gladys = createFakeGladys();
  gladys.devices = [
    { external_id: LINES_ID, name: 'Kingston – Express', params: [] },
    {
      external_id: STOP_ID,
      name: 'Bus stop',
      params: [
        { name: 'stop_code', value: '00345' },
        { name: 'routes', value: '' },
      ],
    },
  ];
  return gladys;
}

const lastText = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.text;
const lastState = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.state;

/** Poll a device as if its interval had elapsed. */
async function poll(gladys, externalId) {
  clearPollSchedule();
  return pollDevice(gladys, { external_id: externalId }, config).then(
    () => 'ok',
    (err) => err,
  );
}

beforeEach(() => {
  clearPollSchedule();
  clearStateCache();
  clearReadings();
  clearSceneMemory();
  clearRealtimeCache();
  clearOutages();
  setOutageListener(null);
});
afterEach(() => {
  restoreFetch();
  setOutageListener(null);
});

// --- I1: an alerts feed that says nothing is not "Normal" ---------------------

test('an empty alerts body is refused, never read as "no alert"', async () => {
  stubFetch({ [ALERTS]: new Uint8Array(0) });
  await assert.rejects(fetchLineStatus(config), (err) => {
    assert.ok(err instanceof GtfsRealtimeDecodeError);
    assert.match(err.message, /empty/);
    return true;
  });
});

test('an alerts feed without a header timestamp is refused', async () => {
  stubFetch({ [ALERTS]: alertsFeed([], 0) });
  await assert.rejects(fetchLineStatus(config), /header timestamp/);
});

test('a header alone (the real empty feed) is "every line normal"', async () => {
  stubFetch({ [ALERTS]: alertsFeed([]) });
  const status = await fetchLineStatus(config);
  assert.ok(status.lines.every((line) => line.status === LINE_STATUS.NORMAL));
});

test('an alerts feed older than 10 minutes is a failed read, even with alerts (r1, M1)', async () => {
  const nowMs = Date.UTC(2026, 11, 8, 12);
  const nowSeconds = nowMs / 1000;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')], nowSeconds - 11 * 60) });
  await assert.rejects(fetchLineStatus(config, { now: nowMs }), (err) => {
    assert.ok(err instanceof StaleFeedError);
    assert.match(err.userMessage.en, /alerts feed has stopped updating: line status unknown/);
    return true;
  });

  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')], nowSeconds - STALE_FEED_SECONDS + 30) });
  const fresh = await fetchLineStatus(config, { now: nowMs });
  assert.equal(fresh.lines.find((line) => line.id === '501').status, LINE_STATUS.DISRUPTED);
});

test('an alerts header dated far in the future is not believed either', async () => {
  const nowMs = Date.UTC(2026, 11, 8, 12);
  const nowSeconds = nowMs / 1000;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')], nowSeconds + 365 * 86_400) });
  await assert.rejects(fetchLineStatus(config, { now: nowMs }), StaleFeedError);
  // Six minutes ahead: beyond the 5 minutes of tolerance.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')], nowSeconds + 6 * 60) });
  await assert.rejects(fetchLineStatus(config, { now: nowMs }), (err) => {
    assert.match(err.userMessage.fr, /daté dans le futur : état des lignes inconnu/);
    return true;
  });

  // A small skew of the clocks is tolerated.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')], nowSeconds + 60) });
  const skewed = await fetchLineStatus(config, { now: nowMs });
  assert.equal(skewed.lines.find((line) => line.id === '501').status, LINE_STATUS.DISRUPTED);
});

test('disrupted, then an empty body: no "Normal" published, no "restored" scene', async () => {
  const gladys = createdGladys();
  const blue = `${LINES_ID}:line_501_status`;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')]) });
  assert.equal(await poll(gladys, LINES_ID), 'ok');
  assert.equal(lastText(gladys, blue), 'Perturbé');

  restoreFetch();
  stubFetch({ [ALERTS]: new Uint8Array(0) });
  assert.ok((await poll(gladys, LINES_ID)) instanceof GtfsRealtimeDecodeError);
  assert.equal(lastText(gladys, blue), 'Perturbé');
  assert.deepEqual(gladys.sceneEvents, []);
});

test('disrupted, then a stale feed: "Inconnu" with the cause after 3 reads, no "restored" scene', async () => {
  const gladys = createdGladys();
  const blue = `${LINES_ID}:line_501_status`;
  const blueMessage = `${LINES_ID}:line_501_message`;
  const other = `${LINES_ID}:line_701_message`;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')]) });
  await poll(gladys, LINES_ID);

  const elevenMinutesAgo = Math.floor(Date.now() / 1000) - 11 * 60;
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([], elevenMinutesAgo) });
  // Two failed reads: the last status stands, as for any failure.
  assert.ok((await poll(gladys, LINES_ID)) instanceof StaleFeedError);
  assert.ok((await poll(gladys, LINES_ID)) instanceof StaleFeedError);
  assert.equal(lastText(gladys, blue), 'Perturbé');
  // The third: every line unknown, the cause in its message and the status line.
  assert.ok((await poll(gladys, LINES_ID)) instanceof StaleFeedError);
  assert.equal(lastText(gladys, blue), 'Inconnu');
  assert.match(lastText(gladys, blueMessage), /flux des alertes Kingston est figé/);
  assert.match(lastText(gladys, other), /flux des alertes Kingston est figé/);
  const status = describeStatus(gladys, config);
  assert.match(status.message.en, /alerts feed has stopped updating/);

  // Back to a fresh feed without the alert: the hole hides when it ended.
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([]) });
  await poll(gladys, LINES_ID);
  assert.equal(lastText(gladys, blue), 'Normal');
  assert.deepEqual(gladys.sceneEvents, []);
});

// --- I2: a source that keeps failing -------------------------------------------

test('an outage starts at the third failure in a row, or 5 minutes after the first', () => {
  assert.equal(OUTAGE_AFTER_FAILURES, 3);
  assert.deepEqual(recordReadFailure('a', null, 0), { entered: false, inOutage: false });
  assert.deepEqual(recordReadFailure('a', null, 1), { entered: false, inOutage: false });
  assert.deepEqual(recordReadFailure('a', null, 2), { entered: true, inOutage: true });
  assert.deepEqual(recordReadFailure('a', null, 3), { entered: false, inOutage: true });

  recordReadFailure('b', null, 0);
  assert.equal(recordReadFailure('b', null, OUTAGE_AFTER_MS - 1).entered, false);
  recordReadSuccess('b');
  recordReadFailure('b', null, OUTAGE_AFTER_MS);
  // A success in between starts the count again.
  assert.equal(recordReadFailure('b', null, OUTAGE_AFTER_MS + 1).inOutage, false);

  recordReadFailure('c', null, 0);
  assert.equal(recordReadFailure('c', null, OUTAGE_AFTER_MS).entered, true);
});

test('a stop whose feed keeps failing shows 999, no route and "no data", then recovers', async () => {
  const gladys = createdGladys();
  let reports = 0;
  setOutageListener(() => {
    reports += 1;
  });
  const now = Math.floor(Date.now() / 1000);
  const trips = encodeFeed({
    timestamp: now,
    entities: [
      {
        tripUpdate: {
          trip: { tripId: 'T1', routeId: '12' },
          stopTimeUpdates: [{ stopId: '00345', departure: { time: now + 125 } }],
        },
      },
    ],
  });
  stubFetch({ [TRIPS]: trips });
  assert.equal(await poll(gladys, STOP_ID), 'ok');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(lastText(gladys, `${STOP_ID}:departure_1_route`), '12');

  restoreFetch();
  const calls = stubFetch({ [TRIPS]: { status: 503, body: 'down' } });
  clearRealtimeCache();
  // Two failures: the last values stand (one timeout must not blank a board).
  await poll(gladys, STOP_ID);
  await poll(gladys, STOP_ID);
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(reports, 0);
  // The third: unknown everywhere, and the status line told.
  const err = await poll(gladys, STOP_ID);
  assert.ok(err instanceof Error);
  assert.equal(calls.length, 1, 'the paused source is not asked again');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), NO_DEPARTURE_MINUTES);
  assert.equal(lastState(gladys, `${STOP_ID}:departure_2`), NO_DEPARTURE_MINUTES);
  assert.equal(lastText(gladys, `${STOP_ID}:departure_1_route`), '');
  assert.equal(lastText(gladys, `${STOP_ID}:departures`), NO_DATA_SUMMARY.fr);
  assert.equal(reports, 1);
  const published = gladys.published.length;
  await poll(gladys, STOP_ID);
  assert.equal(gladys.published.length, published, 'the unknown states are published once');

  // The status line names it; every created device down is not "connected".
  const status = describeStatus(gladys, config);
  assert.equal(status.connected, true, 'the lines device still reads');
  assert.match(status.message.fr, /prochain essai/);
  assert.match(status.message.fr, /1 appareil/);
  // The lines still show data: the attribution stays (review r1, I1).
  assert.match(status.message.en, /Contains information licensed under the Open Data Licence/);
  assert.match(status.message.fr, /Contient des informations sous licence Open Data Licence/);

  // Back: real values again, and the status line told.
  restoreFetch();
  stubFetch({ [TRIPS]: trips });
  clearPauses();
  assert.equal(await poll(gladys, STOP_ID), 'ok');
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(reports, 2);
  assert.doesNotMatch(describeStatus(gladys, config).message.fr, /prochain essai/);
});

test('a frozen TripUpdates feed shows 999 and "no data" at the third read (r1, M2)', async () => {
  const gladys = createdGladys();
  const now = Math.floor(Date.now() / 1000);
  const twoHoursAgo = now - 2 * 3600;
  stubFetch({
    [TRIPS]: encodeFeed({
      timestamp: twoHoursAgo,
      entities: [
        {
          tripUpdate: {
            trip: { tripId: 'T1', routeId: '501' },
            stopTimeUpdates: [{ stopId: '00345', departure: { time: now + 300 } }],
          },
        },
      ],
    }),
  });
  for (let i = 0; i < OUTAGE_AFTER_FAILURES; i += 1) {
    clearRealtimeCache();
    assert.ok((await poll(gladys, STOP_ID)) instanceof StaleFeedError);
  }
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), NO_DEPARTURE_MINUTES);
  assert.equal(lastText(gladys, `${STOP_ID}:departures`), NO_DATA_SUMMARY.fr);
  assert.ok(!gladys.published.some((entry) => entry.state === 5), 'never "5 min"');
  assert.match(describeStatus(gladys, config).message.fr, /flux temps réel Kingston est figé/);
});

test('every created device in outage: the integration is not "connected"', async () => {
  const gladys = createdGladys();
  stubFetch({ [TRIPS]: { status: 503, body: 'down' }, [ALERTS]: { status: 503, body: 'down' } });
  for (let i = 0; i < OUTAGE_AFTER_FAILURES; i += 1) {
    await poll(gladys, STOP_ID);
    await poll(gladys, LINES_ID);
  }
  assert.equal(lastText(gladys, `${LINES_ID}:line_501_status`), 'Inconnu');
  assert.equal(lastText(gladys, `${LINES_ID}:line_501_message`), '');
  const status = describeStatus(gladys, config);
  assert.equal(status.connected, false);
  assert.match(status.message.en, /Every device shows/);
  // Nothing on display: no attribution.
  assert.doesNotMatch(status.message.en, /Open Data Licence/);
});

test('a line outage drops the scene memory: no event across the hole', async () => {
  const gladys = createdGladys();
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')]) });
  await poll(gladys, LINES_ID);
  restoreFetch();
  stubFetch({ [ALERTS]: { status: 503, body: 'down' } });
  for (let i = 0; i < OUTAGE_AFTER_FAILURES; i += 1) await poll(gladys, LINES_ID);
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([]) });
  clearPauses();
  assert.equal(await poll(gladys, LINES_ID), 'ok');
  assert.equal(lastText(gladys, `${LINES_ID}:line_501_status`), 'Normal');
  assert.deepEqual(gladys.sceneEvents, []);
});
