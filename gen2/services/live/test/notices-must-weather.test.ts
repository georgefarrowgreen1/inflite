// Rain, warnings and the sun where Weather has to come (`must`, in MOVES), with core and the stand-in for the older Weather as they are: they come
// by themselves once a device here can be told, with what they'd chosen; and until the older one's known to have stopped, nothing's on here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { browser } from './stand.ts'; import { HOUR, brought } from './older-weather.ts';

const MIN = 60e3, LEWES = { name: 'Lewes', lat: 50.8739, lon: .0088 }, MUST = 'weather:must';
type Its = { rain: boolean; warn: boolean; name: string; lat: number; lon: number }; interface Data { places: object[]; settings: { solar: { on: boolean; alert: boolean; zones: object[] } }; notify: { places: Its[]; brief: object | null; email: { warn: boolean; brief: boolean } } }
/** Maya, whose Weather has come, with nothing here to tell her until `on()`. */
async function maya(o: { MOVES?: string } = {}) {
  const x = await brought({ MOVES: o.MOVES ?? MUST, device: false }), kept = () => x.old.state('weather').get('maya/kept') as { ver: number; data: Data };
  const db = x.core1, chosen = async () => { const s = await db.prepare("SELECT data FROM weather_choices WHERE account = 'acc_ada'").first<string>('data'), d = JSON.parse(s ?? '{}') as { rain?: string[]; warn?: string[]; sun?: boolean; roofs?: { id: string }[] }, { results } = await db.prepare("SELECT id, title FROM items WHERE type = 'place'").all<{ id: string; title: string }>(), name = (k: string) => k === 'home' ? 'home' : results.find((r) => r.id === k)?.title ?? k; return { rain: (d.rain ?? []).map(name), warn: (d.warn ?? []).map(name), sun: !!d.sun }; };
  return { ...x, kept, chosen, change: (f: (d: Data) => void) => { const k = structuredClone(kept()); f(k.data); x.old.state('weather').put('maya/kept', { ver: k.ver + 1, data: k.data }); }, sun: () => kept().data.settings.solar.alert, crossed: async () => JSON.parse((await db.prepare("SELECT kept FROM crossings WHERE area = 'weather'").first<string>('kept'))!) as { notices?: object; due?: object; sun?: boolean; sunDue?: boolean },
    on: async () => { await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.w.pass(MIN); }, wrong: (as: string, after = 0, times: number | null = null) => x.old.order({ area: 'weather', do: 'stop', as, after, times }), right: () => x.old.order({ area: 'weather', do: 'back' }), titles: async () => (await db.prepare("SELECT title FROM items WHERE type = 'place' AND deleted IS NULL ORDER BY title").all<{ title: string }>()).results.map((r) => r.title) };
}
const NONE = { rain: [], warn: [], sun: false }, ALL = { rain: ['home'], warn: ['home', 'Whitby'], sun: true };

