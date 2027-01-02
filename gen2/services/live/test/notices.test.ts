// When a notice may come: what someone has turned off, their quiet hours, and a ride. And what became of one that waited.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { NoticeKind, Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { nextAt } from '../src/clock.ts'; import { bringChoices, drop, holds, judge, tell, type Them } from '../src/notices.ts'; import type { Note } from '../src/types.ts'; import { ME, browser, world } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, at = (s: string) => Date.parse(s), NIGHT = '2026-12-21T23:30:00Z', NOON = '2026-12-21T12:00:00Z';
const them = (o: Partial<Them> = {}): Them => ({ zone: 'Europe/London', quiet: null, off: [], ride: null, riding: null, ...o }), WAIT = ['weather', 'mail', 'chat', 'money', 'fitness', 'space'] as const, ASKED = ['reminder', 'morning', 'account'] as const;
type Reach = AnswerOf<'identity.reach'>;
/** Ada, with a phone, and what she has chosen. `down`: services that don't answer. */
async function ready(when: string, chose: Partial<Reach> = {}) {
  const o = { chose: { name: 'Ada', email: null, owner: null, zone: 'Europe/London', quiet: null, off: [], ride: null, ...chose } as Reach, riding: null as string | null, down: new Set<string>() }, ask = <T>(name: string, v: () => T) => () => { if (o.down.has(name)) throw new Refused('source_down'); return v(); };
  const w = await world({ at: when, identity: { 'identity.reach': ask('identity', () => o.chose) }, core: { 'day.riding': ask('core', () => ({ until: o.riding })) } }), b = await browser(), heard: { at: string; note: Awaited<ReturnType<typeof b.read>> }[] = [];
  w.web.answer = async (_u, i) => { heard.push({ at: new Date(w.now()).toISOString().slice(0, 16), note: await b.read(i.body as Uint8Array<ArrayBuffer>) }); return new Response('', { status: 201 }); }; await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(1000);
  return { w, o, heard, say: (kind: NoticeKind, title: string, more: Partial<Note> = {}) => tell(w.env, w.deps, 'acc_ada', { title, url: '/', ...more }, { kind, urgent: more.urgent, until: more.until }), titles: () => heard.map((h) => h.note.title), missed: async () => (await w.t.ok(w.ada, 'push.list')).missed, seen: async () => w.t.ok(w.ada, 'push.seen', { body: { ids: (await w.t.ok(w.ada, 'push.list')).missed.map((m) => m.id) } }), waits: async () => (await w.env.DB.prepare('SELECT count(*) n FROM missed WHERE waits = 1').first<number>('n'))! };
}

