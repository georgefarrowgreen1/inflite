import { bodyUpTo } from './body.js';
import { requestsWeatherLocation } from '../public/hive/roof/intent.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const FORECAST_DAYS = 7;
const MAX_HOURS = 24;
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const POSTCODE_LOOKUP = 'https://api.postcodes.io/postcodes/';
const SOURCE = Object.freeze({ title: 'InFlite Weather · Open-Meteo', url: 'https://inflite.ai/weather/' });
const POSTCODE = '(?:GIR\\s*0AA|[A-Z]{1,2}\\d[A-Z0-9]?\\s*\\d[A-Z]{2})';
const UK_POSTCODE = new RegExp('^' + POSTCODE + '$', 'i');
const WEATHER = /\b(?:weather|forecast|rain(?:y|ing)?|snow(?:y|ing)?|temperature|humidity|wind(?:y)?|sunshine|cloud(?:y| cover))\b/i;
const TECHNICAL = /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:implement|fix|debug|build|deploy|write|refactor|test)\b|\b(?:weather|forecast)\s+(?:api|endpoint|component|schema|function|app (?:bug|issue))\b/i;
const PLACE = /^[\p{L}][\p{L}\p{M} .'’,-]{1,99}$/u;
const TIME_SUFFIX = /\s+(?:(?:right )?now|today|tonight|tomorrow(?: (?:morning|afternoon|evening))?|this (?:morning|afternoon|evening|weekend|week)|(?:on |next )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|(?:for )?the next \d{1,2} days)$/i;
const LOCATION_QUESTION = /\b(?:which|what) (?:city|town|place|location|post(?:al )?code|zip code)\b|\bwhere (?:are you|should (?:i|we) look|would you like (?:the|a) forecast)\b/i;

export function normalizeUkPostcode(value) {
  if (typeof value !== 'string' || !UK_POSTCODE.test(value.trim())) return null;
  const code = value.trim().toUpperCase().replace(/\s+/g, '');
  return code.slice(0, -3) + ' ' + code.slice(-3);
}

export function weatherLocation(value) {
  const { latitude, longitude } = value || {};
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 };
}

function placeName(value) {
  const text = value?.trim().replace(/[?!.,]+$/, '').replace(TIME_SUFFIX, '').trim();
  const quoted = /^(?:"([^"]+)"|“([^”]+)”|'([^']+)')$/.exec(text || '');
  const name = quoted ? quoted.slice(1).find(Boolean).trim() : text;
  if (!name || !PLACE.test(name) || /^(?:my|our|your|here|home|there|on|at|now|the next|this|next|today|tonight|tomorrow)\b/i.test(name)) return null;
  return name;
}

export function weatherIntent(prompt, previousPrompts = []) {
  if (typeof prompt !== 'string') return null;
  const message = prompt.trim();
  if (!message || message.length > 500 || /[\r\n\u0000-\u001f\u007f]/.test(message) || TECHNICAL.test(message)) return null;
  const previous = Array.isArray(previousPrompts) ? previousPrompts : [previousPrompts];
  const explicit = normalizeUkPostcode(message);
  if (explicit) return { kind: 'postcode', postcode: explicit };

  const recentWeather = previous.some(text => typeof text === 'string' && WEATHER.test(text));
  const last = previous.at(-1);
  const asksLocation = typeof last === 'string' && LOCATION_QUESTION.test(last);
  if (requestsWeatherLocation(message, previous)) return { kind: 'coordinates' };
  const unquoted = message.replace(/"[^"]+"|“[^”]+”|`[^`]+`/g, ' ');
  if (!WEATHER.test(unquoted)) {
    const name = recentWeather && asksLocation ? placeName(message) : null;
    return name ? { kind: 'place', name } : null;
  }
  // These words describe how to use Weather, and do not request real data.
  if (/^(?:how (?:do|can|does|should)|why|explain|compare (?:weather |forecast )?(?:models|providers)|what (?:does|do|is a))\b/i.test(message) &&
      !/\b(?:look up|check|find) the (?:latest |current )?(?:weather|forecast)\b/i.test(message)) return null;
  const candidates = [...message.matchAll(new RegExp('\\b' + POSTCODE + '\\b', 'gi'))].map(match => normalizeUkPostcode(match[0]));
  const postcodes = [...new Set(candidates)];
  if (postcodes.length > 1) return { kind: 'missing' };
  if (postcodes.length === 1) return { kind: 'postcode', postcode: postcodes[0] };
  const name = placeName(message.match(/\b(?:in|near|for|at)\s+(.+)$/i)?.[1]);
  return name ? { kind: 'place', name } : { kind: 'missing' };
}

