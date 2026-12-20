// -----------------------------------------------------------------------------
// The transit network this integration serves: Kingston Transit, the bus
// service of the City of Kingston (Ontario), with its Express routes.
//
// Everything that names the operator, its feeds or its lines lives here, so
// the rest of the code reads "the network", "the bike share", "the lines" —
// and the sister integrations (TransLink, OC Transpo, RTC Québec, TTC,
// Calgary Transit, ETS Edmonton, YRT, MiWay, London) differ from this one by
// this file, their gtfs/ folder and their texts, not by their logic.
//
// The City of Kingston Open Data Licence 1.0 excludes the names, crests,
// logos and official symbols of the City: no displayed name carries the
// operator's brand, only the city's name ("Kingston – Princess / Parkway").
// -----------------------------------------------------------------------------

/**
 * The City of Kingston real-time server: open GTFS-Realtime feeds, no key,
 * HTTPS. Listed in the Open Data Kingston catalogue under the City of
 * Kingston Open Data Licence 1.0 (checked 2026-12-20).
 */
const FEEDS = 'https://api.cityofkingston.ca/gtfs-realtime';

/** Words of the stop names that stay in capitals once tidied. */
const ACRONYMS = new Set(['KGH', 'CFB', 'SLC', 'LCVI', 'EB', 'WB', 'NB', 'SB', 'II', 'III']);

/**
 * A name of the feed written in capitals, as riders read it on the signs.
 * Kingston writes its names in mixed case ("Princess / Parkway"): they are
 * kept as they come.
 * @param {string} text
 */
