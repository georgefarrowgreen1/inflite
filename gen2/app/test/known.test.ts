// What the status page says of InFlite, as the app reads it: where it's asked, what's believed, what's said, and what a failure is told.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import { asker, line, notFine, pageAt, read, restsOn, spell, statusAt, verdict, wrong, type Standing } from '../src/parts/known.ts';
import { jsonc } from '../../tools/source.mjs';

const now = Date.parse('2027-03-14T14:10:20Z'), clock = { now, zone: 'Europe/London' }, OWN = 'https://status.inflite.ai';
const said = (x: object = {}) => ({ at: '2027-03-14T14:10:00Z', state: 'fine', say: 'Everything’s working', parts: [{ id: 'open', name: 'Opening InFlite', state: 'fine', group: 'own' }, { id: 'mail', name: 'Mail', state: 'fine', group: 'own' }, { id: 'x-weather', name: 'Weather forecasts', state: 'fine', group: 'relies' }], ...x });
const with_ = (states: Record<string, string>, x: object = {}): Standing => { const s = said(x); return read({ ...s, parts: s.parts.map((p) => ({ ...p, state: states[p.id] ?? p.state })) })!; };
const incident = { id: 'inc_1', title: 'Mail isn’t working', words: 'We’re looking into it.', since: '2027-03-14T14:02:00Z', parts: ['mail'], url: '/i/inc_1' };

/* ---- where ---- */
const settings = (s: string) => jsonc(readFileSync(join(import.meta.dirname, '../../services', s, 'wrangler.jsonc'), 'utf8')) as { vars: Record<string, string>; env: { next: { vars: Record<string, string> } } };
const homes = (v: Record<string, string>) => [v.ORIGIN!, ...v.ALSO!.split(',').filter(Boolean)].map((x) => new URL(x).hostname);
test('each address InFlite answers at has a status page, live and staging never each other’s', () => {
  const { vars, env } = settings('web'), live = new Set(homes(vars).map(statusAt)), next = new Set(homes(env.next.vars).map(statusAt)); assert.deepEqual([...live], [OWN]); assert.deepEqual([...next], ['https://status.2-next.inflite.ai']);
  for (const h of ['localhost', '127.0.0.1', '', 'inflite.ai.example', 'x2.inflite.ai', 'status.inflite.ai', 'status2.inflite.ai', 'toString', '__proto__']) assert.equal(statusAt(h), null, h);
});
test('and it’s the one the status page is really put at', { skip: !existsSync(join(import.meta.dirname, '../../services/status/wrangler.jsonc')) && 'services/status isn’t in this line yet' }, () => {
  const { vars, env } = settings('status'); for (const v of [vars, env.next.vars]) assert.equal(statusAt(new URL(v.WATCHES!).hostname), v.OWN);
});

/* ---- asking ---- */
function asking(answer: () => Response | Promise<Response>, at: string | null = OWN) { const w = { t: 0, asked: [] as { url: string; init: RequestInit }[] }; return { w, ask: asker({ at: () => at, now: () => w.t, fetch: async (url, init) => { w.asked.push({ url, init }); return answer(); } }) }; }
test('it’s asked as nobody, and once for everything that fails in the same minute', async () => {
  const { w, ask } = asking(() => Response.json(said())), [a, b] = await Promise.all([ask(), ask()]); assert.equal(a?.state, 'fine'); assert.equal(a, b); w.t = 59_000; await ask(); assert.equal(w.asked.length, 1);
  assert.equal(w.asked[0]!.url, `${OWN}/now.json`); const { credentials, referrerPolicy, cache, headers, signal } = w.asked[0]!.init; assert.deepEqual([credentials, referrerPolicy, cache, headers], ['omit', 'no-referrer', 'no-store', undefined]); assert.ok(signal);
  w.t = 61_000; await ask(); assert.equal(w.asked.length, 2); await ask({ again: true }); assert.equal(w.asked.length, 3, 'someone who presses for it gets a new one'); w.t = 0; await ask(); assert.equal(w.asked.length, 4, 'a clock put back doesn’t keep it');
});
test('no answer is only believed for a moment, and an old one never stands in for it', async () => {
  let up = false; const { w, ask } = asking(() => { if (!up) throw new TypeError('no'); return Response.json(said()); }); assert.equal(await ask(), null); w.t = 5000; assert.equal(await ask(), null); assert.equal(w.asked.length, 1);
  up = true; w.t = 11_000; assert.equal((await ask())?.state, 'fine'); up = false; w.t = 80_000; assert.equal(await ask(), null);
});
test('one that never answers is given up on, and so is a page that isn’t it', { timeout: 5000 }, async () => {
  const never = asker({ at: () => OWN, now: Date.now, fetch: (_, i) => new Promise((_ok, no) => { i.signal!.addEventListener('abort', () => no(i.signal!.reason)); }) }); const keep = setTimeout(() => {}, 4000); assert.equal(await never({ most: 20 }), null); clearTimeout(keep);
  for (const r of [() => new Response('<html>Sign in to this Wi-Fi</html>'), () => Response.json(said(), { status: 500 }), () => Response.json({ hello: 1 })]) assert.equal(await asking(r).ask(), null);
});
test('what fails waits less for it than its own page does, and neither cuts the other’s short', { timeout: 5000 }, async () => {
  let n = 0; const ask = asker({ at: () => OWN, now: Date.now, fetch: (_, i) => { n++; return new Promise((ok, no) => { const t = setTimeout(() => ok(Response.json(said())), 150); i.signal!.addEventListener('abort', () => { clearTimeout(t); no(i.signal!.reason); }); }); } });
  const [short, long] = await Promise.all([ask({ most: 20 }), ask({ most: 2000 })]); assert.equal(short, null); assert.equal(long?.state, 'fine'); assert.equal((await ask({ most: 20 }))?.state, 'fine', 'and what came late is kept'); assert.equal(n, 1);
});
test('where there’s no status page nothing’s asked', async () => { const { w, ask } = asking(() => Response.json(said()), null); assert.equal(await ask(), null); assert.equal(w.asked.length, 0); });