/* ---- the table ---- */
test('every kind, against what they’ve turned off, quiet hours, a ride, and being urgent', () => {
  const night = at(NIGHT), noon = at(NOON), seven = at('2026-12-22T07:00:00Z'), home = noon + HOUR, quiet = { why: 'quiet', until: seven }, ride = { why: 'ride', until: home };
  assert.deepEqual([...WAIT, ...ASKED].sort(), [...NoticeKind.options].sort(), 'a new kind has to be put on one side or the other');
  for (const kind of ASKED) for (const t of [them({ quiet: '22:00-07:00' }), them({ off: [...NoticeKind.options] }), them({ riding: night + HOUR })]) assert.equal(judge({ kind }, t, night), 'go', kind);
  for (const kind of WAIT) {
    assert.equal(judge({ kind }, them(), noon), 'go', kind); assert.equal(judge({ kind }, them({ off: [kind] }), noon), 'drop', kind); assert.equal(judge({ kind, urgent: true }, them({ off: [kind] }), noon), 'drop', `${kind}: they’ve said so`);
    assert.deepEqual(judge({ kind }, them({ quiet: '22:00-07:00' }), night), quiet, kind); assert.equal(judge({ kind }, them({ quiet: '' }), night), 'go', kind); assert.deepEqual(judge({ kind }, them(), night), kind === 'weather' ? quiet : 'go', `${kind}, with nothing chosen`);
    assert.equal(judge({ kind, urgent: true }, them({ quiet: '22:00-07:00', riding: night + HOUR }), night), 'go', `${kind}: at any hour`);
    for (const how of [null, 'all'] as const) assert.deepEqual(judge({ kind }, them({ ride: how, riding: home }), noon), ride, kind); assert.equal(judge({ kind }, them({ ride: 'none', riding: home }), noon), 'go', kind); assert.deepEqual(judge({ kind }, them({ ride: 'apps', riding: home }), noon), kind === 'chat' ? 'go' : ride, kind);
    assert.equal(judge({ kind }, them({ riding: noon }), noon), 'go', 'home'); assert.equal(judge({ kind, until: new Date(noon).toISOString() }, them(), noon), 'drop', 'no longer so'); assert.equal(judge({ kind, until: new Date(noon + 1).toISOString() }, them(), noon), 'go');
  }
  assert.equal(judge({} as Note, them({ quiet: '00:00-23:59' }), noon), 'go', 'one with no kind, from before there were any');
});
test('quiet hours over midnight, and on the nights the clocks change, on their own clock', () => {
  const quiet = (t: string, hours = '22:00-07:00', zone = 'Europe/London') => { const v = judge({ kind: 'mail' }, them({ quiet: hours, zone }), at(t)); return typeof v === 'string' ? v : new Date(v.until).toISOString().slice(0, 16); };
  assert.deepEqual(['2026-12-21T21:59:59Z', '2026-12-21T22:00:00Z', '2026-12-22T00:00:00Z', '2026-12-22T06:59:59Z', '2026-12-22T07:00:00Z'].map((t) => quiet(t)), ['go', '2026-12-22T07:00', '2026-12-22T07:00', '2026-12-22T07:00', 'go']);
  assert.deepEqual([quiet('2026-03-28T23:00:00Z'), quiet('2026-03-29T05:59:00Z'), quiet('2026-03-29T06:00:00Z')], ['2026-03-29T06:00', '2026-03-29T06:00', 'go'], 'an hour shorter'); assert.deepEqual([quiet('2026-10-24T21:00:00Z'), quiet('2026-10-25T06:59:00Z'), quiet('2026-10-25T07:00:00Z')], ['2026-10-25T07:00', '2026-10-25T07:00', 'go'], 'and an hour longer');
  assert.deepEqual([quiet('2026-12-21T12:30:00Z', '12:00-14:00'), quiet('2026-12-21T14:00:00Z', '12:00-14:00')], ['2026-12-21T14:00', 'go'], 'in the middle of the day'); assert.equal(quiet('2026-12-21T13:00:00Z', '22:00-07:00', 'Asia/Tokyo'), '2026-12-21T22:00'); assert.equal(quiet('2026-12-21T12:00:00Z', '07:00-07:00'), 'go', 'from a time to the same time is none');
  assert.ok(nextAt('07:00', 'Europe/London', at(NIGHT)));
});

