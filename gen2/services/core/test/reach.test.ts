// An assistant that was given only some spaces, against every route of core's that one can call. Maya's household, which it wasn't
// given, holds one of each thing with ZEBRA in all it says, and Tom, who's nowhere else. For each route the table says what Maya
// herself finds there, or this would prove nothing: she sees ZEBRA, and the assistant never does, nor anything of Tom.
import test, { describe } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { prefixOf, routes, type Actor, type NewItem } from '@inflite/contract';
import { background } from '@inflite/server'; import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { roleIn, visible, within } from '../src/spaces.ts';
import { ada, add, at, envWith, home, meteo, online, shared } from './scene.ts';
import { market } from '../../../tools/older/prices.mjs';
(globalThis as any).FixedLengthStream ??= class extends TransformStream { constructor(_n: number) { super(); } };

const T = Date.now(), H = 3600e3, D = 24 * H, dayOf = (t: number) => new Date(t).toISOString().slice(0, 10), today = dayOf(T), ahead = (n: number) => dayOf(T + n * D), ago = (n: number) => dayOf(T - n * D), soon = at(ahead(2), '12:00'), later = at(ahead(2), '13:00');
const HOUSE = 'spc_ZEBRA', CLUB = 'spc_club';
const maya = testActor({ account: 'acc_maya', name: 'Maya', home }), tom = testActor({ account: 'acc_tom', name: 'Tom ZEBRA' });
const ALL = ['day:read', 'items:read', 'notes:read', 'items:write', 'people:read', 'plans:write', 'rides:read', 'rides:write', 'health:write', 'weather:read', 'money:read'] as const;
/** An assistant of Maya's that may read all there is, everywhere she is; one that was only given the club; and one that was given no shared space. */
const whole = testActor({ account: 'acc_maya', name: 'Maya', home, via: 'app', access: 'app_1', app: 'Helper', scopes: [...ALL], fresh: false }), limited: Actor = { ...whole, spaces: [CLUB] }, alone: Actor = { ...whole, spaces: [] };
/** Anything of the household's: its words, its id and its things' ids, which have ZEBRA in them too, and whoever's only in it. */
const HIDDEN = /ZEBRA|acc_tom/;
const where = (s: string) => { const i = s.search(HIDDEN); return s.slice(Math.max(0, i - 160), i + 60); };

class Files { all = new Map<string, string | Uint8Array>([['files/house', 'ZEBRA'], ['files/housewas', 'ZEBRA'], ['files/otter', 'OTTER'], ['files/otterwas', 'OTTER'], ['photos/tom', 'ZEBRA'], ['photos/ada', 'ADA']]); up: string[] = [];
  async head(k: string) { const b = this.all.get(k); return b === undefined ? null : { size: b.length, etag: 'e', httpEtag: '"e"' }; }
  async get(k: string) { const b = this.all.get(k); return b === undefined ? null : { size: b.length, body: new Blob([b as string]).stream() }; }
  async createMultipartUpload(k: string) { return { uploadId: `u:${k}` }; }
  resumeMultipartUpload(k: string) { const me = this; return { async uploadPart(n: number, s: ReadableStream) { me.up.push(await new Response(s).text()); return { etag: `p${n}` }; }, async complete() { me.all.set(k, 'x'.repeat(8)); }, async abort() {} }; }
  async put(k: string, v: unknown) { this.all.set(k, v instanceof Uint8Array ? v : String(v)); } async delete() {} }

