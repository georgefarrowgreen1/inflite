// Read-only data for Local chat. This route accepts no prompt, conversation
// ID or model output. Keep the upstream routes and the response fields fixed.
import { loadHiveWeather, normalizeUkPostcode, weatherLocation } from './hive-weather.js';
import { placeName } from '../public/hive/roof/weather-intent.js';

const invalid = () => { throw Object.assign(Error('Choose a supported InFlite lookup.'), { code: 'invalid_lookup', status: 400 }); };
const keys = (item, ...allowed) => item && typeof item === 'object' && !Array.isArray(item) &&
  Object.keys(item).length === allowed.length && allowed.every(key => Object.hasOwn(item, key));
const label = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 100) : '';
const number = value => Number.isFinite(value) ? value : null;
const unavailable = { state: 'unavailable' };

async function weather(body, card, options) {
  let intent, location, savedName;
  if (keys(body, 'app')) {
    // Today's Weather card identifies the first synced place. Its handful
    // of hourly samples cannot stand in for tomorrow's full-day forecast.
    const value = await card();
    if (value?.state === 'empty') return { state: 'location_required' };
    const place = value?.place;
    location = weatherLocation({ latitude: place?.lat, longitude: place?.lon });
    if (!location) return unavailable;
    savedName = label(place.name) || 'Your saved place';
    intent = { kind: 'coordinates' };
  } else if (keys(body, 'app', 'location') && keys(body.location, 'latitude', 'longitude')) {
    location = weatherLocation(body.location);
    if (!location) invalid();
    intent = { kind: 'coordinates' };
  } else if (keys(body, 'app', 'postcode') && normalizeUkPostcode(body.postcode)) {
    intent = { kind: 'postcode', postcode: normalizeUkPostcode(body.postcode) };
  } else if (keys(body, 'app', 'place') && typeof body.place === 'string' && placeName(body.place) === body.place) {
    intent = { kind: 'place', name: body.place };
  } else invalid();
  const result = await loadHiveWeather(intent, { ...options, location, allowDaily: true });
  if (result.state !== 'ready') return result;
  const { place, timezone, fetchedAt, current, days } = result.forecast;
  return { state: 'ready', place: savedName || place, timezone, fetchedAt, current, days };
}

async function calendar(body, read) {
  const { from, to, date } = body;
  const hour = 3600000;
  if (!keys(body, 'app', 'from', 'to', 'date') || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) ||
      from < Date.now() - 26 * hour || from > Date.now() + 26 * hour || to - from < 23 * hour || to - from > 25 * hour ||
      typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      Math.abs(Date.parse(date) - from) > 14 * hour) invalid();
  const tomorrow = new Date(Date.parse(date) + 24 * hour).toISOString().slice(0, 10);
  const lookup = (path, query) => read({ path, method: 'POST', body: JSON.stringify(query) }, 512 * 1024);
  const [own, subscribed] = await Promise.all([
    lookup('today/organise/list', { kind: 'calendar', from, to, fromDate: date, toDate: tomorrow, limit: 40 }),
    lookup('today/organise/calendar-events', { from, to }),
  ]);
  const records = Array.isArray(own?.records) ? own.records : null;
  const external = Array.isArray(subscribed?.events) ? subscribed.events : null;
  if (!records && !external) return unavailable;
  const events = [];
  let partial = !records || !external || !!own.cursor || !!subscribed.warnings?.length || external.length >= 1000;
  for (const item of [...(records || []), ...(external || [])]) {
    const title = label(item?.title) || 'Untitled event';
    if (item?.allDay && item.startDate < tomorrow && item.endDate > date) {
      events.push({ title, allDay: true });
    } else if (item?.allDay === false && Number.isFinite(item.start) && Number.isFinite(item.end) && item.start < to && item.end > from) {
      events.push({ title, start: item.start, end: item.end });
    } else if (item?.allDay !== true) partial = true;
  }
  events.sort((a,b) => (a.start ?? 0) - (b.start ?? 0));
  return { state: 'ready', events: events.slice(0, 20), partial: partial || events.length > 20 };
}

export async function localAppData(body, { read, send, signal }) {
  const { app } = body;
  const card = async () => (await read({ path: 'today/cards', query: new URLSearchParams({ only: app }) }, 65536))?.cards?.[app];
  if (app === 'weather') return weather(body, card, { send, signal });
  if (app === 'calendar') return calendar(body, read);
  if (!['fitness', 'markets'].includes(app) || !keys(body, 'app')) invalid();
  const data = await card();
  if (data?.state === 'empty') return { state: 'empty' };
  if (data?.state !== 'ok') return unavailable;
  if (app === 'markets') return {
    state: 'ready', owned: number(data.owned), value: number(data.value), traded: data.traded === true,
    change: number(data.change), pct: number(data.pct), missing: data.leftOut?.length || 0,
  };
  const workoutWindow = data.kind === 'session' && !data.best?.poor && Number.isSafeInteger(data.best?.start) &&
    Number.isSafeInteger(data.best?.end) && data.best.end > data.best.start
    ? { start:data.best.start, end:data.best.end } : null;
  const workout = value => value ? { name: label(value.name), secs: number(value.secs) } : null;
  return {
    state: 'ready', kind: data.kind, day: label(data.day), session: workout(data.session),
    next: data.next ? { ...workout(data.next), day: label(data.next.day) } : null,
    event: label(data.event?.name), window: workoutWindow, best: !data.best?.poor ? label(data.best?.span) : '',
    done: data.done ? { ...workout(data.done), dist: number(data.done.dist), miles: data.units === 'imperial' } : null,
  };
}