/* ---- what waits ---- */
test('a reminder, the morning and a safety note go at 3 in the morning, with identity down', async () => {
  const x = await ready('2026-12-22T03:00:00Z', { quiet: '22:00-07:00' }); x.o.down.add('identity').add('core'); for (const k of ASKED) await x.say(k, k, k === 'account' ? { tag: 'access' } : {}); await x.say('weather', 'Red warning', { urgent: true }); await x.w.pass(1000);
  assert.deepEqual(x.titles().sort(), ['Red warning', 'account', 'morning', 'reminder']); await x.say('mail', 'Hello'); await x.w.pass(HOUR); assert.equal(x.heard.length, 4, 'and what may have to wait does, while that can’t be asked'); x.o.down.clear(); x.o.chose.quiet = ''; await x.w.pass(10 * MIN); assert.equal(x.titles().at(-1), 'Hello');
});
test('five held come as one, and each can be read', async () => {
  const x = await ready('2026-12-21T22:30:00Z', { quiet: '22:00-07:00' }); for (const [i, k] of (['chat', 'mail', 'chat', 'money', 'chat'] as const).entries()) { await x.say(k, `${k} ${i}`, { tag: `t${i}`, body: 'Words of someone’s' }); await x.w.pass(10 * MIN); }
  assert.deepEqual([x.heard.length, await x.waits(), await x.missed()], [0, 5, []]); assert.doesNotMatch(JSON.stringify((await x.w.env.DB.prepare('SELECT * FROM missed').all()).results), /someone|chat/, 'locked while it waits');
  await x.w.pass(at('2026-12-22T06:59:00Z') - x.w.now()); assert.equal(x.heard.length, 0); await x.w.pass(2 * MIN);
  assert.deepEqual(x.heard, [{ at: '2026-12-22T07:00', note: { title: '5 notifications while it was quiet', body: '3 messages, 1 email, 1 about money', url: '/settings/notifications', tag: 'held', k: 'account' } }]);
  assert.deepEqual((await x.missed()).map((m) => [m.title, m.why]), [['chat 4', 'quiet'], ['money 3', 'quiet'], ['chat 2', 'quiet'], ['mail 1', 'quiet'], ['chat 0', 'quiet']]); assert.equal(await x.waits(), 0);
  await x.seen(); assert.deepEqual(await x.missed(), []); await x.w.pass(2 * DAY); assert.equal(x.heard.length, 1, 'and it’s said once');
});
test('one held comes as it was', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.say('mail', 'Tom', { body: 'Saturday?', tag: 't1', url: '/people/t1' }); await x.w.pass(DAY / 2); assert.deepEqual(x.heard, [{ at: '2026-12-22T07:00', note: { title: 'Tom', body: 'Saturday?', tag: 't1', url: '/people/t1', k: 'mail' } }]);
});
test('a newer one with the same tag takes the place of one waiting', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); for (const n of [1, 2, 3]) await x.say('mail', `Tom ${n}`, { tag: 'thread' }); await x.w.pass(1000); await x.say('mail', 'Tom 4', { tag: 'thread' }); await x.w.pass(DAY / 2); assert.equal(x.heard.length, 1); assert.equal(x.titles()[0], 'Tom 4');
});
test('stopped after it was kept and before the clock was set, and done again: it’s kept once', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }), real = x.w.env.ACCOUNT.get; let down = true; x.w.env.ACCOUNT.get = (id) => { const o = real(id); return { ...o, run: (a, op, args) => { if (op === 'held' && down) { down = false; throw new Error('gone'); } return o.run(a, op, args); } }; };
  const log = console.error; console.error = () => {}; try { await x.say('mail', 'Tom'); await x.w.pass(HOUR); } finally { console.error = log; } assert.equal(down, false); assert.equal(await x.waits(), 1); await x.w.pass(DAY / 2); assert.deepEqual(x.titles(), ['Tom']);
});
test('rain that has started by morning isn’t sent, or counted', async () => {
  const x = await ready('2026-12-22T06:30:00Z'); await x.say('weather', 'Rain in 20 min', { until: '2026-12-22T06:50:00Z', tag: 'rain:home' }); await x.say('weather', 'Yellow wind warning', { until: '2026-12-22T18:00:00Z', tag: 'warn:home' }); await x.w.pass(HOUR);
  assert.deepEqual(x.heard.map((h) => [h.at, h.note.title]), [['2026-12-22T07:00', 'Yellow wind warning']]); assert.deepEqual((await x.missed()).map((m) => m.title), ['Yellow wind warning']);
  await x.say('weather', 'Rain now', { until: '2026-12-22T07:00:00Z' }); await x.w.pass(1000); assert.equal(x.heard.length, 1, 'nor is one that’s past as it comes off the queue');
});
test('withdrawn while it waited: it’s let go of', async () => {
  const x = await ready(NIGHT); await x.say('weather', 'Yellow wind warning', { tag: 'warn:home:wind' }); await x.say('weather', 'Yellow ice warning', { tag: 'warn:home:ice' }); await x.w.pass(1000); await drop(x.w.env, 'acc_ada', ['warn:home:wind']); await x.w.pass(DAY / 2); assert.deepEqual(x.titles(), ['Yellow ice warning']);
});
test('turned off while it waited: it isn’t sent', async () => { const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.say('money', 'A share is up'); await x.w.pass(1000); x.o.chose.off = ['money']; await x.w.pass(DAY / 2); assert.deepEqual([x.heard, await x.missed()], [[], []]); });
test('no more than two hundred wait', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.w.env.DB.prepare("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 230) INSERT INTO missed (account, at, note, held, waits) SELECT 'acc_ada', ?1 - i, 'x', 'quiet', 1 FROM n").bind(x.w.now()).run();
  const log = console.error; console.error = () => {}; try { await x.say('mail', 'Tom'); await x.w.pass(1000); } finally { console.error = log; } assert.equal(await x.waits(), 200);
});