async function scene() {
  const env = envWith({ FILES: new Files() as never }), core = tester('core', handlers, env) as any, db = env.DB as D1Database, me = maya.account, id: Record<string, string> = {}, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run();
  await shared(env, HOUSE, 'ZEBRA house', [[maya, 'owner'], [tom, 'edit']]); await shared(env, CLUB, 'Club', [[maya, 'owner'], [ada, 'edit']]);
  let n = 0; const own = async (k: string, item: object, x: object = {}) => (id[k] = (await add(env, maya, { data: {}, ...item } as NewItem, x, T - H)).id), house = (k: string, item: object, x: object = {}) => own(k, { space: HOUSE, id: `${prefixOf((item as NewItem).type ?? 'activity')}_ZEBRA${k}${String(++n).padStart(22 - k.length, '0')}`, ...item }, x), club = (k: string, item: object) => own(k, { space: CLUB, ...item });
  const when = { starts: soon, ends: later };
  /* one of each in the household, and in the club */
  await house('person', { type: 'person', title: 'ZEBRA plumber', data: { emails: ['zebra@ZEBRA.example'], phones: ['01632 960001'], notes: 'ZEBRA', birthday: ahead(2), address: 'ZEBRA' } }); await house('place', { type: 'place', title: 'ZEBRA hall', data: { lat: 50.9, lon: 0, saved: true, address: 'ZEBRA' } });
  await house('event', { type: 'event', title: 'ZEBRA dinner', ...when, data: { location: 'ZEBRA', notes: 'ZEBRA', people: [id.person] } }); await house('task', { type: 'task', title: 'ZEBRA bins', data: { due: today, notes: 'ZEBRA' } });
  await house('folder', { type: 'document', title: 'ZEBRA folder', data: { kind: 'folder' } }); await house('note', { type: 'document', title: 'ZEBRA note', data: { kind: 'note', body: '<p>ZEBRA</p>', folder: id.folder } });
  await house('file', { type: 'document', title: 'ZEBRA.txt', data: { kind: 'file', file: 'files/house', mime: 'text/plain', size: 5 } }, { file: true }); await house('trip', { type: 'trip', title: 'ZEBRA Whitby', ...when, data: { parts: [], notes: 'ZEBRA' } });
  await house('ride', { type: 'activity', title: 'ZEBRA club ride', ...when, data: { sport: 'ride', planned: true, notes: 'ZEBRA' } });
  await house('bill', { type: 'money', title: 'ZEBRA gas', data: { kind: 'bill', amount: -4200, currency: 'GBP', due: today, repeat: { every: 'week', interval: 4 } } }); await house('share', { type: 'money', title: 'ZEBRA shares', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'HVL.L', units: 10, since: '2020-01-01' } }); await house('watch', { type: 'money', title: 'ZEBRA followed', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'HVL.L' } }); await house('account', { type: 'money', title: 'ZEBRA joint', data: { kind: 'account', amount: 5000, currency: 'GBP', account: 'ZEBRA' } });
  for (const [k, d] of [['paid', 28], ['paid2', 56]] as const) await house(k, { type: 'money', title: 'ZEBRA gas', allDay: ago(d), data: { kind: 'payment', amount: -4200, currency: 'GBP' } }); for (const d of [5, 33, 61]) await house(`choir${d}`, { type: 'money', title: 'ZEBRA choir', allDay: ago(d), data: { kind: 'payment', amount: -1500, currency: 'GBP' } });
  // (and one that looks as if it paid a bill of her own)
  await house('phone', { type: 'money', title: 'My phone', allDay: ago(56), data: { kind: 'payment', amount: -900, currency: 'GBP' } });
  await club('cevent', { type: 'event', title: 'Club dinner', ...when }); await club('ctask', { type: 'task', title: 'Club kit', data: { due: today } }); await club('cnote', { type: 'document', title: 'Club rules', data: { kind: 'note', body: '<p>Club</p>' } }); await club('cperson', { type: 'person', title: 'Club captain', data: { emails: [], phones: [] } }); await club('cbill', { type: 'money', title: 'Club fees', data: { kind: 'bill', amount: -900, currency: 'GBP', due: today } });
  /* hers alone, tied to what's in the household: a note that links to it, and a bill of her own */
  await own('event2', { type: 'event', title: 'Their party', ...when, space: HOUSE, id: `itm_${'5'.repeat(26)}`, data: { notes: 'ZEBRA' } }); await db.prepare("UPDATE items SET title = 'ZEBRA party' WHERE id = ?1").bind(id.event2).run();
  await own('mine', { type: 'document', title: 'My list', links: [id.event2], data: { kind: 'note', body: '<p>Milk</p>' } }); await own('myfolder', { type: 'document', title: 'My folder', data: { kind: 'folder' } }); await own('mybill', { type: 'money', title: 'My phone', data: { kind: 'bill', amount: -900, currency: 'GBP', due: today, repeat: { every: 'week', interval: 4 } } });
  /* and hers alone, but with something of theirs in what InFlite says of it: a ride her plan put there for the race, what a plan of an assistant's changed, and who she says Tom is */
  await own('plans', { type: 'activity', title: 'Openers', ...when, id: 'itm_fit-000000000000000000000001', data: { sport: 'ride', planned: true, notes: 'Openers: ZEBRA race is tomorrow' } }, { by: 'rule', who: 'Your plan', title: 'Added by your plan', text: 'Openers: ZEBRA race is tomorrow', say: 'Your plan added “Openers”: ZEBRA race is tomorrow' });
  await own('asked', { type: 'task', title: 'Bread', data: { due: today } }, { by: 'token', title: 'Add “Bread” and change “ZEBRA dinner”', text: 'ZEBRA' }); await own('tomcard', { type: 'person', title: 'Tom Hall', data: { emails: [], phones: [], account: 'acc_tom', same: [id.person] } });
  /* the file was something else before; something's in the Bin; and there are photos */
  await run("INSERT INTO stored (key, account, who, size, mime, made) VALUES ('files/housewas', ?1, ?1, 5, 'text/plain', 1)", me); await run("INSERT INTO versions (id, item, key, at) VALUES ('ver_was', ?1, 'files/housewas', ?2)", id.file, T);
  await house('binned', { type: 'document', title: 'ZEBRA in the Bin', data: { kind: 'note', body: '' } }); await core.ok(maya, 'items.remove', { params: { id: id.binned }, query: { version: 1 } });
  for (const [a, k] of [['acc_tom', 'tom'], ['acc_ada', 'ada']]) await run('INSERT INTO photos (account, key, v, at) VALUES (?1, ?2, ?3, 1)', a, `photos/${k}`, k === 'tom' ? 'ZEBRA' : 'v1');
  /* and what's hers, or the club's, that's a file, a folder or a route, with a note or two that are in one or say so */
  await own('pdf', { type: 'document', title: 'OTTER lease.pdf', data: { kind: 'file', file: 'files/otter', mime: 'text/plain', size: 5, expires: ahead(3) }, links: [id.cperson] }, { file: true }); await own('drawer', { type: 'document', title: 'OTTER drawer', data: { kind: 'folder' } }); await own('loop', { type: 'document', title: 'OTTER loop', data: { kind: 'route', by: 'road', distance: 40000, climb: 300 } });
  await club('cpdf', { type: 'document', title: 'OTTER fixtures', data: { kind: 'folder' } }); await own('kept', { type: 'document', title: 'Kept note', data: { kind: 'note', body: '<p>Kept</p>', folder: id.drawer }, links: [id.pdf] }); await own('meet', { type: 'event', title: 'Sign the lease', ...when, data: {}, links: [id.pdf] }); await own('away', { type: 'trip', title: 'Whitby', ...when, data: { parts: [{ id: 'p1', kind: 'train', title: 'Train', starts: soon, ticket: id.pdf }] } });
  await own('loopride', { type: 'activity', title: 'Round the lanes', ...when, data: { sport: 'ride', planned: true, route: id.loop } }); await run('INSERT INTO pins (account, item, at) VALUES (?1, ?2, 1), (?1, ?3, 2)', me, id.pdf, id.kept); await run("INSERT INTO stored (key, account, who, size, mime, made) VALUES ('files/otterwas', ?1, ?1, 5, 'text/plain', 1)", me); await run("INSERT INTO versions (id, item, key, at) VALUES ('ver_otter', ?1, 'files/otterwas', ?2)", id.pdf, T);
  await house('lane', { type: 'document', title: 'ZEBRA lanes', data: { kind: 'route', by: 'quiet', distance: 30000, climb: 200, line: 'ZEBRA', through: [{ lat: 50.9, lon: 0, label: 'ZEBRA gate' }] } });
  await own('oldloop', { type: 'document', title: 'OTTER old loop', data: { kind: 'route', by: 'road' } }); await core.ok(maya, 'items.remove', { params: { id: id.oldloop }, query: { version: 1 } }); await own('olddrawer', { type: 'document', title: 'OTTER old drawer', data: { kind: 'folder' } }); await own('went', { type: 'document', title: 'Went with it', data: { kind: 'note', body: '', folder: id.olddrawer } }); await core.ok(maya, 'items.remove', { params: { id: id.olddrawer }, query: { version: 1, all: '1' } });
  /* Fitness and Astra are here */
  for (const a of ['acc_maya', 'acc_tom', 'acc_ada']) { await run("INSERT INTO homes (account, part, at) VALUES (?1, 'gen1-fitness', 1)", a); await run("INSERT INTO crossings (account, area, state, started, switched) VALUES (?1, 'astra', 'on', 1, 1)", a); }
  // (three she's done: one kept in the household, one of her own that's shown to the household, and one that's only hers)
  const rode = async (k: string, h: number) => { await run("INSERT OR REPLACE INTO fit_activities (item, account, start, day, sport, seconds, metres, climb, load, how, sums, worked, updated) VALUES (?1, ?2, ?3, ?4, 'ride', ?5, 25000, 300, 60, 'power', json_object('secs', ?5, 'moving', ?5), 99, 1)", id[k], me, T - h * H, dayOf(T - h * H), /* (the household's is always the longest, so it's the one a year names) */ k === 'done' ? 3660 : 3600); for (const [at, v] of [[300, 300], [1200, 260]]) await run("INSERT OR REPLACE INTO fit_bests (item, kind, at, value, account, sport, day) VALUES (?1, 'power', ?2, ?3, ?4, 'ride', ?5)", id[k], at, v! + (k === 'done' ? 50 : 0), me, dayOf(T - h * H)); }, did = (h: number) => ({ type: 'activity', starts: new Date(T - h * H).toISOString(), ends: new Date(T - (h - 1) * H).toISOString(), data: { sport: 'ride', planned: false, done: true, minutes: 60, distance: 25000 } });
  await house('done', { title: 'ZEBRA done', ...did(2) }); await rode('done', 2); await own('shown', { title: 'Shown ride', ...did(30) }); await rode('shown', 30); await own('own', { title: 'Own ride', ...did(50) }); await rode('own', 50);
  await run('INSERT OR REPLACE INTO fit_shares (item, space, account, words, shown, day, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)', id.shown, HOUSE, me, 'ZEBRA', JSON.stringify({ name: 'ZEBRA outing', sport: 'ride', day: ago(1), minutes: 60, indoor: false }), ago(1)); await run("INSERT OR REPLACE INTO fit_words (id, item, space, account, text, at) VALUES ('wrd_tom', ?1, ?2, 'acc_tom', 'ZEBRA nice', 1)", id.shown, HOUSE); await run('INSERT OR REPLACE INTO fit_kudos (item, space, account, at) VALUES (?1, ?2, ?3, 1)', id.shown, HOUSE, 'acc_tom');
  // (a session and a race she keeps in the household's diary, and one of each that's only hers. The household's is a little sooner, so that it's always the one that's next)
  const workout = (name: string) => JSON.stringify({ id: 'hills', name, sport: 'ride', kind: '', about: name, steps: [{ kind: 'steady', secs: 3600, from: .7 }] }), planned = { type: 'activity', ...when, data: { sport: 'ride', planned: true } };
  for (const [k, name] of [['ses', 'ZEBRA hills'], ['mysession', 'My hills']] as const) { await (k === 'ses' ? house : own)(k, { ...planned, ...(k === 'ses' ? { starts: at(ahead(2), '11:45') } : {}), title: name }); await run("INSERT OR REPLACE INTO fit_sessions (id, account, day, sport, workout, why, by, made, updated) VALUES (?1, ?2, ?3, 'ride', ?4, ?5, 'you', 1, 1)", id[k], me, ahead(2), workout(name), name); }
  await run("INSERT OR REPLACE INTO fit_sessions (id, account, day, sport, workout, why, eased, by, made, updated) VALUES (?1, ?2, ?3, 'ride', ?4, 'Openers: ZEBRA race is tomorrow', '{\"was\":\"Hills\",\"say\":\"ZEBRA\"}', 'plan', 1, 1)", id.plans, me, ahead(2), workout('Openers'));
  for (const [k, name] of [['race', 'ZEBRA race'], ['myrace', 'My race']] as const) { await (k === 'race' ? house : own)(k, { type: 'activity', title: name, allDay: ahead(20), data: { sport: 'ride', planned: true } }); await run("INSERT OR REPLACE INTO fit_races (id, account, item, name, kind, day, revision, updated) VALUES (?1, ?2, ?3, ?4, 'race', ?5, 2, 1)", `rac_${k}`, me, id[k], name, ahead(20)); }
  await run("INSERT OR REPLACE INTO fit_workouts (id, account, name, sport, workout, made, updated) VALUES ('own-hills', ?1, 'My own hills', 'ride', ?2, 1, 1)", me, workout('My own hills')); await run("INSERT OR REPLACE INTO fit_gear (id, account, kind, name, since, updated) VALUES ('ger_x', ?1, 'bike', 'My bike', '2026-01-01', 1)", me);
  // (a race for the household, which she's in, and Tom's time on that course)
  await run("INSERT INTO astra_events (id, host, space, title, kind, course, starts, series, round, made) VALUES ('ast_ZEBRA', 'acc_tom', ?1, 'ZEBRA cup', 'race', 'lake', ?2, 'ast_ZEBRA', 0, 1)", HOUSE, Date.parse(soon)); for (const [a, who] of [['acc_maya', 'Maya'], ['acc_tom', 'Tom ZEBRA']]) await run("INSERT INTO astra_entries (event, account, name, team, joined) VALUES ('ast_ZEBRA', ?1, ?2, 1, 1)", a, who);
  await run("INSERT INTO astra_events (id, host, space, title, kind, course, starts, series, round, made) VALUES ('ast_club', 'acc_ada', ?1, 'Club cup', 'race', 'lake', ?2, 'ast_club', 0, 1)", CLUB, Date.parse(soon)); await run('INSERT INTO astra_bases (space, cafe) VALUES (?1, 7)', HOUSE);
  for (const a of ['acc_tom', 'acc_ada', 'acc_maya']) await run("INSERT INTO astra_times (account, course, seconds, trace, scope, made) VALUES (?1, 'lake', 1800, '[[0,0],[18000,21800]]', 'friends', ?2)", a, T);
  return { env, core, db, id, run, /** the version her own things are at */ v: 1 };
}
type S = Awaited<ReturnType<typeof scene>>; type Args = Record<string, any>;
const prices = market({ open: true }), sky = (u: URL) => { if (/open-meteo/.test(u.hostname)) return meteo('Europe/London', ago(1), 9); const a = prices.answer(u); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; };
let kept: Promise<S> | undefined; const stage = () => kept ??= scene();
/** What a route says to someone, as text, or the code it refuses with. */
async function say(s: S, who: Actor, name: string, args: Args = {}): Promise<{ ok: boolean; code: string; text: string }> {
  return online(sky, async () => {
    if ((routes as any)[name].raw) { const r: Response = await s.core.raw(who, name, args), text = [...r.headers].join('\n') + await r.text(); return { ok: r.ok, code: r.ok ? '' : /"code":"(\w+)"/.exec(text)![1]!, text }; }
    const r = await s.core.call(who, name, args); return r.ok ? { ok: true, code: '', text: JSON.stringify(r.body) } : { ok: false, code: r.error.code, text: JSON.stringify(r.error) };
  });
}

