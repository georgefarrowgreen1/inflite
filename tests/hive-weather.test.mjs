import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadHiveWeather, normalizeUkPostcode, weatherIntent, weatherLocation } from '../today/src/hive-weather.js';

const NOW = Date.UTC(2026, 10, 29, 14, 32);
const EPOCH = Math.floor(NOW / 1000);
const observations = {
  timezone: 'Europe/London',
  latitude: 51.50,
  longitude: -0.14,
  current: {
    time: EPOCH - 120, temperature_2m: 5.4, weather_code: 3, apparent_temperature: 1.5,
    precipitation: 0, wind_speed_10m: 12, wind_gusts_10m: 24,
  },
  hourly: {
    time: [EPOCH + 60, EPOCH + 3660], weather_code: [3, 61], temperature_2m: [5, 4],
    wind_speed_10m: [9, 18], wind_direction_10m: [240, 386],
    precipitation_probability: [10, 85], precipitation: [0, 0.75], wind_gusts_10m: [23, 29],
  },
  daily: {
    time: [Date.UTC(2026, 10, 29) / 1000], weather_code: [61],
    temperature_2m_max: [7], temperature_2m_min: [1], precipitation_probability_max: [85],
    precipitation_sum: [2.8], wind_gusts_10m_max: [31],
  },
};

test('weather prompts recognize compact postcode replies and keep unrelated work in its own domain', () => {
  assert.equal(normalizeUkPostcode(' sw1a1aa '), 'SW1A 1AA');
  assert.equal(normalizeUkPostcode('GIR0AA'), 'GIR 0AA');
  assert.equal(normalizeUkPostcode('SW1A'), null);
  assert.equal(normalizeUkPostcode('SW1A 1AA and some text'), null);
  assert.deepEqual(weatherIntent('SW1A1AA'), { kind: 'postcode', postcode: 'SW1A 1AA' });
  assert.deepEqual(weatherIntent('My current location', ['What’s the forecast?']), { kind: 'coordinates' });
  assert.deepEqual(weatherIntent('The forecast in Norwich tomorrow?'), { kind: 'place', name: 'Norwich' });
  assert.deepEqual(weatherIntent('Westminster', ['What’s the weather?', 'What city or postcode?']), { kind: 'place', name: 'Westminster' });
  assert.deepEqual(weatherIntent('Weather now?'), { kind: 'missing' });
  assert.equal(weatherIntent('Explain the ride planner bug we hit when moving my long ride around the rain.'), null);
  assert.equal(weatherIntent('Fix the weather forecast endpoint in Westminster'), null);
  assert.equal(weatherIntent('Please read my note titled "Weather in Norwich"'), null);
});

test('a postcode supplies fresh forecast evidence and a safe citation', async () => {
  const requests = [];
  const send = async (input, options) => {
    const url = new URL(input);
    requests.push(url.origin);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Cookie, undefined);
    assert.ok(options.signal instanceof AbortSignal);
    if (url.hostname === 'api.postcodes.io') {
      assert.equal(url.pathname, '/postcodes/SW1A1AA');
      return Response.json({ result: { postcode: 'SW1A 1AA', latitude: 51.50101, longitude: -0.14158, admin_district: 'Westminster' } });
    }
    assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
    assert.equal(url.searchParams.get('latitude'), '51.50');
    assert.equal(url.searchParams.get('longitude'), '-0.14');
    assert.equal(url.searchParams.get('timeformat'), 'unixtime');
    assert.equal(url.searchParams.get('forecast_days'), '7');
    return Response.json(observations);
  };
  const result = await loadHiveWeather(weatherIntent('SW1A1AA'), { now: NOW, send });
  assert.equal(result.state, 'ready');
  assert.deepEqual(requests, ['https://api.postcodes.io', 'https://api.open-meteo.com']);
  assert.deepEqual(result.source, { title: 'InFlite Weather · Open-Meteo', url: 'https://inflite.ai/weather/' });
  assert.equal(result.forecast.place, 'SW1A 1AA · Westminster');
  assert.equal(result.forecast.timezone, 'Europe/London');
  assert.equal(result.forecast.current.at, '2026-11-29T14:30:00.000Z');
  assert.equal(result.forecast.current.temperatureC, 5.4);
  assert.equal(result.forecast.current.condition, 'Overcast');
  assert.equal(result.forecast.hours[1].precipitationChance, 85);
  assert.equal(result.forecast.hours[1].windKmh,18);
  assert.equal(result.forecast.hours[0].windFromDegrees,240);
  assert.equal(result.forecast.hours[1].windFromDegrees,null);
  assert.equal(result.forecast.days[0].date, '2026-11-29');
  assert.match(result.forecast.fetchedAt, /^2026-11-29T14:32/);
  assert.doesNotMatch(JSON.stringify(result), /51\.50|-0\.14|latitude|longitude/);
});

