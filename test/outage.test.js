// -----------------------------------------------------------------------------
// What the devices show when the feeds go wrong: an alerts feed that cannot be
// told from "no alert" (empty, no header, stale) is never "Normal", and a
// source that keeps failing leaves "Unknown" / 999 on screen, not the last
// values (review r1, I1 and I2).
// -----------------------------------------------------------------------------

import { test, beforeEach, afterEach, mock } from 'node:test';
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
  LONG_FAILURE_MS,
  OUTAGE_AFTER_MS,
  outageOf,
  recordReadFailure,
  recordReadSuccess,
  setOutageListener,
} from '../src/devices/outage.js';
import { PublishError } from '../src/devices/publish.js';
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

const lineEventsOf = (gladys) => gladys.sceneEvents.map(({ data }) => `${data.line} ${data.event}`);
const lastText = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.text;
const lastState = (gladys, feature) =>
  gladys.published.filter((entry) => entry.featureExternalId === feature).at(-1)?.state;

const MINUTE = 60_000;
/** The failures, a minute apart, that make an outage: the last one is 3 minutes after the first. */
const OUTAGE_POLLS = 4;
/** The monotonic clock, which moves by a minute at each poll. */
let polls = 0;
const realNow = performance.now.bind(performance);

/** Poll a device a minute later, its interval elapsed. */
async function poll(gladys, externalId) {
  polls += 1;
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
  mock.method(performance, 'now', () => realNow() + polls * MINUTE);
});
afterEach(() => {
  mock.restoreAll();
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

test('disrupted, then a stale feed: "Inconnu" with the cause after 3 minutes, "restored" once at the next good read', async () => {
  const gladys = createdGladys();
  const blue = `${LINES_ID}:line_501_status`;
  const blueMessage = `${LINES_ID}:line_501_message`;
  const other = `${LINES_ID}:line_701_message`;
  stubFetch({ [ALERTS]: alertsFeed([lineAlert('501')]) });
  await poll(gladys, LINES_ID);

  const elevenMinutesAgo = Math.floor(Date.now() / 1000) - 11 * 60;
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([], elevenMinutesAgo) });
  // Two minutes: the last status stands, as for any failure.
  for (let i = 1; i < OUTAGE_POLLS; i += 1) {
    assert.ok((await poll(gladys, LINES_ID)) instanceof StaleFeedError);
  }
  assert.equal(lastText(gladys, blue), 'Perturbé');
  // Three: every line unknown, the cause in its message and the status line.
  assert.ok((await poll(gladys, LINES_ID)) instanceof StaleFeedError);
  assert.equal(lastText(gladys, blue), 'Inconnu');
  assert.match(lastText(gladys, blueMessage), /flux des alertes Kingston est figé/);
  assert.match(lastText(gladys, other), /flux des alertes Kingston est figé/);
  const status = describeStatus(gladys, config);
  assert.match(status.message.en, /alerts feed has stopped updating/);

  // Back to a fresh feed without the alert: the line did come back meanwhile.
  assert.deepEqual(gladys.sceneEvents, []);
  restoreFetch();
  stubFetch({ [ALERTS]: alertsFeed([]) });
  for (let i = 0; i < 3; i += 1) await poll(gladys, LINES_ID);
  assert.equal(lastText(gladys, blue), 'Normal');
  assert.deepEqual(lineEventsOf(gladys), ['501 restored']);
});

// --- I2: a source that keeps failing -------------------------------------------