/** What each route is asked, one after the other, and whether Maya finds ZEBRA in the answers taken together: if not, why there's none of it to find. */
interface Row { ask?: (s: S) => Args[]; finds: true | string }
const its = (...k: string[]) => (s: S): Args[] => k.map((x) => ({ params: { id: s.id[x] ?? x } })), of = (...q: Args[]) => () => q.map((query) => ({ query }));
const SUMS = 'her own sums, with no name in them', OWN = 'only ever hers, and in no space', SPOT = 'the weather at a spot, whoever asks';
const TABLE: Record<string, Row> = {
  'day.get': { ask: of({ from: today, to: ahead(4) }), finds: true }, 'items.better': { ask: (s) => ['event', 'mine', 'ride'].map((k) => ({ params: { id: s.id[k] } })), finds: true }, 'changes.list': { ask: of({}, { since: ago(20) }), finds: true }, 'day.gaps': { ask: of({ from: today, to: ahead(4), minutes: 60 }), finds: 'only when, and gaps.test.ts has what’s counted' }, 'likes.get': { finds: OWN }, 'items.list': { ask: (s) => [{ query: { limit: 100 } }, { query: { limit: 100, link: s.id.event2 } }, ...['event', 'task', 'document', 'person', 'place', 'activity', 'money', 'trip'].map((type) => ({ query: { type, limit: 100 } }))], finds: true },
  'items.get': { ask: its('mine', 'mybill', 'shown', 'event', 'task', 'note', 'folder', 'file', 'place', 'person', 'bill', 'trip', 'ride', 'plans', 'tomcard', 'asked'), finds: true },
  'people.list': { ask: of({}, { q: 'ZEBRA' }, { friends: 'new' }), finds: true }, 'people.get': { ask: its('person', 'cperson', 'tomcard'), finds: true },
  'library.get': { ask: (s) => [{ query: {} }, { query: { folder: s.id.folder } }], finds: true }, search: { ask: of({ q: 'ZEBRA' }, { q: 'zebra gas' }, { q: 'hall' }), finds: true },
  'file.get': { ask: its('file'), finds: true }, 'file.versions': { ask: its('file'), finds: true }, 'file.version': { ask: (s) => [{ params: { id: s.id.file, version: 'ver_was' } }], finds: true }, 'files.room': { finds: true }, 'bin.list': { ask: of({}, { q: 'ZEBRA' }), finds: true },
  'photo.list': { finds: true }, 'photo.get': { ask: () => [{ params: { account: 'acc_tom' } }], finds: true },
  'weather.get': { ask: (s) => [{ query: { place: s.id.place } }, { query: {} }], finds: true }, 'weather.places': { finds: true }, 'weather.warnings': { ask: of({ lat: 50.9, lon: 0 }), finds: SPOT }, 'weather.more': { ask: of({ lat: 50.9, lon: 0 }), finds: SPOT }, 'weather.record': { ask: of({ lat: 50.9, lon: 0 }), finds: SPOT },
  'fitness.get': { ask: of({}, { look: '1' }), finds: true }, 'fitness.routes': { ask: of({}, { q: 'ZEBRA' }), finds: true }, 'fitness.week': { ask: of({ from: today }, { from: ahead(2) }), finds: true }, 'fitness.activities': { ask: of({}, { q: 'ZEBRA' }), finds: true }, 'fitness.activity': { ask: its('done', 'shown', 'own'), finds: true },
  'fitness.progress': { ask: of({ from: ago(300), to: ahead(1) }), finds: true }, 'fitness.records': { ask: of({}), finds: true }, 'fitness.year': { ask: () => [{ params: { year: today.slice(0, 4) } }, { params: { year: dayOf(T - 2 * H).slice(0, 4) } }], finds: true }, 'fitness.totals': { finds: SUMS }, 'fitness.figures': { ask: of({ from: ago(300), to: ahead(1) }), finds: true }, 'fitness.nights': { ask: of({ from: ago(30), to: today }), finds: OWN }, 'fitness.numbers': { finds: SUMS },
  'plan.get': { ask: of({ from: today, to: ahead(30) }), finds: true }, 'session.get': { ask: its('ses', 'mysession', 'plans'), finds: true }, 'workouts.list': { ask: of({}), finds: OWN }, 'workouts.get': { ask: its('own-hills'), finds: OWN }, 'races.list': { finds: true }, 'races.get': { ask: its('rac_race', 'rac_myrace'), finds: true }, 'gear.list': { finds: OWN }, 'share.list': { ask: of({}, { space: HOUSE }), finds: true },
  'astra.home': { finds: true }, 'astra.kept': { ask: () => ['garage', 'career'].map((what) => ({ params: { what } })), finds: OWN }, 'astra.road': { finds: OWN }, 'astra.board': { ask: () => [{ params: { course: 'lake' } }], finds: true }, 'astra.ghost': { ask: () => [{ params: { course: 'lake', account: 'acc_tom' } }], finds: true }, 'astra.events': { ask: of({}, { past: '1' }), finds: true }, 'astra.event': { ask: its('ast_ZEBRA'), finds: true },
  'money.get': { finds: true }, 'money.company': { ask: of({ symbol: 'HVL.L' }), finds: true }, 'money.chart': { ask: of({ symbol: 'HVL.L', range: 'year' }), finds: 'prices anyone may ask for' }, 'money.worth': { ask: of({}, { range: 'year' }), finds: SUMS }, 'money.income': { ask: of({}), finds: true }, 'money.find': { ask: of({ q: 'HVL' }), finds: true }, 'money.news': { ask: of({}), finds: 'headlines anyone could read' }, 'money.regular': { finds: true }, 'money.past': { ask: its('bill', 'mybill'), finds: true },
};
const reads: string[] = Object.entries(routes).filter(([, r]) => 'scope' in r && r.scope && r.service === 'core' && r.method === 'GET').map(([n]) => n);
const asked = (s: S, name: string): Args[] => TABLE[name]!.ask?.(s) ?? [{}];

