// Every route of core's in the contract, against everyone who might ask. One household, “Home”, holds one of each thing, all made by
// the person who runs it; their private space holds more. For each route and each role the table says what must happen:
//   yes    answered, with what's in Home in it (or, for a change, done)
//   none   answered, with nothing of Home or of anyone's private space in it
//   <code> refused with that code, and nothing in the database is different
// A new route with no row here fails the last test.
import test from 'node:test'; import assert from 'node:assert/strict';
import { routes } from '@inflite/contract';
import { notYet } from '@inflite/server'; import { tester, testActor } from '@inflite/server/testing.ts';
import type { NewItem } from '@inflite/contract';
import { handlers } from '../src/handlers.ts';
import { add, envWith, meteo, online, shared } from './scene.ts';
import { market } from '../../../tools/older/prices.mjs';
(globalThis as any).FixedLengthStream ??= class extends TransformStream { constructor(_n: number) { super(); } };

const T = Date.now(), H = 3600e3, soon = new Date(Math.ceil(T / H) * H + 48 * H).toISOString(), later = new Date(Date.parse(soon) + H).toISOString(), day = soon.slice(0, 10), next = new Date(Date.parse(day) + 24 * H).toISOString().slice(0, 10);
const who = {
  owner: testActor({ account: 'acc_olive', name: 'Olive' }), edit: testActor({ account: 'acc_eddie', name: 'Eddie' }), view: testActor({ account: 'acc_vera', name: 'Vera' }), guest: testActor({ account: 'acc_guy', name: 'Guy', role: 'guest' }),
  gone: testActor({ account: 'acc_rhona', name: 'Rhona' }), out: testActor({ account: 'acc_zed', name: 'Zed' }), /** the owner's own key, for the weather only */ key: testActor({ account: 'acc_olive', name: 'Olive', via: 'token', access: 'tok_1', scopes: ['weather:read'], fresh: false }),
};
type Role = keyof typeof who; const roles = Object.keys(who) as Role[];
const MARK = 'HOMEMARK', PRIV = 'PRIVMARK';
class Files { all = new Map<string, string>([['files/home', 'HOMEMARK'], ['files/priv', 'PRIVMARK'], ['files/homewas', 'HOMEMARK'], ['files/privwas', 'PRIVMARK'], ['photos/olive', 'HOMEMARK']]); up: string[] = [];
  async head(k: string) { const b = this.all.get(k); return b === undefined ? null : { size: b.length, etag: 'e', httpEtag: '"e"' }; }
  async get(k: string) { const b = this.all.get(k); return b === undefined ? null : { size: b.length, body: new Blob([b]).stream() }; }
  async createMultipartUpload(k: string) { return { uploadId: `u:${k}` }; }
  resumeMultipartUpload(k: string) { const me = this; return { async uploadPart(n: number, s: ReadableStream) { me.up.push(await new Response(s).text()); return { etag: `p${n}` }; }, async complete() { me.all.set(k, 'x'.repeat(8)); }, async abort() {} }; }
  async put(k: string, v: unknown) { this.all.set(k, String(v)); } async delete() {} }