/* ---- reading ---- */
test('what it doesn’t know isn’t fine', () => {
  for (const x of [null, 'fine', [], {}, said({ say: '' }), said({ parts: 'all' })]) assert.equal(read(x), null); const x = read(said({ state: 'splendid', at: 'lately', parts: [{ id: 'mail', name: 'Mail', state: 'better', group: 'own' }, { id: 'new', name: 'Something new', state: 'down', group: 'own' }, { id: 4 }, null] }))!;
  assert.equal(x.state, 'unknown'); assert.equal(x.at, null); assert.deepEqual(x.parts.map((p) => p.state), ['unknown', 'down']);
  const y = read(said({ incident: { ...incident, since: 'then' }, works: { title: 'x', from: 'now', to: 'later', parts: [] } }))!; assert.equal(y.incident, undefined); assert.equal(y.works, undefined); assert.equal(read(said({ incident }))!.incident!.words, 'We’re looking into it.');
});
test('a link from it only ever goes to it', () => {
  assert.equal(pageAt(OWN, '/i/inc_1'), `${OWN}/i/inc_1`); assert.equal(pageAt(OWN, `${OWN}/i/inc_1`), `${OWN}/i/inc_1`); for (const u of ['https://other.example/i', '//other.example', 'javascript:alert(1)', 'http://', undefined]) assert.equal(pageAt(OWN, u), `${OWN}/`, u);
});

/* ---- /status ---- */
test('the answer, when it was looked at, and what isn’t fine, InFlite’s own first', () => {
  const v = (is: Standing | null, up = true, reached = true) => verdict({ is, up, reached }, clock); assert.deepEqual(v(with_({})), { state: 'fine', title: 'Everything’s working', detail: 'Looked at just now.' }); assert.equal(v(with_({}, { at: '2027-03-14T14:05:00Z' })).detail, 'Looked at 5 min ago.'); assert.equal(v(with_({}, { at: '2027-03-13T09:00:00Z' })).detail, 'Looked at yesterday.'); assert.equal(v(with_({}, { at: null, state: 'unknown' })).detail, 'Nothing’s been looked at yet.');
  assert.deepEqual(notFine(with_({})), []); assert.deepEqual(notFine(with_({ 'x-weather': 'down', mail: 'slow' }, { state: 'some' })).map((p) => p.id), ['mail', 'x-weather']); assert.deepEqual(notFine(with_({ mail: 'unknown' }, { state: 'some' })).map((p) => p.id), ['mail']);
  assert.deepEqual(notFine(with_({ open: 'unknown', mail: 'unknown', 'x-weather': 'unknown' }, { state: 'unknown' })), [], 'when it can’t tell of anything, once is enough');
});
test('what this device can reach is said too, and never that all’s well when nobody knows', () => {
  const v = (is: Standing | null, up: boolean, reached: boolean) => verdict({ is, up, reached }, clock);
  assert.deepEqual(v(with_({}), false, true), { state: 'unknown', title: 'You’re offline', detail: 'So this can’t be looked at. What’s on this device still works.' }, 'offline comes before anything it said earlier');
  assert.deepEqual(v(null, true, true), { state: 'unknown', title: 'We can’t tell just now', detail: 'The status page isn’t answering, but InFlite is.' }); assert.deepEqual(v(null, true, false), { state: 'unknown', title: 'Nothing can be reached from here', detail: 'Check your connection. What’s on this device still works.' });
  assert.equal(v(with_({}), true, false).detail, 'Looked at just now. But this device can’t reach InFlite. What’s on it still works.'); assert.equal(v(with_({ open: 'down' }, { state: 'down', say: 'InFlite isn’t working' }), true, false).detail, 'Looked at just now. What’s on this device still works.');
  assert.equal(v(with_({}, { state: 'works', say: 'Work’s being done until 22:30' }), true, false).detail, 'Looked at just now. What’s on this device still works.', 'it was said that it would be');
});
test('when something began, and planned work, on the person’s own clocks', () => {
  assert.equal(spell('2027-03-14T14:02:00Z', clock), 'Since 14:02'); assert.equal(spell('2027-03-13T23:10:00Z', clock), 'Since yesterday at 23:10'); assert.equal(spell('2027-03-03T09:00:00Z', clock), 'Since 3 March at 09:00'); assert.equal(spell('2027-03-14T14:02:00Z', { now, zone: 'Europe/Paris' }), 'Since 15:02');
});