test('every route an assistant can read by is in the table', () => assert.deepEqual([reads.filter((n) => !TABLE[n]), Object.keys(TABLE).filter((n) => !reads.includes(n))], [[], []]));
/** All that's wrong with what these are told by one route: anything of the household's, or a refusal Maya herself doesn't get but for there being no such thing. */
async function told(s: S, name: string, who: Record<string, Actor>, args = asked(s, name)): Promise<{ wrong: string[]; hers: string }> {
  const wrong: string[] = [], hers: string[] = [], no = new Set(['not_found']);
  for (const a of args) { const r = await say(s, maya, name, a); if (r.ok) hers.push(r.text); else no.add(r.code); if (!r.ok && HIDDEN.test(JSON.stringify(a))) wrong.push(`Maya herself: ${r.code} for ${JSON.stringify(a)}`); }
  for (const [n, w] of Object.entries(who)) for (const a of args) { const r = await say(s, w, name, a); if (HIDDEN.test(r.text)) wrong.push(`${n}, asked ${JSON.stringify(a)}: ${where(r.text)}`); if (!r.ok && !no.has(r.code)) wrong.push(`${n}: ${r.code}`); }
  return { wrong, hers: hers.join() };
}
const narrowed = { limited, alone, 'the same, by hand': { ...maya, spaces: [CLUB] } as Actor };
describe('nothing from a space it wasn’t given', () => { for (const name of reads) test(name, async () => {
  const s = await stage(), { wrong, hers } = await told(s, name, narrowed), { finds } = TABLE[name]!; assert.equal(wrong.join('\n'), '');
  assert.equal(HIDDEN.test(hers), finds === true, finds === true ? 'Maya should find it here, or there’s nothing to keep back' : `there is some to find: ${where(hers)}`);
}); });
test('one that was given everything finds all that she does, and one that was given the club finds the club’s', async () => {
  const s = await stage(), text = async (who: Actor, name: string) => { const all: string[] = []; for (const a of asked(s, name)) { const r = await say(s, who, name, a); all.push(r.ok ? r.text : r.code); } return all.join('\n'); };
  for (const name of ['day.get', 'items.list', 'items.get', 'people.list', 'library.get', 'search', 'fitness.week', 'races.list', 'astra.events', 'money.get', 'money.past', 'photo.get']) assert.ok(HIDDEN.test(await text(whole, name)), name);
  for (const [name, has] of Object.entries({ 'day.get': 'Club dinner', 'items.list': 'Club kit', 'people.list': 'Club captain', 'library.get': 'Club rules', 'astra.events': 'Club cup', 'money.get': 'Club fees', 'photo.list': 'acc_ada', 'weather.get': 'Lewes' })) assert.ok((await text(limited, name)).includes(has), name);
  assert.ok(!(await text(alone, 'items.list')).includes('Club kit')); assert.ok((await text(alone, 'items.list')).includes('My list')); assert.ok((await text(alone, 'races.list')).includes('My race'));
});

/* Files and photos aren't part of what an assistant gets. Of what's in her Library it has her notes and lists, whatever it was given, and nothing says there's more. */
const OTTERS: Record<string, (s: S) => Args[]> = {
  'items.list': (s) => [{ query: { limit: 100 } }, { query: { type: 'document', limit: 100 } }, ...['pdf', 'drawer', 'loop', 'kept', 'cperson'].map((k) => ({ query: { link: s.id[k], limit: 100 } }))], 'items.get': its('pdf', 'drawer', 'loop', 'cpdf', 'kept', 'meet', 'away', 'loopride', 'cperson'), 'people.get': its('cperson'), search: of({ q: 'OTTER' }, { q: 'otter lease' }),
  'library.get': (s) => [{}, ...['note', 'list', 'file', 'route', 'trip'].map((kind) => ({ query: { kind } })), { query: { folder: s.id.drawer } }, { query: { space: CLUB } }].map((q) => ({ query: {}, ...q })), 'file.get': its('pdf'), 'file.versions': its('pdf'), 'file.version': (s) => [{ params: { id: s.id.pdf, version: 'ver_otter' } }], 'files.room': () => [{}], 'bin.list': of({}, { q: 'OTTER' }, { kind: 'file' }, { kind: 'route' }, { q: 'went' }),
};
describe('no assistant gets a file, or hears there is one', () => {
  const key: Actor = { ...whole, via: 'token' }; for (const name of reads) test(name, async () => {
    const s = await stage(), all = async (who: Actor) => (await Promise.all([...asked(s, name), ...OTTERS[name]?.(s) ?? []].map((a) => say(s, who, name, a)))).map((r) => r.text).join('\n'); for (const who of [whole, limited, { ...whole, scopes: ['notes:read'] } as Actor]) { const t = (await all(who)).replaceAll(name === 'fitness.routes' && who.scopes !== '*' && who.scopes.includes('rides:read') ? 'OTTER loop' : '-', ''); assert.ok(!/OTTER|files\/otter/.test(t), t.slice(Math.max(0, t.search(/OTTER/) - 200), t.search(/OTTER/) + 60)); }
    for (const who of [maya, key]) assert.equal(/OTTER/.test(await all(who)), name in OTTERS || ['people.list', 'fitness.routes', 'changes.list'].includes(name), `${who.via}: her own screens and keys are as they were`);
  });
  // (the routes she keeps are told by name to one that sees her training, and by nothing else. Never one in the Bin, nor where any of them goes)
  test('but for her routes, by name', async () => { const s = await stage(), r = await say(s, whole, 'fitness.routes'), b = JSON.parse(r.text) as { kept: Record<string, unknown>[] }; assert.deepEqual(b.kept.map((x) => x.title).sort(), ['OTTER loop', 'ZEBRA lanes']); assert.ok(b.kept.every((x) => Object.keys(x).every((k) => ['id', 'title', 'distance', 'climb', 'by', 'through', 'open'].includes(k)))); assert.equal((await say(s, { ...whole, scopes: ['items:read', 'notes:read'] } as Actor, 'fitness.routes')).code, 'not_allowed'); });
  test('it’s as if it had never been', async () => {
    const s = await stage(), get = async (name: string, args: Args, who = whole) => { const got = await say(s, who, name, args), r = { ...got, text: got.text.replace(/,"request":"\w+"/, '') }; return { ...r, body: r.text.startsWith('{') ? JSON.parse(r.text) : null }; }, nowhere = { params: { id: 'doc_nowhere' } };
    for (const k of ['pdf', 'drawer', 'loop', 'cpdf']) for (const name of ['items.get', 'file.get', 'file.versions']) assert.equal((await get(name, { params: { id: s.id[k] } })).text, (await get(name, nowhere)).text, `${name} ${k}`);
    assert.equal((await get('file.version', { params: { id: s.id.pdf, version: 'ver_otter' } })).text, (await get('file.version', { params: { id: 'doc_nowhere', version: 'ver_otter' } })).text); assert.equal((await get('files.room', {})).code, 'not_found');
    assert.deepEqual((await get('items.get', { params: { id: s.id.kept } })).body.linked, []); assert.deepEqual((await get('items.get', { params: { id: s.id.meet } })).body.linked, []); assert.deepEqual((await get('library.get', { query: { kind: 'file' } })).body, { items: [], next: null, pinned: [] });
    const bin = (await get('bin.list', { query: {} })).body; assert.deepEqual(bin.kinds.map((x: { kind: string }) => x.kind).filter((k: string) => k !== 'note'), []); const plan = (id: string) => get('plans.make', step({ do: 'remove', target: id })); assert.deepEqual([await plan(s.id.pdf!), await plan(s.id.loop!)], [await plan('doc_nowhere'), await plan('doc_nowhere')]);
    const make = (id: string) => get('plans.make', step({ do: 'create', item: task({ id }) })); assert.equal((await make(s.id.pdf!)).ok, true, 'nor is its id taken');
  });
  test('and a note is where it can be found, though it’s in a folder, or went into the Bin with one', async () => {
    const s = await stage(), titles = async (name: string, query: object, who: Actor) => { const b = JSON.parse((await say(s, who, name, { query })).text); return (b.items as { title: string }[]).map((x) => x.title); };
    assert.ok((await titles('library.get', {}, whole)).includes('Kept note')); assert.ok(!(await titles('library.get', {}, maya)).includes('Kept note')); const gone = JSON.parse((await say(s, whole, 'bin.list', { query: {} })).text).items as { title: string; folder?: string }[]; assert.equal(gone.find((x) => x.title === 'Went with it')!.folder, undefined); assert.ok(!(await titles('bin.list', {}, maya)).includes('Went with it'));
  });
});

test('nor can it be named, linked to, or searched for', async () => {
  const s = await stage(), get = (who: Actor, name: string, args: Args) => say(s, who, name, args);
  for (const [name, r] of Object.entries(routes)) { const q = 'query' in r && r.query ? (r.query as any).shape : {}; if (!reads.includes(name) || !('space' in q)) continue;
    const more = name === 'day.get' ? { from: today, to: ahead(4) } : {}, a = await get(limited, name, { query: { ...more, space: HOUSE } }), b = await get(limited, name, { query: { ...more, space: 'spc_nowhere' } }); assert.deepEqual([a.ok, a.code], [b.ok, b.code], name); assert.ok(!HIDDEN.test(a.text), name); assert.ok(HIDDEN.test((await get(maya, name, { query: { ...more, space: HOUSE } })).text), `${name}: Maya can name it`); }
  for (const k of ['event', 'event2', 'task', 'note', 'folder', 'file', 'place', 'trip', 'person', 'bill', 'ride', 'done', 'ses']) for (const who of Object.values(narrowed)) assert.deepEqual(await get(who, 'items.get', { params: { id: s.id[k] } }), await get(who, 'items.get', { params: { id: 'itm_nowhere' } }), k);
  const linked = async (who: Actor) => (JSON.parse((await get(who, 'items.get', { params: { id: s.id.mine } })).text) as { linked: { id: string }[] }).linked.map((x) => x.id); assert.deepEqual([await linked(maya), await linked(whole), await linked(limited)], [[s.id.event2], [s.id.event2], []]);
  const found = async (who: Actor, q: string) => (JSON.parse((await get(who, 'search', { query: { q } })).text) as { results: { title: string }[] }).results.map((x) => x.title);
  assert.ok((await found(maya, 'ZEBRA')).length > 5); assert.deepEqual(await found(limited, 'ZEBRA'), []); assert.deepEqual(await found(alone, 'ZEBRA'), []); assert.deepEqual(await found(limited, 'openers'), ['Openers']); assert.deepEqual(await found(limited, 'openers zebra'), ['Openers'], 'by the word that’s its own, as it’d be with any other word');
});

