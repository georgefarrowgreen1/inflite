// Invented answers from the services that issue official warnings, for the time they're asked at. Over London, a yellow rain
// warning in force that took another's place, and an amber thunderstorm warning tomorrow. Over Bristol, a yellow wind warning,
// given out twice. By the sea at Bacton, a flood warning. In New York, a wind advisory. And some that must never show.
export const HOUR = 36e5, LONDON = { lat: 51.51, lon: -.13 }, BRISTOL = { lat: 51.45, lon: -2.59 }, BACTON = { lat: 52.86, lon: 1.47 }, NEW_YORK = { lat: 40.71, lon: -74.01 }, BERLIN = { lat: 52.52, lon: 13.4 };
export const box = (s: number, w: number, n: number, e: number) => `${s},${w} ${s},${e} ${n},${e} ${n},${w} ${s},${w}`;
const iso = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, '+00:00');
export interface Alert { msgType?: string; status?: string; references?: string; level?: string; type?: string; event?: string; onset?: number; expires?: number; polygon?: string | null; headline?: string; description?: string; instruction?: string; impacts?: string[]; area?: string; sender?: string; web?: string; language?: string }
/** One of MeteoAlarm's. */
export const alert = (id: string, now: number, o: Alert = {}) => ({ uuid: `u-${id}`, alert: { identifier: id, msgType: o.msgType ?? 'Alert', status: o.status ?? 'Actual', scope: 'Public', sent: iso(o.onset ?? now), ...(o.references ? { references: o.references } : {}), info: [{
  language: o.language ?? 'en-GB', category: ['Met'], event: o.event ?? 'Yellow wind warning', onset: iso(o.onset ?? now), expires: iso(o.expires ?? now + 5 * HOUR), headline: o.headline, description: o.description ?? '', instruction: o.instruction ?? '', senderName: o.sender ?? 'UK Met Office', web: o.web ?? 'https://weather.example/warnings',
  parameter: [{ valueName: 'awareness_level', value: o.level ?? '2; yellow; Moderate' }, { valueName: 'awareness_type', value: o.type ?? '1; Wind' }, ...(o.impacts ?? []).map((value) => ({ valueName: 'impacts', value }))],
  area: [{ areaDesc: o.area ?? 'London & South East England', ...(o.polygon === null ? { geocode: [{ valueName: 'EMMA_ID', value: 'UK001' }] } : { polygon: [o.polygon ?? box(51.3, -.5, 51.7, .3)] }) }] }] } });