test('an outage takes three failures in a row, and three minutes since the first', () => {
  const failure = (key, now) => recordReadFailure(key, null, now);
  const no = { entered: false, inOutage: false, long: false };
  // Every 30 seconds: a hole of a minute and a half is not one.
  for (let now = 0; now < 180_000; now += 30_000) assert.deepEqual(failure('a', now), no);
  assert.deepEqual(failure('a', 180_000), { entered: true, inOutage: true, long: false });
  const later = { entered: false, inOutage: true };
  assert.deepEqual(failure('a', LONG_FAILURE_MS - 1), { ...later, long: false });
  assert.deepEqual(failure('a', LONG_FAILURE_MS), { ...later, long: true });

  // Two failures are not one, however far apart: the third is.
  failure('b', 0);
  assert.deepEqual(failure('b', LONG_FAILURE_MS), no);
  assert.equal(failure('b', LONG_FAILURE_MS + 1).entered, true);

  // A tick may be a little early, and a good read starts the count again.
  for (const now of [0, 1]) failure('c', now);
  assert.equal(failure('c', OUTAGE_AFTER_MS - 1).inOutage, false);
  assert.equal(recordReadSuccess('c'), false);
  for (const now of [0, 1]) failure('c', OUTAGE_AFTER_MS + now);
  assert.equal(failure('c', 2 * OUTAGE_AFTER_MS - 1).inOutage, false);
  assert.equal(failure('c', 2 * OUTAGE_AFTER_MS).entered, true);
  assert.equal(recordReadSuccess('c'), true);
});