/** What a route that writes is asked, naming something with `x`: what's in the household, and then what's nowhere. Or why it names nothing. `same`: Maya hears the same of either too. */
type Ask = (x: (k: string) => string, s: S) => Args; const MADE: Record<string, string> = { space: 'spc_nowhere', tom: 'acc_nobody' };
const step = (o: object) => ({ body: { title: 'P', steps: [{ id: 's1', when: '', say: 'x', ...o }] } }), task = (o = {}) => ({ type: 'task', title: 'Kit', data: {}, ...o }), id = (k: string, more = {}): Ask => (x) => ({ params: { id: x(k) }, ...more }), went = { completion: 'completed', reason: 'none', effort: 5, revision: 0 };
const gpx = `<gpx version="1.1" creator="x"><trk><trkseg>${Array.from({ length: 40 }, (_, i) => `<trkpt lat="${50.8 + i * .002}" lon="0.01"><ele>10</ele><time>${new Date(T - 90 * H + i * 60e3).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
/** (an app's own id for a new thing is never used, so whether something has it is nothing to one that was given everything either) */
const OWN_ID: Ask = (x) => step({ do: 'create', item: task({ id: x('event2') }) });
const WRITES: Record<string, Ask[] | string> = {
  'items.make': [(x) => ({ body: task({ space: x('space') }) })], 'items.change': [id('event', { body: { version: 1, title: 'No' } }), (x, s) => ({ params: { id: s.id.mine }, body: { version: s.v, space: x('space') } }), (x, s) => ({ params: { id: s.id.myfolder }, body: { version: s.v, data: { folder: x('folder') } } })],
  'items.remove': [id('task', { query: { version: 1 } })], 'items.pin': [id('note', { body: { on: true } }), id('trip', { body: { on: false } })], 'file.start': [(x) => ({ body: { name: 'a.txt', size: 8, mime: 'text/plain', space: x('space') } }), (x) => ({ body: { name: 'a.txt', size: 8, mime: 'text/plain', folder: x('folder') } }), (x) => ({ body: { name: 'a.txt', size: 8, mime: 'text/plain', replaces: x('file') } })],
  'file.part': [(x) => ({ params: { id: x('upload'), n: 1 }, raw: 'x'.repeat(8), headers: { 'content-length': '8' } })], 'file.finish': [id('upload', { body: { etags: ['a'] } })], 'file.back': [(x) => ({ params: { id: x('file'), version: 'ver_was' } })], 'file.copy': [id('file', { body: {} }), (x) => ({ params: { id: x('file') }, body: { space: 'me' } })],
  'likes.suggest': 'it names nothing: a few words, for her alone to answer', 'bin.restore': [id('binned')], 'journal.undo': [id('entry')], 'fitness.move': [id('ride', { body: { starts: later } })], 'fitness.night': OWN, 'fitness.check': OWN, 'money.plan': OWN, 'astra.keep': OWN, 'astra.road.keep': OWN, 'astra.road.drop': OWN, 'astra.time': OWN, 'astra.time.share': OWN, 'astra.time.drop': OWN, 'session.add': 'it names nothing but its own id',
  'plans.wish': 'only ever hers. A place it names is looked for in what it can see, which two-worlds.test.ts and wishes.test.ts ask', 'plans.move': OWN,
  'plans.make': [(x) => step({ do: 'create', item: task({ space: x('space') }) }), (x) => step({ do: 'change', target: x('event'), patch: { version: 1, title: 'No' } }), (x) => step({ do: 'remove', target: x('task') }), (x) => step({ do: 'move-session', target: x('ride'), args: { starts: later } }), (x) => step({ do: 'rsvp', target: x('event'), args: { option: 'a' } }), OWN_ID, (x, s) => step({ do: 'change', target: s.id.mine, patch: { version: s.v, space: x('space') } })],
  'fitness.add': [(x) => ({ query: { name: 'a.gpx', session: x('ses') }, raw: gpx })], 'fitness.change': [id('done', { body: { version: 1, title: 'No' } }), (x, s) => ({ params: { id: s.id.own }, body: { version: s.v, session: x('ses') } })],
  'session.change': [id('ses', { body: { version: 1, day: ahead(3) } })], 'session.went': [id('ses', { body: went })],
  'astra.event.make': [(x) => ({ body: { title: 'Loop', kind: 'group', course: 'lake', starts: soon, space: x('space') } }), (x) => ({ body: { title: 'Loop', kind: 'group', course: 'lake', starts: soon, people: [x('tom')] } })],
  'astra.event.enter': [id('cup', { body: { team: 2 } })], 'astra.event.leave': [id('cup')], 'astra.event.cancel': [id('cup')], 'astra.event.rule': [(x) => ({ params: { id: x('cup'), account: 'acc_tom' }, body: { reason: null } })], 'astra.event.captain': [(x) => ({ params: { id: x('cup'), team: 1 }, body: { account: null } })], 'astra.event.plan': [id('cup', { body: { plan: null } })],
  'astra.base': [(x) => ({ params: { space: x('space') }, body: { cafe: 3 } })], 'money.past.keep': [(x, s) => ({ params: { id: x('bill') }, body: { payments: [{ id: s.id.paid, on: ago(28) }] } }), (x, s) => ({ params: { id: s.id.mybill }, body: { payments: [{ id: x('paid'), on: ago(28) }] } })],
};
/** What says the same to one that was given everything, too: it always works, or leaves out what isn't there. */
const SAME = new Set(['items.pin', 'fitness.add', 'astra.event.leave']);
/** And those that name a file or a folder, which only a key of hers hears any different of: for an app there are none anywhere. */
const FILED = new Set(['items.change', 'file.start', 'file.back', 'file.copy']);
const writes: string[] = Object.entries(routes).filter(([, r]) => 'scope' in r && r.scope && r.service === 'core' && r.method !== 'GET').map(([n]) => n);
/** Everything that's the household's, and how it is. */
const house = async (s: S) => JSON.stringify(await Promise.all(['SELECT id, version, title, space, deleted, data FROM items WHERE space = ?1', "SELECT * FROM astra_entries WHERE event = 'ast_ZEBRA' AND ?1 <> ''", 'SELECT * FROM astra_events WHERE space = ?1', 'SELECT * FROM astra_bases WHERE space = ?1', "SELECT * FROM fit_sessions WHERE why LIKE '%ZEBRA%' AND by = 'you' AND ?1 <> ''", 'SELECT * FROM fit_shares WHERE space = ?1', 'SELECT * FROM uploads WHERE space = ?1', 'SELECT * FROM pins WHERE item LIKE ?1 OR 1'].map(async (q) => (await s.db.prepare(q).bind(HOUSE).all()).results)));
describe('nor written to, nor does what it’s told say whether there’s such a thing', () => {
  test('every route an assistant can write by is in the table', () => assert.deepEqual([writes.filter((n) => !WRITES[n]), Object.keys(WRITES).filter((n) => !writes.includes(n))], [[], []]));
  for (const [name, all] of Object.entries(WRITES)) if (typeof all !== 'string') test(name, async () => {
    const s = await scene(); await s.run("INSERT INTO uploads (id, account, space, folder, name, mime, size, key, upload, parts, at, replaces) VALUES ('upl_ZEBRA', 'acc_maya', ?1, NULL, 'ZEBRA.txt', 'text/plain', 8, 'files/up', 'u:up', 1, ?2, NULL)", HOUSE, T); await s.run('INSERT INTO pins (account, item, at) VALUES (?1, ?2, 1)', maya.account, s.id.trip);
    const real: Record<string, string> = { ...s.id, space: HOUSE, tom: 'acc_tom', cup: 'ast_ZEBRA', upload: 'upl_ZEBRA', entry: (await s.db.prepare("SELECT id FROM journal WHERE item = ?1").bind(s.id.event).first<string>('id'))! }, there = (k: string) => { assert.ok(real[k], k); return real[k]!; }, own = async (ask: Ask, x: (k: string) => string) => { const one = ask(x, s).params?.id; s.v = (one && await s.db.prepare('SELECT version FROM items WHERE id = ?1').bind(one).first<number>('version')) || 1; return ask(x, s); }, nowhere = (k: string) => MADE[k] ?? `${real[k]!.split('_')[0]}_nowhere${'0'.repeat(20)}`, was = await house(s), bare = (r: { ok: boolean; text: string }) => r.ok ? 'done' : r.text.replace(/,"request":"\w+"/, '');
    for (const ask of all) for (const [n, who] of Object.entries(narrowed)) { if (who.via === 'session' && name === 'journal.undo') continue; const args = await own(ask, there), a = await say(s, who, name, args), b = await say(s, who, name, await own(ask, nowhere)); assert.equal(bare(a), bare(b), `${n}: ${JSON.stringify(args)}`);
      // (what it was asked with may be said back to it, and nothing else)
      const given = [...JSON.stringify(args).matchAll(/"([^"]*)"/g)].map((m) => m[1]!).filter((x) => HIDDEN.test(x)), rest = given.reduce((t, x) => t.replaceAll(`"${x}"`, '""'), a.text); assert.ok(!HIDDEN.test(rest), where(rest)); }
    assert.equal(await house(s), was, 'nothing of the household’s is any different');
    if (!SAME.has(name)) for (const ask of all) if (ask !== OWN_ID) { const other: Actor = { ...whole, access: 'app_2', via: FILED.has(name) ? 'token' : 'app' }, args = await own(ask, there), a = await say(s, other, name, args), b = await say(s, other, name, await own(ask, nowhere)); // (another connection, as the same plan again from the first would be the first’s)
      assert.notEqual(bare(a), bare(b), `one given everything hears the same of either: ${bare(a)} ${JSON.stringify(args)}`); }
  });
});

/* ---- what InFlite says for itself ---- */
/** Maya's own ride, under something of the household's, and InFlite run over it: it moves the ride, or offers to. */
async function moved(mode: 'do' | 'suggest'): Promise<S & { ride: string }> {
  const s = await scene(), day = ahead(1); s.id.clash = (await add(s.env, maya, { type: 'event', title: 'ZEBRA viewing', space: HOUSE, starts: at(day, '12:30'), ends: at(day, '13:30'), data: {} } as NewItem)).id; s.id.moved = (await add(s.env, maya, { type: 'activity', title: 'Evening spin', starts: at(day, '12:00'), ends: at(day, '13:00'), data: { sport: 'ride', planned: true, minutes: 60 } } as NewItem)).id;
  const out = await online(sky, async () => { await s.core.ok(maya, 'rules.set', { params: { id: 'ride-weather' }, body: { mode } }); return s.core.ok(background(maya, 'rule'), 'rules.run'); }); assert.ok(mode === 'do' ? out.did > 0 : out.suggested > 0, JSON.stringify(out)); return { ...s, ride: s.id.moved! };
}
/** Another ride of hers that's only hers, which only Strava knows of. */
async function own1(s: S, k: string, h: number, power: number): Promise<void> {
  s.id[k] = (await add(s.env, maya, { type: 'activity', title: 'Another ride', starts: new Date(T - h * H).toISOString(), ends: new Date(T - (h - 1) * H).toISOString(), data: { sport: 'ride', planned: false, done: true, minutes: 60, distance: 25000 } } as NewItem, {}, T - H)).id;
  await s.run("INSERT OR REPLACE INTO fit_activities (item, account, start, day, sport, seconds, metres, climb, load, how, sums, worked, updated) VALUES (?1, ?2, ?3, ?4, 'ride', 3600, 25000, 300, 60, 'power', '{\"secs\":3600,\"moving\":3600}', 99, 1)", s.id[k], maya.account, T - h * H, dayOf(T - h * H)); await s.run("INSERT INTO fit_bests (item, kind, at, value, account, sport, day) VALUES (?1, 'power', 300, ?2, ?3, 'ride', ?4)", s.id[k], power, maya.account, dayOf(T - h * H)); await s.run("INSERT INTO fit_sources (account, source, ref, item, said, at) VALUES (?1, 'strava', 's1', ?2, '{}', 1)", maya.account, s.id[k]);
}
describe('nor through InFlite’s own notes', () => {
  for (const mode of ['do', 'suggest'] as const) test(mode, async () => {
    const s = await moved(mode), mine = async (who: Actor) => JSON.parse((await say(s, who, 'items.get', { params: { id: s.ride } })).text) as { item: { starts: string; because?: { title: string; text?: string } }; history: { say: string; why?: string; by: string }[] }, days = { query: { from: today, to: ahead(4) } };
    for (const name of reads) assert.equal((await told(s, name, narrowed, name === 'items.get' ? [...asked(s, name), { params: { id: s.ride } }] : undefined)).wrong.join('\n'), '', name);
    const hers = await mine(maya), its = await mine(limited), all = await mine(whole);
    if (mode === 'suggest') { assert.match((await say(s, maya, 'day.get', days)).text, /Evening spin.*ZEBRA viewing/); const offers = (await say(s, limited, 'day.get', days)).text; assert.ok(offers.includes('Evening spin')); assert.ok(!/plans\.approve/.test(offers), 'nothing’s offered'); return; }
    for (const x of [hers, all]) { assert.match(x.item.because!.text!, /ZEBRA viewing/); assert.match(x.history[0]!.say, /ZEBRA viewing/); }
    // (that it was moved is still there to be seen, and from when)
    assert.equal(its.item.starts, hers.item.starts); assert.equal(its.item.because!.title, 'Moved from 12:00'); assert.equal(its.item.because!.text, undefined); assert.deepEqual(its.history.map((h) => [h.by, h.say, h.why]), [['rule', 'Changed by InFlite', undefined], ['you', 'Added “Evening spin”', undefined]]);
  });
  test('what was kept before this is held back as well, and she still has all of it', async () => {
    const s = await stage(), get = async (who: Actor, k: string) => JSON.parse((await say(s, who, 'items.get', { params: { id: s.id[k] } })).text) as { item: any; history: { say: string }[] };
    assert.match((await get(maya, 'plans')).item.because.text, /ZEBRA/); assert.match((await get(maya, 'plans')).item.data.notes, /ZEBRA/); const ride = await get(limited, 'plans'); assert.equal(ride.item.because.title, 'Added by your plan'); assert.equal(ride.item.because.text, undefined); assert.equal(ride.item.data.notes, undefined); assert.deepEqual(ride.history.map((h) => h.say), ['Changed by InFlite']);
    assert.match((await get(maya, 'asked')).item.because.title, /ZEBRA/); assert.equal((await get(limited, 'asked')).item.because.title, 'One of your apps changed this');
    assert.deepEqual([(await get(maya, 'tomcard')).item.data.account, (await get(limited, 'tomcard')).item.data.account, (await get(limited, 'tomcard')).item.data.same], ['acc_tom', undefined, undefined]);
    const session = async (who: Actor) => (JSON.parse((await say(s, who, 'session.get', { params: { id: s.id.plans } })).text) as { session: { why: string; eased: unknown } }).session; assert.match((await session(maya)).why, /ZEBRA/); assert.deepEqual([(await session(limited)).why, (await session(limited)).eased], ['', null]);
  });
});
test('something she took out of the household says nothing of having been there, and something put there since is gone from its history', async () => {
  const s = await scene(), change = async (k: string, body: object) => (JSON.parse((await say(s, maya, 'items.change', { params: { id: s.id[k] }, body })).text) as { journal: string }).journal, past = async (who: Actor, k: string) => (JSON.parse((await say(s, who, 'items.get', { params: { id: s.id[k] } })).text) as { history: { id: string; say: string; undo: string; reason?: string }[] }).history;
  const out = await change('note', { version: 1, space: 'me', data: { folder: null } }), named = await change('note', { version: 2, title: 'Paint' }), undo = (who: Actor, id: string) => say(s, who, 'journal.undo', { params: { id } }), text = (h: { say: string }[]) => h.map((x) => x.say).join('\n');
  assert.match(text(await past(maya, 'note')), /from ZEBRA house to your own/); assert.doesNotMatch(text(await past(limited, 'note')), /ZEBRA house/); assert.deepEqual(await undo(limited, out), { ...await undo(limited, 'jrn_nowhere') }); assert.equal((await undo(limited, named)).ok, true, 'what it can see, it can undo');
  // (put there, and taken out again: it was in her own space as it went)
  const there = await change('asked', { version: 1, space: HOUSE }); await change('asked', { version: 2, space: 'me' }); assert.match(text(await past(maya, 'asked')), /ZEBRA house/); const h = await past(limited, 'asked'); assert.doesNotMatch(text(h), /ZEBRA/); assert.ok(h.length > 0); assert.ok(!(await undo(limited, there)).ok);
  // (what was done to several at once, and lines that are only words)
  const paid = await add(s.env, maya, { type: 'money', title: 'My phone', allDay: ago(28), data: { kind: 'payment', amount: -900, currency: 'GBP' } } as NewItem), kept = JSON.parse((await say(s, maya, 'money.past.keep', { params: { id: s.id.mybill }, body: { payments: [{ id: paid.id, on: ago(28) }] } })).text) as { journal: string }; assert.ok((await past(maya, 'mybill')).some((x) => x.id === kept.journal)); assert.ok(!(await past(limited, 'mybill')).some((x) => x.id === kept.journal)); assert.equal((await undo(limited, kept.journal)).code, 'not_allowed'); assert.equal((await undo(whole, kept.journal)).ok, true);
  const into = await change('mine', { version: 1, title: 'Our list' }); await change('mine', { version: 2, space: HOUSE }); assert.deepEqual([await undo(limited, into), await undo(whole, into)].map((r) => r.code), ['not_found', 'cannot']); const list = async (who: Actor) => (await say(s, who, 'journal.list', { query: { limit: 100 } })).text; assert.ok((await list(maya)).includes('Our list')); assert.ok(!(await list(narrowed['the same, by hand'])).includes('Our list'));
});
test('a recording of a ride that’s kept in the household by now is a ride by itself, and that one stays as it was', async () => {
  const s = await scene(), send = async (who: Actor) => { const r = await say(s, who, 'fitness.add', { query: { name: 'a.gpx' }, raw: gpx }), { added, already } = JSON.parse(r.text.slice(r.text.indexOf('{'))) as { added: string[]; already: string[] }; return { added, already }; };
  const { added } = await send(limited); assert.equal(added.length, 1); assert.deepEqual(await send(limited), { added: [], already: added }); await s.run('UPDATE items SET space = ?1 WHERE id = ?2', HOUSE, added[0]); const was = await house(s), again = await send(limited); assert.equal(again.added.length, 1); assert.notEqual(again.added[0], added[0]); assert.deepEqual(await send(limited), { added: [], already: again.added }); assert.equal(await house(s), was); assert.deepEqual(await send(whole), { added: [], already: added });
  // (kept there too in its turn, it's the same again)
  await s.run('UPDATE items SET space = ?1 WHERE id = ?2', HOUSE, again.added[0]); const third = await send(limited); assert.equal(third.added.length, 1); assert.deepEqual(await send(limited), { added: [], already: third.added });
});
test('a birthday she said yes to being told of doesn’t say whose it is, if they’re only in the household', async () => {
  const s = await scene(); await s.core.ok(maya, 'rules.set', { params: { id: 'birthdays' }, body: { mode: 'suggest' } }); await online(sky, () => s.core.ok(background(maya, 'rule'), 'rules.run')); const plan = (await s.db.prepare("SELECT id, title FROM plans WHERE title LIKE '%birthday%'").first<{ id: string; title: string }>())!; assert.match(plan.title, /ZEBRA plumber’s birthday is on /);
  await s.core.ok(maya, 'plans.approve', { params: { id: plan.id }, body: {} }); const made = (await s.db.prepare("SELECT id FROM items WHERE title = 'Wish ZEBRA plumber a happy birthday'").first<string>('id'))!, because = async (who: Actor) => (JSON.parse((await say(s, who, 'items.get', { params: { id: made } })).text) as { item: { because: { title: string; text?: string } } }).item.because;
  for (const who of [maya, whole]) assert.equal((await because(who)).title, plan.title); for (const [n, who] of Object.entries(narrowed)) { const b = await because(who); assert.deepEqual([b.title, b.text], ['InFlite changed this', undefined], n); }
  // (what the task's called is hers: she said yes to it, in her own space. With that put another way, and less its link, which is only an id, there's nothing left of them)
  await s.run("UPDATE items SET title = 'Ring them', links = '[]' WHERE id = ?1", made); for (const name of ['items.list', 'day.get']) assert.equal((await told(s, name, narrowed)).wrong.join('\n'), '', name);
});
test('only what’s known to name nobody is said of what a rule did', async () => {
  const s = await scene(), title = async (t: string, by = 'rule') => { await s.run("UPDATE items SET because = json_object('title', ?2, 'by', ?3, 'at', ?4, 'journal', 'jrn_x', 'undo', json('false'), 'v', 1) WHERE id = ?1", s.id.asked, t, by, new Date(T).toISOString()); const of = async (who: Actor) => (JSON.parse((await say(s, who, 'items.get', { params: { id: s.id.asked } })).text) as { item: { because: { title: string } } }).item.because.title; assert.equal(await of(maya), t); return of(limited); };
  for (const t of ['Moved from 12:00', 'Set off at 09:05', 'From your mail', 'A ride you usually do', 'Added by your plan']) assert.equal(await title(t), t);
  for (const t of ['Was Hills with Tom', 'Set off at 09:05 for “Lunch with Tom”', 'Moved from 12:00 for Tom', 'Tom: From your mail', 'Moved from 12:00\nTom', 'Tom’s birthday is today', '']) assert.equal(await title(t), 'InFlite changed this', t); assert.equal(await title('From your mail', 'connector'), 'InFlite changed this');
});
test('a ride’s best, its rank and the records are of the same rides', async () => {
  const s = await scene(), of = async (who: Actor) => { const records = JSON.parse((await say(s, who, 'fitness.records', { query: {} })).text) as { bests: { at: number; id: string }[] }, best = records.bests.find((b) => b.at === 300)!.id, ride = (JSON.parse((await say(s, who, 'fitness.activity', { params: { id: best } })).text)) as { records: string[]; places: { at: number; rank: number }[] }; return [best, ride.records.includes('Best 5 min'), ride.places.find((p) => p.at === 300)!.rank]; };
  await s.run("UPDATE fit_bests SET value = 310 WHERE item = ?1", s.id.own); assert.deepEqual(await of(maya), [s.id.done, true, 1]); for (const who of [limited, alone]) assert.deepEqual(await of(who), [s.id.own, true, 1]);
  // (one that only Strava knows of is kept from an app too, and so isn't counted)
  await own1(s, 'strava', 70, 330); assert.deepEqual(await of(limited), [s.id.own, true, 1]); await s.run("UPDATE fit_sources SET source = 'wahoo' WHERE source = 'strava'"); assert.deepEqual(await of(limited), [s.id.strava, true, 1]);
});
test('a plan InFlite makes for her is made of all she has, whoever’s change it was that asked for it', async () => {
  const s = await scene(); await s.run("DELETE FROM fit_races WHERE id = 'rac_myrace'"); await s.run('UPDATE items SET deleted = 1, gone = 1 WHERE id = ?1', s.id.myrace); await online(sky, async () => { const { version } = await s.core.ok(maya, 'fitness.get'); await s.core.ok(maya, 'fitness.set', { body: { version, settings: { days: [60, 60, 60, 60, 60, 120, 90], plan: { is: 'rhythm', since: today } } } }); });
  const made = async () => JSON.stringify([(await s.db.prepare("SELECT f.id, f.day, f.workout, f.why FROM fit_sessions f JOIN items i ON i.id = f.id WHERE f.by = 'plan' AND i.deleted IS NULL ORDER BY f.day, f.id").all()).results, await s.db.prepare("SELECT json_extract(data, '$.plan') AS p FROM fit_people WHERE account = 'acc_maya'").first()]), was = await made(); assert.match(was, /ZEBRA race/, 'it’s for the race');
  assert.equal((await say(s, limited, 'fitness.night', { params: { day: today }, body: { minutes: 470 } })).ok, true); const r = await say(s, limited, 'fitness.check', { params: { day: today }, body: { sleep: 1, legs: 1, mood: 1 } }); assert.equal(r.ok, true, r.text); assert.ok(!HIDDEN.test(r.text)); assert.equal(await made(), was); assert.equal(await s.db.prepare("SELECT plan_due FROM fit_people WHERE account = 'acc_maya'").first('plan_due'), null, 'and it was made again');
  for (const name of ['plan.get', 'fitness.week', 'fitness.get', 'day.get', 'items.list']) assert.equal((await told(s, name, narrowed)).wrong.join('\n'), '', name);
  // (what it did about it is told to one that was given everything, and not to one that wasn't. The race goes, so there's something to do)
  const did = async (who: Actor, legs: number) => { const r = await say(s, who, 'fitness.check', { params: { day: today }, body: { sleep: 1, legs, mood: 1 } }); assert.ok(r.ok, r.text); return (JSON.parse(r.text) as { changed: string | null }).changed; }, away = (n: number | null) => s.run("UPDATE fit_races SET day = ?1 WHERE id = 'rac_race'", ahead(n ?? 20)), its = (n: number) => s.run('UPDATE items SET all_day = ?1 WHERE id = ?2', ahead(n), s.id.race);
  await away(9); await its(9); assert.equal(await did(limited, 2), null); await away(300); await its(300); assert.equal(typeof await did(whole, 1), 'string');
  const preview = { body: { settings: { plan: { is: 'rhythm', since: today }, days: [60, 60, 60, 60, 60, 120, 90] } } }; assert.match((await say(s, maya, 'plan.preview', preview)).text, /ZEBRA/); assert.doesNotMatch((await say(s, narrowed['the same, by hand'], 'plan.preview', preview)).text, HIDDEN);
});

/* ---- the one place ---- */
test('what it was given goes into a query as it is only when it’s ids, and otherwise it was given nothing', async () => {
  const s = await stage(), of = (spaces?: unknown) => ({ ...whole, spaces }) as Actor; assert.equal(within(whole, 'm.space'), ''); assert.equal(within(limited, 'm.space'), " AND m.space IN ('spc_club')"); assert.equal(within(of([CLUB, HOUSE]), 'space'), ` AND space IN ('spc_club', '${HOUSE}')`);
  for (const bad of [[], ["spc_x') OR 1=1 --"], [CLUB, "spc_'"], ['spc_'], ['acc_tom'], ['me'], [`${CLUB}\n`], [null], [[CLUB]], CLUB, null, {}, 0]) { const a = of(bad); assert.equal(within(a, 'space'), " AND space IN ('')", JSON.stringify(bad)); assert.deepEqual(await visible(s.db, a), ['acc_maya'], JSON.stringify(bad)); assert.equal(await roleIn(s.db, a, CLUB), null); }
  assert.deepEqual([await visible(s.db, limited), await visible(s.db, limited, CLUB), await visible(s.db, whole)].map((x) => x.length), [2, 1, 3]); assert.deepEqual([await roleIn(s.db, limited, CLUB), await roleIn(s.db, limited, HOUSE), await roleIn(s.db, whole, HOUSE), await roleIn(s.db, limited, 'me')], ['owner', null, 'owner', 'owner']);
  // (being given a space is no way into one she isn't in)
  await shared(s.env, 'spc_theirs', 'Theirs', [[ada, 'owner']]); assert.equal(await roleIn(s.db, of(['spc_theirs']), 'spc_theirs'), null); assert.deepEqual(await visible(s.db, of(['spc_theirs'])), ['acc_maya']);
});
/** Where who's in a space is read without `within`, how many lines of it, and why nothing gets out that way. */
const READS: Record<string, [number, string]> = {
  'asks.ts': [1, 'who else was asked in a vote it wrote and she put there, of which it’s told only how many'],
  'spaces.ts': [1, 'roleIn itself, which has turned away what wasn’t given by then'], 'views/people.ts': [1, 'of spaces from `visible`'], 'views/library.ts': [1, 'of spaces from `visible`'], 'views/versions.ts': [2, 'of spaces from `visible`, and whose file one was in a space that’s closing'],
  'bin.ts': [1, 'who removed something that’s in a space from `visible`'], 'items.ts': [1, 'who to tell, once it’s been found and may be changed'], 'own-alerts.ts': [1, 'whose alerts go on with a row that’s being written'], 'store.ts': [3, 'a guard on what’s being written, and whose something is as it’s moved'], 'astra/events.ts': [1, 'a guard on an event for a space `roleIn` has said yes to'],
  'plans.ts': [1, 'what the things an app has opened are called, and people beside whom she’s in a space, for its person looking back: only the front door asks, and never for an app'],
  'pays.ts': [1, 'whether a payment’s owner may change its bill, which says nothing of whoever’s asking'], 'fitness/shares.ts': [11, 'of spaces from `visible`, or of her own as she shows something there on her own screens'],
  'stored.ts': [1, 'which kept answers to forget when something’s gone for good'], 'drive.ts': [1, 'her leaving: which of what’s in her Google Drive others can see, to bring here first'], 'leave.ts': [3, 'her own copy of everything, and her leaving: neither is a route an app can call'], 'households.ts': [10, 'the spaces themselves, which no app can call'],
};
/** And where her rides, their bests and her sessions are read without asking what an app was let have: nearly all by whose they are, which isn't the same thing. (Carrying them over from before isn't here: no app can ask for that.) */
const RIDES: Record<string, [number, string]> = {
  'fitness/activities.ts': [1, 'of rides that were found by then: what beat them is asked for with `uncounted`'], 'fitness/bests.ts': [1, 'which lengths there are at all: what’s best at each is asked for with `unsaid`'], 'fitness/sessions.ts': [1, 'one by its id, which is then only answered with if it’s in reach'],
  'fitness/arrive.ts': [6, 'what’s being written, by ids that were found by then, and how many rides there’s room for'], 'fitness/kept.ts': [3, 'guards on what’s being written, by id'], 'fitness/races.ts': [1, 'whether what a race is said to have been is a ride: no app can say so'],
  'fitness/plan.ts': [5, 'the plan, which is made of all she has, whoever asks'], 'fitness/work.ts': [5, 'her numbers worked out again, of all she has, and guards on that'], 'fitness/season.ts': [2, 'her year, which no app can call'], 'fitness/after.ts': [1, 'what one did for her, which no app can call'], 'fitness/week.ts': [1, 'how hard what was done was, of rides that were found by then, and never for an app'], 'fitness/numbers.ts': [1, 'the rides to work out again when a number’s changed, which no app can do'],
  'fitness/sources.ts': [1, 'her connections’ own page, which no app can call'], 'fitness/shares.ts': [7, 'what’s shown in a space, which no app can call'], 'fitness/leave.ts': [5, 'her own copy of everything, and her leaving'], 'fitness/bytes.ts': [1, 'which files are still wanted'],
  'fitness/same.ts': [1, 'a connection that’s ended'], 'fitness/sends.ts': [2, 'what’s to be sent on to her other services, on the clock'], 'fitness/tell.ts': [3, 'what she’s told herself of a ride that’s just come'], 'fitness/tick.ts': [1, 'on the clock'], 'fitness/usual.ts': [1, 'a rule of hers, on the clock'], 'stored.ts': [1, 'when a ride began, as it’s put back'],
  'journal.ts': [1, 'which sessions her plan changed, each then told of only if it may be had'],
};
/** How many lines of each file have this in them, and not that. */
const lines = (has: RegExp, less: RegExp): Record<string, number> => { const src = new URL('../src/', import.meta.url).pathname, found: Record<string, number> = {}; for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.ts')) for (const line of readFileSync(join(src, f), 'utf8').split('\n')) if (has.test(line) && !less.test(line)) found[f] = (found[f] ?? 0) + 1; return found; };
const counts = (of: Record<string, [number, string]>) => Object.fromEntries(Object.entries(of).map(([f, [n]]) => [f, n]));
test('so are her rides and sessions', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(lines(/\b(FROM|JOIN) fit_(bests|activities|sessions)\b/, /\b(reached|unsaid|uncounted|reaches)\(/)).filter(([f]) => !f.startsWith('carry/'))), counts(RIDES));
  for (const n of ['fitness.sources', 'fitness.sources.again', 'fitness.number.set', 'races.set', 'share.board', 'share.set', 'fitness.send', 'season.get', 'season.try', 'breaks.set', 'breaks.remove', 'fitness.after'] as const) assert.ok(n in routes && !('scope' in (routes as any)[n] && (routes as any)[n].scope), n);
});
test('an app that makes a thing can’t put words in its id', async () => {
  const s = await scene(), app = { ...whole, scopes: [...whole.scopes ?? [], 'items:write'] } as Actor, make = (who: Actor, id?: string) => s.core.call(who, 'items.make', { body: task(id ? { id } : {}) as never }); for (const id of ['itm_Tom-has-lost-his-job_ZEBRA', 'itm_note-abcdefghijabcdefghijabcdefghij12', 'per_00000000000000000000']) { const r = await make(app, id); assert.ok(!r.ok && r.error.code === 'bad_request', id); }
  for (const r of [await make(app), await make(app, `itm_${'0123456789'.repeat(2)}`), await make(maya, 'itm_mine')]) assert.ok(r.ok);
});
test('members is read in one place, or for a reason', () => {
  assert.deepEqual(lines(/\b(FROM|JOIN) members\b/, /\$\{(within|given)\(\w*(\.\w+)*, '(\w+\.)?space'\)\}/), counts(READS));
  // (and no route that's said here to be out of an app's reach has been put in it)
  for (const n of ['spaces.list', 'spaces.make', 'share.kudos', 'share.say', 'share.board', 'account.export', 'plans.list', 'journal.list', 'rules.list', 'fitness.set', 'plan.preview'] as const) if (n in routes) assert.ok(!('scope' in (routes as any)[n] && (routes as any)[n].scope), n);
});