test('one waiting that can’t be opened any more goes after a week, and no clock is started for it again', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.w.env.DB.prepare("INSERT INTO missed (account, at, note, held, waits) VALUES ('acc_ada', ?1, 'x', 'quiet', 1)").bind(x.w.now()).run(); await x.w.t.ok({ ...x.w.ada, via: 'system' }, 'live.sync'); const log = console.error; console.error = () => {}; try { await x.w.pass(6 * DAY); assert.equal(await x.waits(), 1); await x.w.pass(3 * DAY); } finally { console.error = log; } assert.equal(await x.waits(), 0);
});

/* ---- out on a ride ---- */
test('out on a ride: what comes waits, and home early it comes within ten minutes', async () => {
  const x = await ready(NOON); x.o.riding = '2026-12-21T15:00:00Z'; await x.say('chat', 'Maya'); await x.say('mail', 'Tom'); await x.say('reminder', 'Tablets'); await x.w.pass(35 * MIN); assert.deepEqual(x.titles(), ['Tablets']); x.o.riding = null; await x.w.pass(10 * MIN);
  assert.deepEqual(x.heard.slice(1).map((h) => h.note), [{ title: '2 notifications while you were out', body: '1 message, 1 email', url: '/settings/notifications', tag: 'held', k: 'account' }]); assert.deepEqual((await x.missed()).map((m) => m.why), ['ride', 'ride']);
});
test('a ride that nobody says has ended holds for no longer than it could take', async () => { const x = await ready(NOON); x.o.riding = '2026-12-21T14:00:00Z'; await x.say('mail', 'Tom'); await x.w.pass(3 * HOUR); assert.deepEqual(x.heard.map((h) => h.at), ['2026-12-21T14:00']); });
test('home after quiet hours have begun, it goes on waiting', async () => { const x = await ready('2026-12-21T21:00:00Z', { quiet: '22:00-07:00' }); x.o.riding = '2026-12-21T22:30:00Z'; await x.say('mail', 'Tom'); await x.w.pass(DAY / 2); assert.deepEqual(x.heard.map((h) => [h.at, h.note.title]), [['2026-12-22T07:00', 'Tom']]); });
test('core not answering holds nothing, and nor does a day with no ride in it', async () => { const x = await ready(NOON); await x.say('mail', 'One'); await x.w.pass(1000); x.o.down.add('core'); await x.say('mail', 'Two'); await x.w.pass(1000); assert.deepEqual(x.titles(), ['One', 'Two']); });
test('all but messages', async () => { const x = await ready(NOON, { ride: 'apps' }); x.o.riding = '2026-12-21T15:00:00Z'; await x.say('chat', 'Maya'); await x.say('mail', 'Tom'); await x.w.pass(1000); assert.deepEqual(x.titles(), ['Maya']); });