async function jsonAt(send, url, signal, limit) {
  const response = await send(url.href, {
    signal, redirect: 'error', headers: { Accept: 'application/json', 'User-Agent': 'inflite.ai Hive Weather' },
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 404) return null;
    throw new Error('weather_source_unavailable');
  }
  const raw = await bodyUpTo(response, limit, { signal });
  if (raw === null) throw new Error('weather_source_too_large');
  return JSON.parse(raw);
}

const label = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
  : '';

async function lookupPostcode(postcode, send, signal) {
  const record = (await jsonAt(send, new URL(POSTCODE_LOOKUP + encodeURIComponent(postcode.replace(' ', ''))), signal, 12 * 1024))?.result;
  if (normalizeUkPostcode(record?.postcode) !== postcode) return null;
  const point = weatherLocation(record);
  if (!point) return null;
  const parish = label(record.parish);
  const name = (parish && !/unparished/i.test(parish) ? parish : '') || label(record.admin_ward) || label(record.admin_district);
  return { ...point, name: name ? postcode + ' · ' + name : postcode };
}

const folded = value => label(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const regionKeys = ['admin4', 'admin3', 'admin2', 'admin1', 'country', 'country_code'];

async function lookupPlace(name, send, signal) {
  const [locality, ...region] = name.split(',').map(part => part.trim()).filter(Boolean);
  const url = new URL(GEOCODE);
  url.search = new URLSearchParams({ name: locality, count: '8', language: 'en', format: 'json' });
  const data = await jsonAt(send, url, signal, 24 * 1024);
  const records = Array.isArray(data?.results) ? data.results.slice(0, 8) : [];
  const candidates = records.filter(record =>
    folded(record?.name) === folded(locality) && weatherLocation(record) &&
    region.every(part => regionKeys.some(key => folded(record[key]) === folded(part)))
  );
  if (!candidates.length) return null;
  const [first, second] = candidates.toSorted((a, b) => (b.population || 0) - (a.population || 0));
  if (second && (!(Number.isFinite(first.population) && first.population > 10_000) || first.population < (second.population || 1) * 3)) return null;
  return {
    ...weatherLocation(first),
    name: [...new Set([first.name, first.admin1, first.country].map(label).filter(Boolean))].join(', '),
  };
}

function forecastUrl(point) {
  const url = new URL(FORECAST);
  url.search = new URLSearchParams({
    latitude: point.latitude.toFixed(2), longitude: point.longitude.toFixed(2),
    current: 'temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,wind_gusts_10m',
    hourly: 'temperature_2m,weather_code,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_gusts_10m_max',
    forecast_days: String(FORECAST_DAYS), temperature_unit: 'celsius', wind_speed_unit: 'kmh',
    precipitation_unit: 'mm', timeformat: 'unixtime', timezone: 'auto',
  });
  return url;
}

const measurement = (value, minimum, maximum) =>
  Number.isFinite(value) && value >= minimum && value <= maximum ? value : null;
const codeRanges = [
  [[0], 'Clear'], [[1], 'Mainly clear'], [[2], 'Partly cloudy'], [[3], 'Overcast'],
  [[45, 48], 'Fog'], [[51, 53, 55], 'Drizzle'], [[56, 57], 'Freezing drizzle'],
  [[61, 63, 65], 'Rain'], [[66, 67], 'Freezing rain'], [[71, 73, 75, 77], 'Snow'],
  [[80, 81, 82], 'Rain showers'], [[85, 86], 'Snow showers'], [[95, 96, 99], 'Thunderstorms'],
];
const conditions = new Map(codeRanges.flatMap(([codes, text]) => codes.map(code => [code, text])));
const condition = value => conditions.get(value) ?? null;
const degrees = value => measurement(value, -100, 75);
const chance = value => measurement(value, 0, 100);
const precipitation = value => measurement(value, 0, 1000);
const wind = value => measurement(value, 0, 500);
const iso = milliseconds => new Date(milliseconds).toISOString();
function values(data, key, index) {
  const series = data?.[key];
  return Array.isArray(series) ? series[index] : null;
}

function shapeForecast(data, place, now) {
  if (!data || typeof data.timezone !== 'string' || data.timezone.length > 80) return null;
  let dayOf;
  try { dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: data.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  catch { return null; }
  const current = data.current;
  const observedAt = current?.time * 1000;
  if (typeof current?.time !== 'number' || !Number.isFinite(observedAt) ||
      observedAt < now - 45 * MINUTE || observedAt > now + 15 * MINUTE) return null;
  const temperatureC = degrees(current.temperature_2m);
  const currentCondition = condition(current.weather_code);
  if (temperatureC === null || !currentCondition) return null;
  const hours = [], days = [];
  const { hourly, daily } = data;
  const hourTimes = Array.isArray(hourly?.time) ? hourly.time.slice(0, FORECAST_DAYS * 24) : [];
  const dayTimes = Array.isArray(daily?.time) ? daily.time.slice(0, FORECAST_DAYS) : [];
  for (const [index, value] of hourTimes.entries()) {
    const time = value * 1000;
    if (typeof value !== 'number' || !Number.isFinite(time) || time < now - HOUR || time > now + MAX_HOURS * HOUR) continue;
    hours.push({
      at: iso(time), condition: condition(values(hourly, 'weather_code', index)),
      temperatureC: degrees(values(hourly, 'temperature_2m', index)),
      precipitationChance: chance(values(hourly, 'precipitation_probability', index)),
      precipitationMm: precipitation(values(hourly, 'precipitation', index)),
      windKmh: wind(values(hourly, 'wind_speed_10m', index)),
      windFromDegrees: measurement(values(hourly, 'wind_direction_10m', index), 0, 360),
      gustKmh: wind(values(hourly, 'wind_gusts_10m', index)),
    });
    if (hours.length === MAX_HOURS) break;
  }
  for (const [index, value] of dayTimes.entries()) {
    const time = value * 1000;
    if (typeof value !== 'number' || !Number.isFinite(time) || time < now - 2 * DAY || time > now + FORECAST_DAYS * DAY) continue;
    days.push({
      date: dayOf.format(time), condition: condition(values(daily, 'weather_code', index)),
      highC: degrees(values(daily, 'temperature_2m_max', index)),
      lowC: degrees(values(daily, 'temperature_2m_min', index)),
      precipitationChance: chance(values(daily, 'precipitation_probability_max', index)),
      precipitationMm: precipitation(values(daily, 'precipitation_sum', index)),
      gustKmh: wind(values(daily, 'wind_gusts_10m_max', index)),
    });
  }
  return {
    place, timezone: data.timezone, fetchedAt: iso(now),
    current: {
      at: iso(observedAt), condition: currentCondition, temperatureC,
      feelsLikeC: degrees(current.apparent_temperature),
      precipitationMm: precipitation(current.precipitation),
      windKmh: wind(current.wind_speed_10m), gustKmh: wind(current.wind_gusts_10m),
    },
    hours, days,
  };
}

export async function loadHiveWeather(intent, { location, send = fetch, signal, now } = {}) {
  if (!intent || intent.kind === 'missing') return { state: 'location_required' };
  const deadline = AbortSignal.timeout(8500);
  const bounded = signal ? AbortSignal.any([signal, deadline]) : deadline;
  try {
    bounded.throwIfAborted();
    let point;
    if (intent.kind === 'coordinates') {
      const coords = weatherLocation(location);
      if (!coords) return { state: 'location_required' };
      point = { ...coords, name: 'Near your current location' };
    } else if (intent.kind === 'postcode') {
      const postcode = normalizeUkPostcode(intent.postcode);
      if (postcode) point = await lookupPostcode(postcode, send, bounded);
    } else if (intent.kind === 'place') {
      const name = placeName(intent.name);
      if (name) point = await lookupPlace(name, send, bounded);
    }
    if (!point) return { state: 'place_not_found' };
    const data = await jsonAt(send, forecastUrl(point), bounded, 48 * 1024);
    const forecast = shapeForecast(data, point.name, now ?? Date.now());
    return forecast ? { state: 'ready', forecast, source: SOURCE } : { state: 'unavailable' };
  } catch {
    // A caller cancellation still cancels the whole Hive turn. A provider
    // timeout can use the weather-specific unavailable result.
    signal?.throwIfAborted();
    return { state: 'unavailable' };
  }
}