async function scene() {
  const env = envWith({ FILES: new Files() as never }), core = tester('core', handlers, env) as any, db = env.DB as D1Database, a = who.owner;
  await shared(env, 'spc_home', `${MARK} house`, [[a, 'owner'], [who.edit, 'edit'], [who.view, 'view'], [who.guest, 'view'], [who.gone, 'edit']]);
  const make = async (type: string, title: string, o: object = {}, x: object = {}) => (await add(env, a, { type, title: `${MARK} ${title}`, space: 'spc_home', data: {}, ...o } as NewItem, x)).id as string;
  const priv = async (type: string, title: string, o: object = {}, x: object = {}) => (await add(env, a, { type, title: `${PRIV} ${title}`, data: {}, ...o } as NewItem, x)).id as string;
  const when = { starts: soon, ends: later }, id: Record<string, string> = {};
  id.secret = await priv('document', 'diary', { data: { kind: 'note', body: `<p>${PRIV}</p>` } }); id.pfile = await priv('document', 'scan', { data: { kind: 'file', file: 'files/priv', mime: 'text/plain', size: 8 } }, { file: true }); id.pfolder = await priv('document', 'folder', { data: { kind: 'folder' } }); await priv('document', 'in the private folder', { data: { kind: 'note', body: '', folder: id.pfolder } }); id.pplace = await priv('place', 'spot', { data: { lat: 51, lon: 0, saved: true } }); id.pperson = await priv('person', 'doctor', { data: { emails: ['doc@x.example'], phones: [] } }); id.pevent = await priv('event', 'clinic', when);
  id.event = await make('event', 'dinner', { ...when, links: [id.secret, id.pplace, id.pperson, id.pevent] }); id.task = await make('task', 'bins', { data: { due: day } }); id.note = await make('document', 'note', { data: { kind: 'note', body: '<p>HOMEMARK</p>' }, links: [id.secret] }); id.folder = await make('document', 'folder', { data: { kind: 'folder' } }); id.infolder = await make('document', 'in it', { data: { kind: 'note', body: '', folder: id.folder } });
  id.file = await make('document', 'file.txt', { data: { kind: 'file', file: 'files/home', mime: 'text/plain', size: 8 } }, { file: true }); id.place = await make('place', 'hall', { data: { lat: 50.9, lon: 0, saved: true } }); id.person = await make('person', 'plumber', { data: { emails: ['plumb@x.example'], phones: ['01632 960001'] } }); id.person2 = await make('person', 'electrician', { data: { emails: ['spark@x.example'], phones: [] } });
  id.money = await make('money', 'gas bill', { data: { kind: 'bill', amount: 4200, currency: 'GBP', due: day } }); id.share = await make('money', 'share', { data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'HVL.L', units: 10, since: '2020-01-01' } }); await make('money', 'fund', { data: { kind: 'holding', amount: 5000, currency: 'GBP', units: 3 } }); id.trip = await make('trip', 'Whitby', { starts: soon, ends: later, data: { parts: [] }, links: [id.pevent] }); id.ride = await make('activity', 'club ride', { ...when, data: { sport: 'ride', planned: true } }); id.pride = await priv('activity', 'my ride', { ...when, data: { sport: 'ride', planned: true } });
  // (a bill that comes round, what paid it the last time and the one before, and something else that comes round and isn't written down)
  const ago = (n: number) => new Date(Date.parse(day) - n * 24 * H).toISOString().slice(0, 10), pay = (title: string, on: string, amount: number, data: object = {}) => make('money', title, { allDay: on, data: { kind: 'payment', amount, currency: 'GBP', ...data } }); id.rent = await make('money', 'rent', { data: { kind: 'bill', amount: -90000, currency: 'GBP', due: day, repeat: { every: 'week', interval: 4 } } }); id.lastRent = await pay('rent', ago(28), -90000); await pay('rent', ago(56), -90000, { pays: { bill: id.rent, on: ago(56) } }); for (const n of [5, 33, 61]) await pay('choir', ago(n), -1500);
  id.poll = await make('event', 'when?', { ...when, data: { poll: { options: [{ id: 'one', starts: soon, yes: [] }, { id: 'two', starts: later, yes: [] }] } } });
  const ed = (await core.ok(a, 'items.change', { params: { id: id.task }, body: { version: 1, title: `${MARK} bins out` } })); id.jrn = ed.journal;
  const pe = (await core.ok(a, 'items.change', { params: { id: id.secret }, body: { version: 1, title: `${PRIV} diary 2` } })); id.pjrn = pe.journal;
  const plan = (say: string) => core.ok(a, 'plans.make', { body: { title: `${PRIV} plan`, steps: [{ id: 'a', do: 'create', say, item: { type: 'task', title: `${PRIV} buy`, data: {} } }] } }); id.plan = (await plan('one')).plan.id; id.did = (await plan('two')).plan.id; await core.ok(a, 'plans.approve', { params: { id: id.did }, body: {} });
  id.upload = (await core.ok(a, 'file.start', { body: { name: `${PRIV}.txt`, size: 8, mime: 'text/plain', space: 'spc_home' } })).upload;
  // (each file was something else before)
  for (const [f, k] of [['file', 'homewas'], ['pfile', 'privwas']]) await db.batch([db.prepare("INSERT INTO stored (key, account, who, size, mime, made) VALUES (?1, 'acc_olive', 'acc_olive', 8, 'text/plain', 1)").bind(`files/${k}`), db.prepare('INSERT INTO versions (id, item, key, at) VALUES (?1, ?2, ?3, ?4)').bind(`ver_${k}`, id[f!], `files/${k}`, Date.now())]);
  // (the owner has a photo, which is for whoever shares Home with them)
  await db.prepare("INSERT INTO photos (account, key, v, at) VALUES ('acc_olive', 'photos/olive', 'HOMEMARK', 1)").run();
  // (one member goes, the way they'd go)
  id.cursor = (await core.ok(who.gone, 'sync.pull', { query: { since: '' } })).cursor; await core.ok(a, 'spaces.leave', { params: { id: 'spc_home', account: who.gone.account } });
  // (and one thing of each sort is in the Bin)
  for (const [k, space] of [['binned', 'spc_home'], ['pbinned', 'me']] as const) { id[k] = await (space === 'me' ? priv : make)('document', 'in the Bin', { data: { kind: 'note', body: '' } }); await core.ok(a, 'items.remove', { params: { id: id[k] }, query: { version: 1 } }); }
  const v = async (i: string) => (await db.prepare('SELECT version FROM items WHERE id = ?1').bind(id[i]).first<number>('version'))!;
  const TABLES = ['items', 'members', 'spaces', 'plans', 'uploads', 'rules', 'links', 'found', 'weather_choices']; const print = async () => JSON.stringify(await Promise.all(TABLES.map(async (t) => (await db.prepare(`SELECT * FROM ${t}`).all()).results)));
  return { env, core, db, id, v, print };
}
type S = Awaited<ReturnType<typeof scene>>; type Args = Record<string, unknown>; type Want = string;
interface Case { route: string; as?: string; args: (s: S) => Args | Promise<Args>; want: Record<Role, Want>; /** it's a change: being let in is all that's asked */ writes?: true }
const w = (owner: Want, edit: Want, view: Want, guest: Want, gone: Want, out: Want, key: Want = 'not_allowed'): Record<Role, Want> => ({ owner, edit, view, guest, gone, out, key });
const READ = w('yes', 'yes', 'yes', 'yes', 'none', 'none'), ONE = w('yes', 'yes', 'yes', 'yes', 'not_found', 'not_found'), EDIT = w('yes', 'yes', 'not_allowed', 'not_allowed', 'not_found', 'not_found'), MINE = w('yes', 'not_found', 'not_found', 'not_found', 'not_found', 'not_found');
const p = (k: string, more: Args = {}) => (s: S): Args => ({ params: { id: s.id[k] ?? k }, ...more });
const v = (k: string, version: string) => (s: S): Args => ({ params: { id: s.id[k], version } });
const q = (query: Args) => () => ({ query });
const cases: Case[] = [
  /* reading */
  { route: 'day.get', args: q({ from: day, to: next }), want: READ }, { route: 'day.get', as: 'of Home', args: q({ from: day, to: next, space: 'spc_home' }), want: ONE },
  { route: 'items.list', args: q({ limit: 100 }), want: READ }, { route: 'items.list', as: 'of Home', args: q({ space: 'spc_home', limit: 100 }), want: ONE }, { route: 'items.list', as: 'linked to a private note', args: (s) => ({ query: { link: s.id.secret, limit: 100 } }), want: READ },
  ...['event', 'task', 'note', 'folder', 'file', 'place', 'person', 'money', 'trip', 'ride', 'poll'].map((k): Case => ({ route: 'items.get', as: k, args: p(k), want: ONE })), { route: 'items.get', as: 'a private note', args: p('secret'), want: MINE },
  { route: 'sync.pull', as: 'from nothing', args: q({ since: '' }), want: READ }, { route: 'sync.pull', as: 'from a removed member’s cursor', args: (s) => ({ query: { since: s.id.cursor } }), want: w('*', '*', '*', '*', 'none', 'none') },
  { route: 'people.list', args: q({}), want: READ }, { route: 'people.get', args: p('person'), want: ONE }, { route: 'people.get', as: 'someone private', args: p('pperson'), want: MINE },
  { route: 'library.get', args: q({}), want: READ }, { route: 'library.get', as: 'of Home', args: q({ space: 'spc_home' }), want: ONE }, { route: 'library.get', as: 'a folder', args: (s) => ({ query: { folder: s.id.folder } }), want: READ }, { route: 'library.get', as: 'a private folder', args: (s) => ({ query: { folder: s.id.pfolder } }), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'photo.list', args: () => ({}), want: READ }, { route: 'photo.get', args: () => ({ params: { account: 'acc_olive' } }), want: ONE },
  { route: 'search', args: q({ q: 'homemark' }), want: READ }, { route: 'search', as: 'for private words', args: q({ q: 'privmark' }), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'file.get', args: p('file'), want: ONE }, { route: 'file.get', as: 'a private file', args: p('pfile'), want: MINE },
  { route: 'file.versions', args: p('file'), want: ONE }, { route: 'file.versions', as: 'of a private file', args: p('pfile'), want: MINE }, { route: 'file.version', args: v('file', 'ver_homewas'), want: ONE }, { route: 'file.version', as: 'of a private file', args: v('pfile', 'ver_privwas'), want: MINE }, { route: 'file.version', as: 'of a private file, asked for as another’s', args: v('file', 'ver_privwas'), want: w('not_found', 'not_found', 'not_found', 'not_found', 'not_found', 'not_found') },
  { route: 'files.room', args: () => ({}), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'spaces.list', args: q({}), want: w('yes', 'yes', 'yes', 'yes', 'none', 'none') }, { route: 'journal.list', args: q({}), want: w('yes', 'yes', 'yes', 'yes', 'none', 'none') }, { route: 'journal.list', as: 'of an item', args: (s) => ({ query: { item: s.id.event } }), want: w('yes', 'yes', 'yes', 'yes', 'none', 'none') }, { route: 'journal.list', as: 'of a private item', args: (s) => ({ query: { item: s.id.secret } }), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'plans.list', args: q({}), want: w('yes', 'none', 'none', 'none', 'none', 'none') }, { route: 'money.get', args: q({}), want: READ }, { route: 'money.income', args: q({}), want: READ }, { route: 'money.worth', args: q({}), want: READ }, { route: 'money.regular', args: () => ({}), want: READ }, { route: 'money.past', args: p('rent'), want: ONE }, { route: 'money.past.keep', args: (s) => ({ params: { id: s.id.rent }, body: { payments: [{ id: s.id.lastRent, on: new Date(Date.parse(day) - 28 * 24 * H).toISOString().slice(0, 10) }] } }), want: EDIT, writes: true }, { route: 'fitness.week', args: q({ from: day }), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'weather.get', as: 'at a place', args: (s) => ({ query: { place: s.id.place } }), want: w('yes', 'yes', 'yes', 'yes', 'not_found', 'not_found', '*') }, { route: 'weather.get', as: 'at a private place', args: (s) => ({ query: { place: s.id.pplace } }), want: w('yes', 'not_found', 'not_found', 'not_found', 'not_found', 'not_found', '*') }, { route: 'weather.places', args: q({}), want: w('yes', 'yes', 'yes', 'yes', 'none', 'none', '*') },
  { route: 'weather.choices', args: () => ({}), want: READ }, { route: 'weather.choose', as: 'at a place', args: (s) => ({ body: { rain: [s.id.place], warn: [s.id.place] } }), want: ONE, writes: true }, { route: 'weather.choose', as: 'at a private place', args: (s) => ({ body: { warn: [s.id.pplace] } }), want: MINE, writes: true },
  /* changing */
  { route: 'items.make', as: 'in Home', args: () => ({ body: { type: 'task', title: 'x', space: 'spc_home', data: {} } }), want: w('yes', 'yes', 'not_allowed', 'not_allowed', 'not_allowed', 'not_allowed'), writes: true },
  { route: 'items.make', as: 'with an id that’s taken', args: (s) => ({ body: { type: 'event', title: 'x', id: s.id.event, starts: soon, data: {} } }), want: w('yes', 'bad_request', 'bad_request', 'bad_request', 'bad_request', 'bad_request') },
  { route: 'items.change', args: p('event', { body: { version: 1, title: 'x' } }), want: EDIT, writes: true }, { route: 'items.change', as: 'a private note', args: p('secret', { body: { version: 2, title: 'x' } }), want: MINE, writes: true }, { route: 'items.change', as: 'taking it out of Home', args: p('event', { body: { version: 1, space: 'me' } }), want: w('yes', 'cannot', 'not_allowed', 'not_allowed', 'not_found', 'not_found'), writes: true },
  { route: 'items.remove', args: p('event', { query: { version: 1 } }), want: EDIT, writes: true }, { route: 'items.vote', args: p('poll', { body: { option: 'one', yes: true } }), want: { ...ONE, key: 'not_allowed' }, writes: true }, { route: 'items.settle', args: p('poll', { body: { option: 'one', version: 1 } }), want: EDIT, writes: true },
  { route: 'fitness.move', args: p('ride', { body: { starts: later } }), want: EDIT, writes: true }, { route: 'fitness.move', as: 'a private one', args: p('pride', { body: { starts: later } }), want: MINE, writes: true },
  { route: 'people.join', args: (s) => ({ params: { id: s.id.person }, body: { with: s.id.person2 } }), want: EDIT, writes: true },
  { route: 'file.start', as: 'in Home', args: () => ({ body: { name: 'a', size: 8, mime: 'text/plain', space: 'spc_home' } }), want: w('yes', 'yes', 'not_allowed', 'not_allowed', 'not_allowed', 'not_allowed'), writes: true }, { route: 'file.start', as: 'in someone’s private folder', args: (s) => ({ body: { name: 'a', size: 8, mime: 'text/plain', folder: s.id.pfolder } }), want: { ...MINE, guest: 'not_allowed' }, writes: true },
  { route: 'file.start', as: 'in a file’s place', args: (s) => ({ body: { name: 'a', size: 8, mime: 'text/plain', replaces: s.id.file } }), want: EDIT, writes: true }, { route: 'file.start', as: 'in a private file’s place', args: (s) => ({ body: { name: 'a', size: 8, mime: 'text/plain', replaces: s.id.pfile } }), want: { ...MINE, guest: 'not_allowed' }, writes: true },
  { route: 'file.back', args: v('file', 'ver_homewas'), want: EDIT, writes: true }, { route: 'file.back', as: 'a private file', args: v('pfile', 'ver_privwas'), want: MINE, writes: true },
  { route: 'file.copy', args: p('file', { body: {} }), want: w('yes', 'yes', 'yes', 'not_allowed', 'not_found', 'not_found'), writes: true }, { route: 'file.copy', as: 'into Home', args: p('file', { body: { space: 'spc_home' } }), want: { ...EDIT }, writes: true }, { route: 'file.copy', as: 'a folder', args: p('folder', { body: {} }), want: w('yes', 'yes', 'yes', 'not_allowed', 'not_found', 'not_found'), writes: true }, { route: 'file.copy', as: 'a private folder', args: p('pfolder', { body: {} }), want: { ...MINE, guest: 'not_allowed' }, writes: true }, { route: 'file.copy', as: 'into a private folder', args: (s) => ({ params: { id: s.id.file }, body: { folder: s.id.pfolder } }), want: { ...MINE, guest: 'not_allowed' }, writes: true },
  { route: 'versions.empty', args: () => ({ body: { before: later } }), want: w('yes', 'yes', 'yes', 'yes', 'yes', 'yes'), writes: true }, { route: 'versions.empty', as: 'a private file’s', args: (s) => ({ body: { before: later, item: s.id.pfile } }), want: MINE, writes: true },
  { route: 'file.part', args: (s) => ({ params: { id: s.id.upload, n: 1 }, raw: 'xxxxxxxx' }), want: MINE, writes: true }, { route: 'file.finish', args: (s) => ({ params: { id: s.id.upload }, body: { etags: ['p1'] } }), want: MINE, writes: true },
  { route: 'spaces.change', args: p('spc_home', { body: { version: 2, name: 'x' } }), want: { ...EDIT, key: 'not_allowed' }, writes: true }, { route: 'spaces.remove', args: p('spc_home'), want: w('yes', 'not_allowed', 'not_allowed', 'not_allowed', 'not_found', 'not_found', 'confirm'), writes: true },
  { route: 'spaces.member', as: 'making themselves the owner', args: () => ({ params: { id: 'spc_home', account: '@self' }, body: { role: 'edit' } }), want: w('cannot', 'not_allowed', 'not_allowed', 'not_allowed', 'not_found', 'not_found') }, { route: 'spaces.member', as: 'changing another', args: () => ({ params: { id: 'spc_home', account: 'acc_vera' }, body: { role: 'edit' } }), want: w('yes', 'not_allowed', 'not_allowed', 'not_allowed', 'not_found', 'not_found'), writes: true }, { route: 'spaces.member', as: 'adding a stranger', args: () => ({ params: { id: 'spc_home', account: 'acc_nobody' }, body: { role: 'edit' } }), want: w('cannot', 'not_allowed', 'not_allowed', 'not_allowed', 'not_found', 'not_found') },
  { route: 'spaces.leave', as: 'putting another out', args: () => ({ params: { id: 'spc_home', account: 'acc_vera' } }), want: { ...w('yes', 'not_allowed', 'yes', 'not_allowed', 'not_found', 'not_found') }, writes: true },
  { route: 'plans.approve', args: p('plan', { body: {} }), want: MINE, writes: true }, { route: 'plans.dismiss', args: p('plan'), want: MINE, writes: true }, { route: 'plans.undo', args: p('did'), want: MINE, writes: true },
  { route: 'plans.make', as: 'to change a private note', args: (s) => ({ body: { title: 't', steps: [{ id: 'a', do: 'remove', say: 's', target: s.id.secret }] } }), want: MINE, writes: true }, { route: 'plans.make', as: 'to add to Home', args: () => ({ body: { title: 't', steps: [{ id: 'a', do: 'create', say: 's', item: { type: 'task', title: 'x', space: 'spc_home', data: {} } }] } }), want: w('yes', 'yes', 'bad_request', 'bad_request', 'bad_request', 'bad_request'), writes: true },
  { route: 'journal.undo', args: p('jrn'), want: w('yes', 'yes', 'cannot', 'cannot', 'not_found', 'not_found'), writes: true }, { route: 'journal.undo', as: 'of a private change', args: p('pjrn'), want: MINE, writes: true },
  { route: 'bin.list', args: q({}), want: READ }, { route: 'bin.list', as: 'for private words', args: q({ q: 'privmark' }), want: w('yes', 'none', 'none', 'none', 'none', 'none') },
  { route: 'bin.restore', args: p('binned'), want: EDIT, writes: true }, { route: 'bin.restore', as: 'something private', args: p('pbinned'), want: MINE, writes: true },
  { route: 'bin.remove', args: p('binned'), want: w('yes', 'not_allowed', 'not_allowed', 'not_allowed', 'not_found', 'not_found'), writes: true }, { route: 'bin.remove', as: 'something private', args: p('pbinned'), want: MINE, writes: true },
  { route: 'items.pin', args: p('note', { body: { on: true } }), want: ONE, writes: true }, { route: 'items.pin', as: 'something private', args: p('secret', { body: { on: true } }), want: MINE, writes: true },
];
/** Nothing in these names anyone else's thing: they make something of the caller's own, or are about no one. */
const NOBODYS: Record<string, string> = { 'spaces.make': 'makes one of your own', 'rules.list': 'your own rules', 'rules.set': 'your own rules', 'weather.find': 'a search of place names', 'money.import': 'reads text into your own space', 'photo.put': 'your own photo', 'photo.remove': 'your own photo', 'money.plan': 'your own choices', 'moves.aside': 'what you wrote yourself, held in move-money.test.ts', 'money.company': 'a price anyone may ask for, and invest.test.ts says who’s told that it’s held', 'money.chart': 'prices anyone may ask for',
  'money.find': 'a search of names anyone could look up: which are yours is held in find.test.ts', 'money.news': 'headlines anyone could read: whose holdings they’re for is held in find.test.ts',
  'weather.warnings': 'the official warnings at a spot', 'weather.more': 'the weather at a spot, for what you like', 'bin.empty': 'only ever takes your own', 'weather.bring': 'your own notices, in the first InFlite and here' };