/* ---- the rest ---- */
test('whether an ordinary one would wait, for whoever would rather not look for it', async () => {
  const x = await ready(NIGHT, { off: ['money'] }), would = (k: NoticeKind) => holds(x.w.env, x.w.deps, 'acc_ada', k); assert.deepEqual([await would('weather'), await would('mail'), await would('reminder')], [at('2026-12-22T07:00:00Z'), null, null]); assert.ok((await would('money'))! > x.w.now());
});
test('a day after it was sent it’s only shown, and never rings', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.say('mail', 'Tom'); await x.w.pass(1000); await x.w.env.DB.prepare('UPDATE missed SET at = at - ?1').bind(DAY).run(); await x.w.pass(DAY / 2); assert.deepEqual([x.heard, (await x.missed()).map((m) => m.title)], [[], ['Tom']]);
});
test('a clock that was lost while something waited is started again when they’re next here', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }); await x.say('mail', 'Tom'); await x.w.pass(1000); (x.w.object('acc_ada').me as unknown as { timer(n: string, at: null): void }).timer('held', null); await x.w.pass(DAY / 2); assert.equal(x.heard.length, 0); await x.w.t.ok({ ...x.w.ada, via: 'system' }, 'live.sync'); await x.w.pass(1000); assert.deepEqual(x.titles(), ['Tom']);
});
test('someone who has turned notifications off has nothing kept for them', async () => {
  const x = await ready(NIGHT, { quiet: '22:00-07:00' }), { sub } = await browser(); await x.say('mail', 'One'); await x.w.pass(1000); assert.equal(await x.waits(), 1); await x.w.t.ok(x.w.ada, 'push.off', { body: { endpoint: sub.endpoint } }); await x.say('mail', 'Two'); await x.w.pass(DAY / 2); assert.deepEqual([x.heard, await x.waits(), await x.missed()], [[], 0, []]);
});
test('nothing but notices.ts sends to a device', () => {
  const src = new URL('../src/', import.meta.url), files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')), text = (f: string) => readFileSync(new URL(f, src), 'utf8');
  assert.deepEqual(files.filter((f) => /\bnotify\(/.test(text(f))).sort(), ['notices.ts', 'push.ts']); assert.deepEqual(files.filter((f) => /\bsend(?:To|Apple)\(/.test(text(f))).sort(), ['apns.ts', 'push.ts']);
});

/* ---- what 1.0 had ---- */
test('quiet hours and rides chosen in the older InFlite are taken once, where nothing has been chosen here', async () => {
  const set: unknown[] = []; let me: Record<string, unknown> = {}, there: { quiet: object; level?: string } = { quiet: { on: true, from: 22, to: 7 }, level: 'suggest' }, up = true; const asked: string[] = [];
  const w = await world({ identity: { 'me.get': () => ({ ...ME, ...me }), 'me.change': (c) => { set.push(c.body); me = { ...me, ...c.body as unknown as object }; return { ...ME, ...me }; } } }), ada: Actor = { ...w.ada, gen1: { id: 'g1', cookie: 'c' } };
  w.env.GEN1 = { fetch: async (u: string, i: RequestInit) => { asked.push(`${i.method ?? 'GET'} ${new URL(u).pathname}`); return !up ? new Response('', { status: 502 }) : Response.json(u.endsWith('/rules') ? { rules: [{ rule: 'moveRide', level: 'do' }, ...there.level ? [{ rule: 'holdRide', level: there.level }] : []] } : { quiet: there.quiet }); } } as never;
  const bring = () => bringChoices(w.env, w.deps, ada); up = false; assert.equal(await bring(), false, 'to be asked again'); assert.deepEqual(set, []); up = true;
  assert.equal(await bring(), true); assert.deepEqual(set, [{ quiet: '22:00-07:00', ride: 'apps' }]); assert.equal(await bring(), true); assert.equal(set.length, 1, 'and nothing chosen since is written over');
  me = { quiet: '' }; there = { quiet: { on: true, from: 23, to: 6 }, level: 'quiet' }; await bring(); assert.deepEqual(set.at(-1), { ride: 'none' }); me = { ride: 'apps' }; there = { quiet: { on: false, from: 22, to: 7 } }; assert.equal(await bring(), true); assert.equal(set.length, 2, 'they had none there'); me = {}; await bring(); assert.deepEqual(set.at(-1), { ride: 'all' });
  assert.ok(asked.every((a) => a.startsWith('GET ')), 'and nothing there is changed'); assert.equal(await bringChoices(w.env, w.deps, w.ada), false);
  // (as they open it, once)
  me = {}; there = { quiet: { on: true, from: 22, to: 7 }, level: 'do' }; const n = set.length; for (let i = 0; i < 3; i++) await w.t.ok({ ...ada, via: 'system' }, 'live.sync'); assert.deepEqual(set.slice(n), [{ quiet: '22:00-07:00', ride: 'all' }]);
});
test('someone they trust letting somebody in as them is emailed too, and a way in made by whoever runs InFlite isn’t twice', async () => {
  const sent: string[] = []; const x = await ready(NOON, { email: 'ada@home.example' }); x.w.mail['mail.notice'] = async (c) => { sent.push(JSON.stringify(c.body)); return {}; }; await x.say('account', 'Tom let you back in', { tag: 'held-rec_abcdefgh' }); await x.say('account', 'A code was sent', { tag: 'held-bck_abcdefgh' }); await x.w.pass(MIN); assert.equal(sent.filter((s) => s.includes('Tom let you')).length, 1); const say = async (since: number, title: string) => { await x.w.env.DB.prepare('UPDATE devices SET since = ?').bind(since).run(); await x.say('account', title, { tag: 'access' }); await x.w.pass(MIN); return sent.some((s) => s.includes(title)); }; assert.equal(await say(x.w.now(), 'A passkey was added'), true, 'the one device it reached is new, and may be theirs'); assert.equal(await say(0, 'Another was added'), false, 'one they’ve had for long is enough'); assert.ok(!sent.some((s) => s.includes('A code')));
});