test('explicit current-location data is bounded and its exact coordinates stay out of the result', async () => {
  const location = { latitude: -33.86785, longitude: 151.20731 };
  assert.deepEqual(weatherLocation(location), { latitude: -33.87, longitude: 151.21 });
  assert.equal(weatherLocation({ latitude: '0', longitude: 0 }), null);
  assert.equal(weatherLocation({ latitude: 91, longitude: 0 }), null);
  const send = async input => {
    const url = new URL(input);
    assert.equal(url.hostname, 'api.open-meteo.com');
    assert.equal(url.searchParams.get('latitude'), '-33.87');
    assert.equal(url.searchParams.get('longitude'), '151.21');
    return Response.json({ ...observations, timezone: 'Australia/Sydney' });
  };
  const result = await loadHiveWeather({ kind: 'coordinates' }, { location, now: NOW, send });
  assert.equal(result.forecast.place, 'Near your current location');
  assert.equal(result.forecast.timezone, 'Australia/Sydney');
  assert.doesNotMatch(JSON.stringify(result), /-33\.86|151\.20|longitude|latitude/);
  const never = async () => assert.fail('coordinates require a valid location');
  assert.deepEqual(await loadHiveWeather({ kind: 'coordinates' }, { send: never }), { state: 'location_required' });
  assert.deepEqual(await loadHiveWeather({ kind: 'missing' }, { location, send: never }), { state: 'location_required' });
});

test('explicit region qualifiers select the matching place', async () => {
  const candidates = [
    { name: 'Norwich', country: 'United Kingdom', admin1: 'England', latitude: 52.628, longitude: 1.298, population: 143000 },
    { name: 'Norwich', country: 'United States', admin1: 'Connecticut', latitude: 41.52, longitude: -72.078, population: 40100 },
  ];
  const result = await loadHiveWeather(weatherIntent('Weather in Norwich, Connecticut tomorrow'), {
    now: NOW,
    send: async input => {
      const url = new URL(input);
      if (url.hostname === 'geocoding-api.open-meteo.com') {
        assert.equal(url.searchParams.get('name'), 'Norwich');
        return Response.json({ results: candidates });
      }
      assert.equal(url.searchParams.get('latitude'), '41.52');
      assert.equal(url.searchParams.get('longitude'), '-72.08');
      return Response.json({ ...observations, timezone: 'America/New_York' });
    },
  });
  assert.equal(result.state, 'ready');
  assert.equal(result.forecast.place, 'Norwich, Connecticut, United States');
});

test('bad or stale forecast data is distinguished from missing places and caller cancellation', async () => {
  const location = { latitude: 51.5, longitude: -0.14 };
  const intent = { kind: 'coordinates' };
  const invalid = await loadHiveWeather(intent, {
    location, now: NOW,
    send: async () => Response.json({ ...observations, current: { ...observations.current, time: EPOCH - 7200 } }),
  });
  assert.deepEqual(invalid, { state: 'unavailable' });
  const tooLarge = await loadHiveWeather(intent, {
    location, now: NOW, send: async () => Response.json({ ...observations, ignored: 'a'.repeat(49 * 1024) }),
  });
  assert.deepEqual(tooLarge, { state: 'unavailable' });
  const missing = await loadHiveWeather(weatherIntent('SW1A1AA'), { now: NOW, send: async () => new Response(null, { status: 404 }) });
  assert.deepEqual(missing, { state: 'place_not_found' });
  const outage = await loadHiveWeather(intent, { location, now: NOW, send: async () => new Response(null, { status: 503 }) });
  assert.deepEqual(outage, { state: 'unavailable' });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(loadHiveWeather(intent, {
    location, now: NOW, signal: controller.signal, send: async () => assert.fail('cancelled turns must not fetch'),
  }), { name: 'AbortError' });
});