const prices = market({ open: true }), sky = (u: URL) => { if (/open-meteo/.test(u.hostname)) return meteo('Europe/London', day, 7); const a = prices.answer(u); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; };
for (const x of cases) test(`${x.route}${x.as ? `, ${x.as}` : ''}`, async () => {
  const wrong: string[] = [];
  for (const role of roles) {
    if (x.want[role] === '*') continue; const s = await scene(), a = who[role], before = await s.print(), args = await x.args(s) as any; if (args.params?.account === '@self') args.params.account = a.account;
    let got = 'ok', text = '';
    await online(sky, async () => {
      if ((routes as any)[x.route].raw) { const r = await s.core.raw(a, x.route, args); text = await r.text(); if (!r.ok) got = JSON.parse(text).error?.code ?? JSON.parse(text).code ?? String(r.status); }
      else { const r = await s.core.call(a, x.route, args); if (r.ok) text = JSON.stringify(r.body); else { got = r.error.code; text = JSON.stringify(r.error); } } });
    await s.core.settled().catch(() => {}); const same = await s.print() === before, home = text.includes(MARK), leak = text.includes(PRIV) && a.account !== who.owner.account, want = x.want[role];
    if (leak) wrong.push(`${role}: someone’s private words came back: ${text.slice(text.indexOf(PRIV) - 120, text.indexOf(PRIV) + 40)}`);
    if (want === 'yes') { if (got !== 'ok') wrong.push(`${role}: refused with ${got}`); else if (!x.writes && !home && !text.includes(PRIV) && !args.body) wrong.push(`${role}: nothing of it came back: ${text.slice(0, 200)}`); }
    else if (want === 'none') { if (got !== 'ok') wrong.push(`${role}: refused with ${got}, not an empty answer`); else if (home) wrong.push(`${role}: saw ${text.slice(Math.max(0, text.indexOf(MARK) - 120), text.indexOf(MARK) + 60)}`); }
    else { if (got !== want) wrong.push(`${role}: ${got}, not ${want}`); if (home && !['owner', 'edit', 'view', 'guest'].includes(role)) wrong.push(`${role}: a refusal with Home’s words in it`); if (!same) wrong.push(`${role}: refused, but something was written`); }
  }
  assert.deepEqual(wrong, []);
});
test('nobody reaches the routes between services', async () => {
  const wrong: string[] = [], s = await scene(); const names = Object.entries(routes).filter(([, r]) => r.service === 'core' && r.access === 'internal').map(([n]) => n); assert.ok(names.length > 8);
  const args: Record<string, Args> = { 'item.apply': { body: { connector: 'google', items: [] } }, 'outbox.take': { body: { connector: 'google' } }, 'outbox.done': { body: { id: 'x', ok: true } }, 'source.end': { body: { connector: 'google', keep: false } }, 'day.alerts': { query: { from: soon, to: later } }, 'spaces.accounts': { params: { id: 'spc_home' } }, 'spaces.enter': { params: { id: 'spc_home' }, body: { account: 'acc_zed', name: 'Z', role: 'edit' } },
    'source.move': { body: { connector: 'gen1-notes', refs: [] } }, 'source.back': { body: { connector: 'gen1-notes' } }, 'source.mark': { body: { connector: 'gen1-notes', marks: [] } }, 'source.missing': { body: { connector: 'gen1-notes', do: 'keep' } }, 'source.carry': { body: { from: 'gen1-reminders', chip: 'a', to: 'gen1-notes' } }, 'source.hand': { body: { from: 'gen1-day', to: 'mail', refs: [], at: soon, day: '2026-12-21' } }, 'rules.move': { body: { back: false } }, 'weather.notices': { body: { told: [], rain: true } }, 'carry.run': { body: { area: 'files', to: 'copy' } }, 'money.tally': { body: { quotes: {}, rates: {} } } };
  Object.assign(args, { 'journal.say': { body: { entries: [{ space: 'acc_maya', say: 'Something' }] } }, 'people.met': { body: { account: 'acc_zed', other: 'acc_maya', name: 'Maya', at: 1 } }, 'people.parted': { body: { account: 'acc_zed', other: 'acc_maya', blocked: false, at: 1 } }, 'photo.some': { body: { accounts: ['acc_maya'] } } });
  for (const n of names) for (const role of roles) { const r = await s.core.call(who[role], n, args[n] ?? {}); if (r.ok || r.error.code !== 'not_found') wrong.push(`${n} as ${role}: ${r.ok ? 'answered' : r.error.code}`); } assert.deepEqual(wrong, []);
});
test('without an account, only the weather', async () => {
  const s = await scene(), wrong: string[] = []; for (const x of cases) { if ((routes as any)[x.route].access === 'public') continue; const a = await x.args(s) as any; if (a.params?.account === '@self') a.params.account = 'acc_zed'; const r = await s.core.raw(null, x.route, a); if (r.status !== 401) wrong.push(`${x.route}: ${r.status}`); } assert.deepEqual(wrong, []);
});
// (one that isn't built yet has nothing to let anyone see. The day it is, it needs a row)
test('every route has a row', () => { const had = new Set([...cases.map((x) => x.route), ...Object.keys(NOBODYS), ...Object.entries(handlers).filter(([, h]) => h === notYet).map(([n]) => n)]); assert.deepEqual(Object.entries(routes).filter(([n, r]) => r.service === 'core' && r.access !== 'internal' && !had.has(n)).map(([n]) => n), []); });