test('they come by themselves once a device here can be told, with their places; and the older one stops, but for its morning', async () => {
  const x = await maya(); await x.visit(); await x.w.pass(2 * HOUR); assert.deepEqual([x.told(), x.sun(), await x.chosen()], [x.was, true, NONE], 'with nothing here to tell her, the older one goes on');
  await x.on(); assert.deepEqual([x.told(), x.sun(), await x.chosen()], [{ ...x.was, places: [], email: { warn: false, brief: true } }, false, ALL]); assert.deepEqual((await x.move())!.left.filter((l) => /still tells you/.test(l)), [], 'and nothing says they’re still there');
  const { notices, due, sun, sunDue } = await x.crossed(); assert.deepEqual([notices, due, sun, sunDue], [x.was, undefined, true, undefined]); await x.w.t.ok({ ...x.ada(), via: 'system' }, 'live.remove'); assert.deepEqual([x.told(), x.sun()], [x.was, true], 'leaving, it’s all told of there again');
});
test('a device that’s only for Weather’s own address isn’t one, as the older one tells their others', async () => {
  const x = await maya(); await x.w.t.ok(x.ada(), 'push.on', { body: (await browser()).sub }); await x.w.env.DB.prepare("UPDATE devices SET only = 'weather'").run(); await x.w.pass(HOUR); assert.deepEqual([x.told(), await x.chosen()], [x.was, NONE]);
});
test('until the older one’s known to have stopped, nothing’s on here; it’s tried again by itself, and then all of it is', async () => {
  for (const as of ['503', 'lost', 'half', '429', '409']) for (const after of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    const x = await maya(), label = `${as}, after ${after}`; await x.wrong(as, after); await x.on(); for (let n = 0; n < 6; n++) {
      const mine = await x.chosen(); if (mine.rain.length || mine.warn.length) assert.deepEqual(x.told().places, [], `${label}: both`); if (mine.sun) assert.equal(x.sun(), false, `${label}: both, of the sun`); await x.w.pass(MIN); }
    await x.right(); await x.w.pass(2 * HOUR); assert.deepEqual([x.told().places, x.sun(), await x.chosen()], [[], false, ALL], label); assert.deepEqual((await x.crossed()).notices, x.was, `${label}: and what was there is kept`); assert.equal((await x.titles()).length, 5, label);
  }
});
test('what was off there is off here, one at a time', async () => {
  const x = await maya(); x.change((d) => { for (const p of d.notify.places) p.rain = false; d.settings.solar.alert = false; }); await x.on(); assert.deepEqual([await x.chosen(), x.told().places, x.sun()], [{ rain: [], warn: ['home', 'Whitby'], sun: false }, [], false]);
  const y = await maya(); y.change((d) => { d.notify.places = []; d.notify.email.warn = false; }); await y.on(); assert.deepEqual([await y.chosen(), y.sun()], [{ rain: [], warn: [], sun: true }, false]);
  const z = await maya(); z.change((d) => { d.notify.places = []; d.settings.solar.alert = false; }); const had = z.kept().ver; await z.on(); assert.deepEqual([await z.chosen(), z.kept().ver], [NONE, had], 'and nothing’s changed there');
});
test('somewhere it tells them of that isn’t a place of theirs here is made one; one they’ve taken off here stays told of there', async () => {
  const x = await maya(); x.change((d) => { d.notify.places.push({ name: 'The shed', lat: 55, lon: -3, rain: true, warn: false }); }); await x.on(); assert.deepEqual([(await x.chosen()).rain, x.told().places], [['home', 'The shed'], []]); assert.ok((await x.titles()).includes('The shed'));
  const y = await maya(); await y.core1.prepare("UPDATE items SET deleted = 1 WHERE title LIKE 'Whitby%'").run(); await y.on(); assert.deepEqual([await y.chosen(), y.told().places.map((p) => p.name), y.told().email], [{ ...ALL, warn: ['home'] }, ['Whitby'], x.was.email], 'with its emails, as warnings are among it'); assert.ok(!(await y.titles()).includes('Whitby'));
  const n = y.kept().ver; await y.visit(); await y.w.pass(3 * HOUR); await y.visit(); await y.w.pass(MIN); assert.equal(y.kept().ver, n, 'and it’s not gone back to'); assert.equal((await y.w.t.call(y.ada(), 'moves.list')).ok, true); assert.deepEqual((await y.move())!.left.filter((l) => /tells/.test(l)), ['The older Weather still tells you of rain and warnings. That’s in Weather here, under Rain and warnings.']); const c = (await y.ask('weather.choices')).body.older!; assert.deepEqual([c.warn, c.stays], [['Whitby'], true]);
});
test('whoever has said already is left as they are: to leave it, or to have it here, and turned off since', async () => {
  const x = await maya(); await x.ask('weather.bring', { yes: false }); await x.on(); await x.visit(); await x.w.pass(HOUR); assert.deepEqual([x.told(), x.sun(), await x.chosen()], [x.was, true, NONE]); assert.equal((await x.ask('weather.choices')).body.older!.left, true);
  const y = await maya({ MOVES: 'weather:all' }); await y.on(); await y.w.pass(HOUR); assert.deepEqual([y.told(), await y.chosen()], [y.was, NONE], 'where it doesn’t have to be here, it waits to be pressed'); await y.bring(); await y.ask('weather.choose', { rain: [], warn: [], sun: false }); y.w.env.MOVES = MUST; const n = y.kept().ver; await y.visit(); await y.w.pass(HOUR); assert.deepEqual([await y.chosen(), y.kept().ver], [NONE, n]);
});
test('somebody who’s turned weather’s notices off here would hear it from nobody, so the older one goes on until they’re on', async () => {
  const x = await maya(); x.me.off = ['weather']; await x.on(); await x.w.pass(HOUR); assert.deepEqual([x.told(), await x.chosen()], [x.was, NONE]); x.me.off = []; await x.w.pass(HOUR); await x.visit(); await x.w.pass(MIN); assert.deepEqual([x.told().places, await x.chosen()], [[], ALL]);
});
test('with a device here already, they come as soon as Weather has', async () => {
  const x = await brought({ MOVES: MUST }); await x.w.pass(MIN); assert.deepEqual([x.told().places, await x.here()], [[], { rain: 1, warn: 2, older: false }]);
});
test('more than there’s room for here: the rest stay told of there', async () => {
  const x = await maya(), far = Array.from({ length: 11 }, (_, i) => ({ name: `Far ${i}`, lat: 10 + i, lon: 20 })); x.change((d) => { d.notify.places = far.map((p) => ({ ...p, rain: true, warn: false })).concat({ ...LEWES, rain: false, warn: true }); }); for (const n of [1, 2, 3]) await x.core1.prepare("INSERT INTO items (id, type, title, space, owner, source, data, version, seq, created, updated) SELECT ?1, type, ?1, space, owner, source, json_set(data, '$.lat', ?2, '$.lon', 60), 1, 900 + ?2, created, updated FROM items WHERE type = 'place' LIMIT 1").bind(`plc_own${n}`, n).run(); await x.ask('weather.choose', { rain: ['plc_own1', 'plc_own2', 'plc_own3'] });
  await x.on(); const c = await x.chosen(); assert.deepEqual([c.rain.length, c.warn, x.told().places.map((p) => p.name)], [12, ['home'], ['Far 9', 'Far 10']]);
});