export function tidyName(text) {
  const value = String(text ?? '').trim();
  if (/[a-z]/.test(value)) return value;
  return value
    .toLowerCase()
    .replace(/(^|[\s/(&-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
    .replace(/\b\p{L}+\b/gu, (word) =>
      ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word,
    );
}

/**
 * A Kingston stop name ("Princess / Parkway", "First Canada Avenue (West side
 * of Division)"), spaces folded.
 * @param {string} text
 */
export function stopNameOf(text) {
  return tidyName(String(text ?? '').replace(/\s+/g, ' '));
}

/** The longest alert text read before tidying: the message is cut at 500 anyway. */
const MAX_ALERT_TEXT = 2_000;

/**
 * A Kingston alert text: paragraphs and lists joined by CR LF ("…the
 * following stops:\r\n\r\n- Stop 00283 Division / York"), read as one line.
 * @param {unknown} text
 */
export function flattenAlertText(text) {
  return String(text ?? '')
    .slice(0, MAX_ALERT_TEXT)
    .replace(/\s+/g, ' ')
    .trim();
}

/** How many stop numbers a generated "stop closed" text names at most. */
const MAX_CLOSED_STOPS = 5;

/**
 * The text of a stop alert the feed left without any: Kingston publishes its
 * long-running stop closures (effect NO_SERVICE, one route and one stop per
 * informed entity) with neither title nor description. The stop numbers are
 * the ones on the signs.
 * @param {{ informedEntities?: { routeId?: string, stopId?: string }[] }} alert
 */
export function closedStopsText(alert) {
  const stops = [
    ...new Set(
      (alert.informedEntities ?? [])
        .filter((entity) => entity?.stopId)
        .map((entity) => String(entity.stopId)),
    ),
  ];
  if (stops.length === 0) return [];
  const listed = stops.slice(0, MAX_CLOSED_STOPS).join(', ');
  const more = stops.length > MAX_CLOSED_STOPS ? '…' : '';
  const plural = stops.length > 1;
  return [
    { language: 'en', text: `${plural ? 'Stops' : 'Stop'} not served: ${listed}${more}` },
    {
      language: 'fr',
      text: `${plural ? 'Arrêts' : 'Arrêt'} non desservi${plural ? 's' : ''} : ${listed}${more}`,
    },
  ];
}

/** GTFS-Realtime Alert.Effect NO_SERVICE: a stop alert of that effect is a closure. */
const NO_SERVICE = 1;

export const NETWORK = {
  /** The operator, as the displayed names call it: the city, never the brand. */
  operator: 'Kingston',
  /** The device names start with it: "Kingston – Princess / Parkway". */
  stopPrefix: 'Kingston – ',
  /** The language of the texts when the user did not choose one. */
  defaultLanguage: 'en',
  /**
   * Kingston stop numbers have five characters ("00283", "09046", "S02077"):
   * a number typed without its leading zeros ("283") finds its stop, an exact
   * match first (a few old stops have 3 or 4 digits: "445").
   */
  stopCodeDigits: 5,

  /**
   * The static GTFS the stop table (gtfs/stops.json, gtfs/routes.json) is
   * generated from, by `npm run update-stops`: the City's own archive, on the
   * same server as the real-time feeds (Mobility Database mdb-733).
   */
  gtfs: {
    url: 'https://api.cityofkingston.ca/gtfs/gtfs.zip',
    // The terms the redistributed stop table stays under; written into gtfs/*.json.
    termsUrl:
      'https://www.cityofkingston.ca/documents/10180/144997/CityofKingston_OpenDataLicense.pdf',
    stopName: (row) => stopNameOf(row.stop_name),
    // Kingston publishes no stop_code: the stop_id IS the number on the sign
    // and in the City's alerts ("Stop 00283 Division / York"). An "S" prefix
    // is part of it ("S09046" and "09046" are two different stops).
    stopCode: (row) => row.stop_id,
    // The bus garage is a stop of the feed, never one of a rider.
    keepStop: (row) => !/\bgarage\b/i.test(row.stop_name ?? ''),
    // Every route is in the TripUpdates.
    scheduleOnlyRoutes: [],
    // The short names are the numbers riders read ("19A", "N1"): the generic
    // label does it.
    routeLabel: () => null,
  },

  /** Transitous ids are the GTFS ids behind this prefix: `ca-on-Kingston-Transit_S02077`. */
  transitousPrefix: 'ca-on-Kingston-Transit_',

  /**
   * The Kingston real time, open: no key, no account. The GTFS-Realtime
   * TripUpdates cover every route with the stop_ids, trip_ids and route_ids
   * of the static GTFS (2026-12-20: 203 of 203 stop_ids of the feed in the
   * table). The alerts are the GTFS-Realtime protobuf, same header.
   */
  realtime: {
    keyless: true,
    keyLabel: null,
    portal: 'https://opendatakingston.cityofkingston.ca/pages/a61191f75cc8422981d027d23c071e8f',
    tripUpdatesUrl: `${FEEDS}/tripupdates.pb`,
    alertsUrl: `${FEEDS}/alerts.pb`,
    /**
     * Kingston names a route AND its stops in a detour alert, and a closed
     * stop with its route: an alert naming a stop of a watched route counts
     * as a notice for the route, never as a disruption. A route-wide alert
     * (route without stop) keeps its own status.
     */
    stopAlertsAsNotices: true,
    /**
     * The request of one feed: nothing to add.
     * @param {string} url
     */
    authorize: (url) => ({ url, headers: {} }),
    /**
     * Kingston alerts have no title: the description, in paragraphs, is the
     * message, flattened to one line. A stop closure without any text gets
     * the numbers of its stops.
     * @param {{ timestamp: number, alerts: object[] }} feed
     */
    tidyAlerts: (feed) => ({
      ...feed,
      alerts: feed.alerts.map((alert) => {
        const flatten = (list) =>
          (list ?? [])
            .map((entry) => ({ ...entry, text: flattenAlertText(entry?.text) }))
            .filter((entry) => entry.text);
        const headerText = flatten(alert.headerText);
        const descriptionText = flatten(alert.descriptionText);
        if (
          headerText.length === 0 &&
          descriptionText.length === 0 &&
          alert.effect === NO_SERVICE
        ) {
          return { ...alert, headerText: closedStopsText(alert), descriptionText };
        }
        return { ...alert, headerText, descriptionText };
      }),
    }),
  },

  /**
   * The Kingston Express routes whose alerts make the "lines" device, one
   * per direction as the GTFS has them (501 and 502 run the same corridor
   * both ways). `routeIds` are the GTFS route_id values. The `id` keys are
   * forever: Gladys keys the features, the history and the scenes on them.
   */
  lines: ['501', '502', '601', '602', '701', '702', '801', '802'].map((id) => ({
    id,
    routeIds: [id],
    name: { en: `${id} Express`, fr: `${id} Express` },
  })),
  /** "Express" in the device and widget names. */
  linesName: { en: 'Express', fr: 'Express' },

  /** No docked bike share in the City's open data. */
  bike: null,

  /**
   * The attribution statement the City of Kingston Open Data Licence asks
   * for, shown in the status line while the data is displayed.
   */
  attribution: {
    en: 'Contains information licensed under the Open Data Licence – City of Kingston.',
    fr: 'Contient des informations sous licence Open Data Licence – City of Kingston.',
  },

  /** The search example of the "Find a stop" answers: a network landmark. */
  examples: { search: 'Cataraqui' },
};