/* ---- the shell's line ---- */
test('the line says it’s InFlite and what happens to what’s changed, and that it’s planned when it is', () => {
  const works = (from: string, to: string) => with_({ open: 'down' }, { state: 'works', works: { title: 'Moving house', from, to, parts: ['open'] } }), on = works('2027-03-14T14:00:00Z', '2027-03-14T22:30:00Z');
  assert.equal(line(with_({}), 0, clock), 'InFlite isn’t answering. What’s here still works, and what you change will be sent.'); assert.equal(line(with_({}), 1, clock), 'InFlite isn’t answering. What’s here still works, and 1 change will be sent when it’s back.'); assert.equal(line(with_({}), 3, clock), 'InFlite isn’t answering. What’s here still works, and 3 changes will be sent when it’s back.');
  assert.equal(line(on, 0, clock), 'InFlite’s being worked on until 22:30. What’s here still works, and what you change will be sent.'); assert.match(line(works('2027-03-14T20:00:00Z', '2027-03-14T22:30:00Z'), 0, clock), /^InFlite isn’t answering/, 'not before'); assert.match(line(works('2027-03-14T10:00:00Z', '2027-03-14T14:00:00Z'), 0, clock), /^InFlite isn’t answering/, 'nor after');
  assert.match(line(works('2027-03-14T14:00:00Z', '2027-03-15T02:00:00Z'), 0, clock), /until 02:00 tomorrow\./);
});

/* ---- under what failed ---- */
test('a failure is only put down to what it rests on', () => {
  assert.deepEqual(restsOn('busy', '/mail/x'), ['mail', 'open', 'signin']); assert.deepEqual(restsOn('broken', '/'), ['day', 'open', 'signin']); assert.deepEqual(restsOn('offline', '/people/group/abc'), ['chat', 'open', 'signin']); assert.deepEqual(restsOn('busy', '/settings/connections/google'), ['live', 'open', 'signin']); assert.deepEqual(restsOn('busy', '/people/mail/x'), ['mail', 'open', 'signin']); assert.deepEqual(restsOn('busy', '/people', 'mail'), ['mail', 'open', 'signin'], 'or the screen says');
  assert.deepEqual(restsOn('source_down', '/weather'), ['x-weather']); assert.deepEqual(restsOn('source_down', '/money/holding/x'), ['x-prices']); assert.deepEqual(restsOn('source_down', '/library'), []); for (const c of ['not_found', 'not_allowed', 'signed_out', 'slow_down', 'bad_request', 'confirm', 'source_signed_out'] as const) assert.deepEqual(restsOn(c, '/mail'), [], c);
});
test('nothing’s asked about a failure that isn’t a fault, and what’s down elsewhere isn’t blamed', async () => {
  let n = 0; const ask = (is: Standing | null) => async () => { n++; return is; }; assert.deepEqual(await wrong('not_found', '/mail', undefined, ask(with_({ mail: 'down' }))), { answers: false, down: false }); assert.equal(n, 0);
  assert.deepEqual(await wrong('busy', '/mail', undefined, ask(with_({ mail: 'down' }))), { answers: true, down: true }); assert.deepEqual(await wrong('busy', '/library', undefined, ask(with_({ mail: 'down' }))), { answers: true, down: false }); assert.deepEqual(await wrong('busy', '/library', undefined, ask(with_({ open: 'down' }))), { answers: true, down: true });
  assert.deepEqual(await wrong('busy', '/mail', undefined, ask(with_({ mail: 'slow' }))), { answers: true, down: false }); assert.deepEqual(await wrong('busy', '/mail', undefined, ask(null)), { answers: false, down: false });
});
