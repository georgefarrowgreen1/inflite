import { test } from 'node:test'; import assert from 'node:assert/strict';
import { background, handle, handleRaw } from '@inflite/server';
import type { Call } from '@inflite/contract';
import garmin from '../../../connectors/garmin.ts'; import strava from '../../../connectors/strava.ts';
import { handlers as core } from '../../core/src/handlers.ts';
import { asFit, stage, finished, HOUR, DAY, T0, iso } from '../../core/test/fit-rides.ts';
import { ada } from '../../core/test/scene.ts';
import { world, tokens } from './stand.ts';
const later = (p: Promise<unknown>) => { p.catch((e) => console.log('later', e)); };
async function both() {
  const s = await stage(), w = await world({ at: new Date().toISOString() }); const env = w.env as any;
  env.CORE = { call: (c: Call) => handle('core', core, s.env, { ...c, actor: c.actor && { ...ada, ...c.actor } } as any, later), fetch: (r: Request) => handleRaw('core', core, s.env, r, later) };
  env.STRAVA_ID = 'x'; env.STRAVA_SECRET = 'y'; w.deps.connectors.splice(0, 99, garmin, strava);
  return { s, w };
}
test('Garmin and Strava both have it: one ride, Garmin’s file read, Strava’s never asked for; one only Strava has comes as samples; one written in has none; one sent and come back is one', async () => {
  const { s, w } = await both(), paths: string[] = []; const a = T0, b = T0 + DAY, c = T0 + 2 * DAY, mine = T0 + 5 * HOUR;
  const f = finished({ start: b, secs: 1200, watts: 180, beats: 140 }).s; const sent: any[] = [];
  const list: any[] = [{ id: 501, name: 'Lunch Ride', sport_type: 'Ride', start_date: iso(a + 5000), elapsed_time: 1800, moving_time: 1790, distance: 14400 }, { id: 502, name: 'Hills', sport_type: 'Ride', start_date: iso(b), elapsed_time: 1200, moving_time: 1200, distance: 9600, average_watts: 181, weighted_average_watts: 182, device_watts: true }, { id: 503, name: 'Gym', sport_type: 'WeightTraining', start_date: iso(c), elapsed_time: 2400, moving_time: 2400, manual: true }];
  const g = [{ activityId: 9001, activityName: 'Lewes Cycling', beginTimestamp: a, duration: 1800, elapsedDuration: 1800, distance: 14400, avgPower: 200, activityTrainingLoad: 77, activityType: { typeKey: 'road_biking' } }];
  w.web.answer = (async (url: string, init: RequestInit) => {
    const u = new URL(url); if (u.pathname === '/oauth/token') return Response.json({ access_token: 'a1', refresh_token: 'r1', expires_in: 21600, token_type: 'Bearer' }); paths.push(`${init.method ?? 'GET'} ${u.pathname}`);
    if (u.hostname.includes('garmin')) { if (u.pathname.endsWith('/token')) return new Response('tok.en.x'); if (u.pathname.startsWith('/activitylist')) { const from = u.searchParams.get('startDate')!, to = u.searchParams.get('endDate')!; return Response.json(u.searchParams.get('start') === '0' ? g.filter((x) => iso(x.beginTimestamp).slice(0, 10) >= from && iso(x.beginTimestamp).slice(0, 10) <= to) : []); } if (u.pathname.startsWith('/download-service')) return new Response(asFit({ start: a, watts: 200, beats: 150 })); return new Response('', { status: 404 }); }
    if (u.pathname.endsWith('/athlete')) return Response.json({ firstname: 'Ada' });
    if (u.pathname.endsWith('/uploads') && init.method === 'POST') { sent.push(Object.fromEntries((init.body as FormData).entries())); return Response.json({ id: 1, id_str: '1', activity_id: 777 }); }
    if (u.pathname.endsWith('/athlete/activities')) return Response.json(Number(u.searchParams.get('page')) > 1 ? [] : list);
    if (/503\/streams/.test(u.pathname)) return new Response('', { status: 404 });
    if (/streams/.test(u.pathname)) return Response.json({ time: { data: f.t }, latlng: { data: f.t.map((_, i) => [f.lat![i], f.lon![i]]) }, altitude: { data: f.ele }, distance: { data: f.dist }, watts: { data: f.pwr }, heartrate: { data: f.hr } });
    return new Response('', { status: 404 });
  });
  console.log(await w.t.call(w.ada, 'connections.start', { params: { id: 'garmin' }, body: { fields: { key: 'k'.repeat(40) } } })); await w.pass(60e3);
  await w.cloud(w.ada, 'strava'); await w.pass(5 * 60e3);
  const rows = await s.rows('SELECT source, ref, file, tries, item FROM fit_sources ORDER BY ref'); const of = async () => Object.fromEntries((await s.rows('SELECT source, ref, file, item FROM fit_sources')).map((x: any) => [`${x.source} ${x.ref}`, x])) as Record<string, any>; let at = await of();
  assert.deepEqual(Object.entries(at).map(([k, v]) => `${k} ${v.file}`).sort(), ['garmin 9001 had', 'strava 501 none', 'strava 502 had', 'strava 503 none']); assert.equal(at['garmin 9001'].item, at['strava 501'].item); assert.equal((await s.alive()).length, 3); assert.equal(rows.length, 4);
  assert.deepEqual(paths.filter((p) => /streams|download|uploads/.test(p)).sort(), ['GET /api/v3/activities/502/streams', 'GET /api/v3/activities/503/streams', 'GET /download-service/files/activity/9001']);
  { const o = await s.one(at['strava 502'].item); assert.equal(o.how, 'power'); assert.equal(o.recorded, true); assert.equal(o.alone, true); }
  const own = await s.send(ada, asFit({ start: mine, watts: 150 }), { id: `itm_ride-${mine}-adaadaadaada`, title: 'Evening' });
  const id = own.added[0]!; // (a sync has that connection when it's asked: core gives it out, it's given back, and it goes a moment later all the same)
  const runs = (w.object('acc_ada').me as any).runs as Set<object>, busy = { id: 'strava', full: true, stop: new AbortController(), done: Promise.resolve() }; runs.add(busy); assert.equal((await s.core.ok(ada, 'fitness.send', { params: { id }, body: { to: 'strava' } })).state, 'waiting'); await w.object('acc_ada').me.run('acc_ada', 'tell', [[{ t: 'changed', kind: 'fitness', space: 'acc_ada' }]]);
  (w.object('acc_ada').me as any).timer('rides', w.now()); await (w.object('acc_ada').me as any).plan(); await w.pass(5000); assert.equal(sent.length, 0); assert.equal((await s.one(id)).sent!.state, 'waiting'); runs.delete(busy); await w.pass(60e3); assert.deepEqual(sent.map((x) => [x.external_id, x.name, x.sport_type]), [[`inflite-${id}`, 'Evening', 'Ride']]); assert.equal((await s.one(id)).sent!.state, 'sent');
  list.push({ id: 777, name: 'Evening', sport_type: 'Ride', start_date: iso(mine), elapsed_time: 1800, moving_time: 1800, distance: 14400, external_id: sent[0]?.external_id + '.fit' }); await w.pass(HOUR);
  at = await of(); assert.equal(at['strava 777'].item, id); assert.equal((await s.alive()).length, 4); assert.equal(sent.length, 1); assert.deepEqual([(await w.state('strava')).state, (await w.state('garmin')).state], ['on', 'on']);
});