test('an outage is explained by its last failure, not by an earlier one', () => {
  const paused = { en: 'Paused.', fr: 'En pause.' };
  const refused = { en: 'Refused.', fr: 'Refusé.' };
  recordReadFailure('a', { userMessage: paused }, 0);
  recordReadFailure('a', { userMessage: paused }, 1);
  recordReadFailure('a', { userMessage: refused }, OUTAGE_AFTER_MS);
  assert.deepEqual(outageOf(['a']), { keys: ['a'], userMessage: refused });
  recordReadFailure('a', new Error('HTTP 500'), OUTAGE_AFTER_MS + 1);
  assert.equal(outageOf(['a']).userMessage, undefined);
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
  // Two minutes: the last values stand (one timeout must not blank a board).
  for (let i = 1; i < OUTAGE_POLLS; i += 1) await poll(gladys, STOP_ID);
  assert.equal(lastState(gladys, `${STOP_ID}:departure_1`), 2);
  assert.equal(reports, 0);
  // Three: unknown everywhere, and the status line told.
  const err = await poll(gladys, STOP_ID);
  assert.ok(err instanceof Error);
  assert.equal(calls.length, 3, 'the paused source is not asked each time');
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

test('a frozen TripUpdates feed shows 999 and "no data" after three minutes (r1, M2)', async () => {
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
  for (let i = 0; i < OUTAGE_POLLS; i += 1) {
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
  for (let i = 0; i < OUTAGE_POLLS; i += 1) {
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

test('a line that changes during an outage is announced once, at the first good read', async () => {
  const disrupted = { [ALERTS]: alertsFeed([lineAlert('501')]) };
  const normal = { [ALERTS]: alertsFeed([]) };
  for (const [before, after, expected] of [
    [normal, disrupted, ['501 disrupted']],
    [disrupted, normal, ['501 restored']],
    [disrupted, disrupted, []],
    [normal, normal, []],
  ]) {
    for (const failures of [OUTAGE_POLLS, 30]) {
      clearSceneMemory();
      clearOutages();
      clearStateCache();
      const gladys = createdGladys();
      stubFetch(before);
      await poll(gladys, LINES_ID);
      stubFetch({ [ALERTS]: { status: 503, body: 'down' } });
      for (let i = 0; i < failures; i += 1) await poll(gladys, LINES_ID);
      assert.equal(lastText(gladys, `${LINES_ID}:line_501_status`), 'Inconnu');
      stubFetch(after);
      for (let i = 0; i < 3; i += 1) assert.equal(await poll(gladys, LINES_ID), 'ok');
      assert.deepEqual(lineEventsOf(gladys), expected);
    }
  }
});

// --- The scenes and the other devices, across a failure -------------------------

/** The source with one vehicle at the stop, this many minutes away. */
const busIn = (minutes) => {
  const now = Math.floor(Date.now() / 1000);
  const departure = { time: now + minutes * 60 };
  return {
    [TRIPS]: encodeFeed({
      timestamp: now,
      entities: [
        {
          tripUpdate: {
            trip: { tripId: 'T1', routeId: '12' },
            stopTimeUpdates: [{ stopId: '00345', stopSequence: 5, departure }],
          },
        },
      ],
    }),
  };
};
const FAILING = { [TRIPS]: { status: 503, body: 'down' } };

/** Poll the stop a minute later, its source asked again. */
async function read(gladys, routes) {
  clearRealtimeCache();
  stubFetch(routes);
  return poll(gladys, STOP_ID);
}

const thresholdsOf = (gladys) =>
  gladys.sceneEvents
    .filter(({ data }) => data.tracking !== 'all')
    .map(({ data }) => data.threshold);

test('a hole of 5 minutes loses no approach, a longer one announces none late', async () => {
  for (const [failures, expected] of [
    [3, ['5', '10', '3']],
    [5, ['5', '10', '3']],
    [6, ['3']],
  ]) {
    clearSceneMemory();
    clearOutages();
    const gladys = createdGladys();
    // Due in 12 minutes, then 4 after the hole: 10 and 5 are crossed in it.
    assert.equal(await read(gladys, busIn(12.5)), 'ok');
    for (let i = 0; i < failures; i += 1) await read(gladys, FAILING);
    assert.equal(await read(gladys, busIn(4.5)), 'ok');
    await read(gladys, busIn(3.5));
    await read(gladys, busIn(3.5));
    assert.deepEqual(thresholdsOf(gladys), expected, `${failures} failures`);
  }
});

test('a vehicle gone during a failure is not announced when the source is back', async () => {
  const gladys = createdGladys();
  for (const failures of [1, 3]) {
    clearSceneMemory();
    clearOutages();
    await read(gladys, busIn(3.5));
    for (let i = 0; i < failures; i += 1) await read(gladys, FAILING);
    assert.equal(await read(gladys, busIn(-0.2)), 'ok');
    assert.deepEqual(thresholdsOf(gladys), [], `${failures} failures`);
  }

  // Seen again since the failure: its marks were crossed between two good reads.
  clearSceneMemory();
  await read(gladys, busIn(3.5));
  await read(gladys, FAILING);
  await read(gladys, busIn(3.5));
  await read(gladys, busIn(-0.2));
  assert.deepEqual(thresholdsOf(gladys), ['1', '2']);
});

test('Gladys refusing the states is no outage of the source', async () => {
  const gladys = createdGladys();
  const accept = gladys.publishStates;
  const refuse = async () => {
    throw new Error('Gladys is restarting');
  };
  gladys.publishStates = refuse;
  for (let i = 0; i < OUTAGE_POLLS + 1; i += 1) {
    const err = await read(gladys, busIn(12.5));
    assert.ok(err instanceof PublishError);
    assert.equal(err.message, 'Gladys is restarting');
  }
  const key = STOP_ID;
  assert.deepEqual(outageOf([key]).keys, []);
  // The source fails: its outage, whatever Gladys does, and over at the first good read.
  for (let i = 0; i < OUTAGE_POLLS; i += 1) {
    assert.ok(!((await read(gladys, FAILING)) instanceof PublishError));
  }
  assert.deepEqual(outageOf([key]).keys, [key]);
  assert.ok((await read(gladys, busIn(12.5))) instanceof PublishError);
  assert.deepEqual(outageOf([key]).keys, []);
  gladys.publishStates = accept;
  assert.equal(await read(gladys, busIn(12.5)), 'ok');
});

test('one stop in error: the other one reads, and starts its scenes', async () => {
  const other = 'NOWHERE1';
  const gladys = createdGladys();
  gladys.devices.push({
    external_id: `transit-stop:${other}`,
    name: 'Unknown stop',
    params: [
      { name: 'stop_code', value: other },
      { name: 'routes', value: '' },
    ],
  });
  for (const minutes of [12.5, 11.5, 10.5, 9.5, 8.5, 7.5]) {
    assert.equal(await read(gladys, busIn(minutes)), 'ok');
    assert.ok((await poll(gladys, `transit-stop:${other}`)) instanceof Error);
  }
  assert.deepEqual(thresholdsOf(gladys), ['10']);
  assert.deepEqual(outageOf([STOP_ID, `transit-stop:${other}`]).keys, [`transit-stop:${other}`]);
  assert.equal(describeStatus(gladys, config).connected, true);
});
