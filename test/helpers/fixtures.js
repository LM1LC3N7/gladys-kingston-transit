// -----------------------------------------------------------------------------
// Payloads shared by the suites. The Transitous ones follow
// api.transitous.org (trimmed to the fields the integration reads); the
// alerts are GTFS-Realtime, encoded by the test encoder.
//
// Stops are network landmarks of the stop table (gtfs/stops.json), where the
// stop code is the stop_id (five characters, leading zeros kept, an "S"
// prefix part of the code):
//   00345    Brock / Regent      (the tests make the 12 and the 2 call there)
//   S02078   Cataraqui Centre    (the 3)
//   S02077   Cataraqui Centre    (Express 501 calls there)
//   S02079   Cataraqui Centre
//   00436    Union / Beverley    (the test house, near Queen's University)
// "Cataraqui Centre" names eight bays: the device names carry the code.
// The routes the tests make call there (17, 2, 3, 34, 501, 602…) are
// synthetic. The Express routes of the lines device are 501, 502, 601, 602,
// 701, 702, 801 and 802.
// -----------------------------------------------------------------------------

import { encodeFeed } from './gtfsRealtimeEncoder.js';
import { NETWORK } from '../../src/network.js';

// --- Service alerts ------------------------------------------------------------

/** The route_id of a line of NETWORK.lines. */
export const routeOf = (lineId) => NETWORK.lines.find((line) => line.id === lineId).routeIds[0];

/** An alert about a whole route (no stop named). */
export function lineAlert(lineId, text = '501 Express: detour on Wellington Rd.', extra = {}) {
  return {
    effect: 1, // NO_SERVICE
    severity: 3,
    informedEntities: [{ agencyId: '1', routeId: routeOf(lineId) }],
    headerText: [{ text, language: 'en' }],
    ...extra,
  };
}

/**
 * An alerts feed, encoded as Kingston serves it (GTFS-Realtime protobuf).
 * Dated now by default: a feed older than 10 minutes makes every line unknown
 * (src/api/lines.js).
 */
export function alertsFeed(alerts = [], timestamp = Math.floor(Date.now() / 1000)) {
  return encodeFeed({
    timestamp,
    entities: alerts.map((alert, index) => ({ id: `alert-${index}`, alert })),
  });
}

// --- Transitous ---------------------------------------------------------------

/**
 * /v5/stoptimes for one stop: departures `minutes` from `now` (ms). The
 * default route is the 12, leaving from Brock / Regent.
 */
export function stopTimesPayload(now, entries) {
  const iso = (ms) => new Date(ms).toISOString();
  const prefix = NETWORK.transitousPrefix;
  return {
    stopTimes: entries.map(
      (
        {
          minutes,
          routeId = '12',
          shortName = '12',
          headsign = 'Downtown',
          stopId = '00345',
          delayMinutes = 0,
          cancelled = false,
          realTime = false,
          pickupType = 'NORMAL',
        },
        index,
      ) => ({
        place: {
          name: 'Brock / Regent',
          stopId: `${prefix}${stopId}`,
          departure: iso(now + (minutes + delayMinutes) * 60_000),
          scheduledDeparture: iso(now + minutes * 60_000),
          pickupType,
        },
        realTime,
        headsign,
        tripId: `20261011_04:31_${prefix}T${index}`,
        routeId: `${prefix}${routeId}`,
        routeShortName: shortName,
        cancelled,
        tripCancelled: false,
      }),
    ),
  };
}