export function ukFeed(now: number) {
  const over = (o: Alert): Alert => ({ onset: now - HOUR / 2, expires: now + 8 * HOUR, polygon: box(51.35, -2.75, 51.55, -2.45), area: 'South West England', headline: 'Strong winds may cause some disruption.', ...o });
  return { warnings: [
    alert('ldn-rain', now, { msgType: 'Update', references: 'https://weather.example,ldn-rain-old,2026-01-01T00:00:00+00:00', type: '10; Rain', event: 'Yellow rain warning', onset: now - HOUR, headline: 'Heavy rain may lead to some flooding and travel disruption.', description: 'Rain will turn heavy this afternoon.\n\nIt will ease by the evening.', instruction: 'Check road conditions\nbefore you travel.', impacts: ['Spray and flooding could make journeys longer', 'Some interruption to power is possible'] }),
    alert('ldn-rain-old', now, { type: '10; Rain', event: 'Yellow rain warning', onset: now - 2 * HOUR, headline: 'An earlier rain warning.' }),
    alert('ldn-storm', now, { level: '3; orange; Severe', type: '3; Thunderstorm', event: 'Amber thunderstorm warning', onset: now + 24 * HOUR, expires: now + 33 * HOUR, headline: 'Thunderstorms could bring flooding.' }),
    alert('ldn-over', now, { type: '4; Fog', event: 'Yellow fog warning', onset: now - 9 * HOUR, expires: now - HOUR }), alert('ldn-green', now, { level: '1; green; Minor', event: 'Minor wind' }),
    alert('ldn-cancel', now, { msgType: 'Cancel' }), alert('ldn-test', now, { status: 'Test' }), alert('ldn-lifted', now, { event: 'Cancelled: yellow wind warning' }), alert('ldn-nomap', now, { type: '2; snow-ice', event: 'Yellow snow warning', polygon: null }),
    alert('brs-wind', now, over({})), alert('brs-wind-again', now, over({})),
  ] };
}
export const nwsAlerts = (now: number) => {
  const one = (id: string, o: object = {}) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-74.06, 40.68], [-73.93, 40.68], [-73.93, 40.88], [-74.06, 40.88], [-74.06, 40.68]]] }, properties: { id, status: 'Actual', messageType: 'Alert', severity: 'Moderate', event: 'Wind Advisory', headline: 'Wind Advisory issued October 19 at 3:00AM EDT by NWS', description: '* WHAT...West winds 20 to 30 mph\nwith gusts up to 50 mph.\n\n* WHERE...New York (Manhattan).', instruction: 'Use extra caution when driving.', onset: iso(now - HOUR), effective: iso(now - HOUR), ends: iso(now + 6 * HOUR), expires: iso(now + 6 * HOUR), areaDesc: 'New York (Manhattan)', ...o } });
  return { type: 'FeatureCollection', features: [one('nws-1'), one('nws-over', { ends: iso(now - HOUR), expires: iso(now - HOUR) }), one('nws-cancel', { messageType: 'Cancel' }), one('nws-test', { status: 'Test' })] };
};
/** Each flood area's outline: one that takes Bacton in, one 10 km off, and one that Bacton isn't in but is within 3 km of. */
const ring = (s: number, w: number, n: number, e: number) => [[w, s], [e, s], [e, n], [w, n], [w, s]], AREAS: Record<string, number[][]> = { '054FWCBACTN': ring(52.84, 1.43, 52.88, 1.51), '054WAFARAWY': ring(52.93, 1.6, 52.97, 1.7), '054WAFNEARX': ring(52.88, 1.43, 52.9, 1.51) };
/** The middle of each, as their list of every area has it. */
const MIDDLES: Record<string, [number, number]> = { '054FWCBACTN': [52.86, 1.47], '054WAFARAWY': [52.95, 1.65], '054WAFNEARX': [52.89, 1.47] };
export const flood = (id: string, severityLevel: number, now: number, o: object = {}) => ({ description: 'North Norfolk coast at Bacton', floodArea: { notation: id, label: 'The coast' }, floodAreaID: id, message: 'High tides and strong winds are expected.\n\nAvoid the sea front.', severityLevel, timeRaised: new Date(now - 3 * HOUR).toISOString().slice(0, 19), timeSeverityChanged: new Date(now - 2 * HOUR).toISOString().slice(0, 19), ...o });
export const eaFloods = (now: number) => ({ items: [flood('054WAFARAWY', 3, now, { description: 'Sea Palling to Winterton' }), flood('054FWCBACTN', 2, now), flood('054FWCOLD01', 4, now)] });
export const eaOutline = (id: string) => ({ type: 'FeatureCollection', features: AREAS[id] ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [AREAS[id]] } }] : [] });

/** What answers for all three at a moment, or for some of them otherwise. What it's not asked for is undefined, as online() has it. */
export function feeds(now: number, o: { uk?: unknown; nws?: unknown; floods?: unknown; areas?: unknown; outline?: (id: string) => unknown } = {}): (u: URL) => unknown {
  return (u) => {
    if (u.hostname === 'feeds.meteoalarm.org') return u.pathname.endsWith('feeds-united-kingdom') ? 'uk' in o ? o.uk : ukFeed(now) : { warnings: [] };
    if (u.hostname === 'api.weather.gov') return 'nws' in o ? o.nws : u.searchParams.get('point') === `${NEW_YORK.lat},${NEW_YORK.lon}` ? nwsAlerts(now) : new Response('{}', { status: 400 });
    if (u.hostname !== 'environment.data.gov.uk') return undefined; if (u.pathname.endsWith('/floodAreas')) return 'areas' in o ? o.areas : { items: Object.entries(MIDDLES).map(([notation, [lat, long]]) => ({ notation, lat, long })) }; const id = /floodAreas\/([^/]+)\/polygon$/.exec(u.pathname)?.[1];
    return id ? (o.outline ?? eaOutline)(id) : 'floods' in o ? o.floods : eaFloods(now);
  };
}
