// What waited through the night, with the real Chat and the real Mail behind it: told in the morning if it's still so, by the service that knows.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, Call, Telling } from '@inflite/contract'; import { iso } from '@inflite/server';
import { chat } from '../../chat/test/people.ts'; import { group } from '../../chat/test/fakes.ts'; import { befriend, chatsFor } from '../../chat/src/store.ts';
import { eml, knowsMaya, world as mails } from '../../mail/test/fakes.ts'; import { ME, browser, world } from './stand.ts';

const HOUR = 3600e3, ADA = 'acc_ada', TOM = 'acc_tom', MAYA = 'acc_maya'; afterEach(() => mock.timers.reset());
/** Ada, with a phone and quiet hours, at half past eleven at night. */
async function night() {
  const at = Date.parse('2026-12-21T23:30:00Z'); mock.timers.enable({ apis: ['Date'], now: at }); const b = await browser(), heard: { title: string; body: string }[] = [];
  const w = await world({ at: iso(at), identity: { 'identity.reach': () => ({ name: ME.name, email: null, owner: null, zone: ME.zone, quiet: '22:00-07:00', off: [], ride: null }) }, core: { 'day.riding': () => ({ until: null }) } }), c = await chat(), m = mails(); await m.t.ok(m.ada, 'mail.claim', { body: { name: 'ada' } }); await knowsMaya(m);
  const real = (t: { call(a: Actor, n: never, x: never): Promise<unknown> }) => ({ async call(x: Call) { mock.timers.setTime(Math.max(Date.now(), w.now())); return t.call(x.actor!, x.route as never, { params: x.params, query: x.query, body: x.body } as never); }, fetch: async () => { throw new Error('no'); } }) as never; w.env.CHAT = real(c.t as never); w.env.MAIL = real(m.t as never);
  w.web.answer = async (_u, i) => { const n = await b.read(i.body as Uint8Array<ArrayBuffer>); heard.push({ title: n.title, body: n.body }); return new Response('', { status: 201 }); }; await w.t.ok(w.ada, 'push.on', { body: b.sub }); await w.pass(1000);
  const tell = async (all: Telling[] | undefined) => { const hers = (all ?? []).filter((n) => n.account === ADA); assert.equal(hers.length, 1); await w.t.ok({ ...w.ada, via: 'system' }, 'live.tell', { body: { touched: [], tell: hers } }); await w.pass(1000); };
  return { w, c, m, heard, morning: () => w.pass(8 * HOUR),
    says: async (who: string, id: string) => { mock.timers.setTime(w.now()); const people = (await chatsFor(c.DB, who, [id]))[0]!.people.map((p) => p.account), r = await c.call(who, 'chat.say', { params: { id, msg: `msg_${Math.random().toString(36).slice(2)}` }, body: { key: 'E'.repeat(87), list: (await chatsFor(c.DB, who, [id]))[0]!.list, body: 'sealed', wraps: Object.fromEntries(people.map((a) => [a, 'w'])), files: [] } }); assert.ok(r.ok, JSON.stringify(r)); await tell(r.tell); },
    writes: async (Subject: string) => { mock.timers.setTime(w.now()); m.jobs.length = 0; assert.equal(await m.deliver(eml({ Subject }), 'ada@inflite.ai', 'maya@lane.example'), null); const all = m.jobs.flatMap((j) => 'tell' in j ? j.tell ?? [] : []); await tell(all); return all[0]!.tag!; },
    reads: async (id: string) => { mock.timers.setTime(w.now()); await c.ok(ADA, 'chat.read', { params: { id }, body: { upto: iso(w.now()) } }); } };
}
const pair = async (x: Awaited<ReturnType<typeof night>>, who: string) => (await befriend(x.c.DB, ADA, who, x.w.now()))!;

test('in the morning she’s told of what she hasn’t read, and of nothing she has, or has left, or put in the Bin', async () => {
  const x = await night(), tom = await pair(x, TOM), maya = await pair(x, MAYA), walk = await group(x.c.DB, [TOM, ADA, MAYA], x.w.now()); await x.says(TOM, tom); await x.says(MAYA, maya); await x.says(TOM, walk); const read = await x.writes('Read'), bin = await x.writes('In the Bin'); await x.writes('Dinner'); assert.deepEqual(x.heard, []);
  await x.reads(tom); await x.c.ok(ADA, 'chat.out', { params: { id: walk, account: ADA }, body: {} }); await x.m.t.ok(x.m.ada, 'mail.change', { params: { id: read }, body: { unread: false } }); await x.m.t.ok(x.m.ada, 'mail.change', { params: { id: bin }, body: { box: 'bin' } });
  await x.morning(); assert.deepEqual(x.heard, [{ title: '2 notifications while it was quiet', body: '1 message, 1 email' }]); assert.deepEqual((await x.w.t.ok(x.w.ada, 'push.list')).missed.map((n) => n.title).sort(), ['Maya', 'Maya Lane'], 'and what’s listed is the same');
});
test('with all of it read there’s nothing to tell, and nothing goes', async () => { const x = await night(), tom = await pair(x, TOM); await x.says(TOM, tom); const t = await x.writes('Dinner'); await x.reads(tom); await x.m.t.ok(x.m.ada, 'mail.change', { params: { id: t }, body: { unread: false } }); await x.morning(); assert.deepEqual(x.heard, []); assert.equal(await x.w.env.DB.prepare('SELECT count(*) n FROM missed').first('n'), 0); });
test('Chat not answering, or a Chat and a Mail that don’t know the question: she’s told', async () => {
  const real = console.error; console.error = () => {}; try {
    const x = await night(), tom = await pair(x, TOM); await x.says(TOM, tom); await x.reads(tom); const chat_ = x.w.env.CHAT!; x.w.env.CHAT = { ...chat_, call: async () => { throw new Error('away'); } } as never; await x.morning(); assert.deepEqual(x.heard, [{ title: 'Tom', body: 'Sent you a message' }]); mock.timers.reset();
    const y = await night(), t = await pair(y, TOM); await y.says(TOM, t); await y.writes('Dinner'); await y.reads(t); for (const k of ['CHAT', 'MAIL'] as const) { const was = y.w.env[k]!; y.w.env[k] = { ...was, call: async (c: Call) => /still$/.test(c.route) ? { ok: false, error: { code: 'not_found', message: 'no' } } : was.call(c) } as never; } await y.morning(); assert.deepEqual(y.heard, [{ title: '2 notifications while it was quiet', body: '1 message, 1 email' }]);
  } finally { console.error = real; }
});
test('something shared is only told of in the morning to whoever can still see it, and by core’s own say', async () => {
  const x = await night(), real = x.w.env.CORE, asked: string[] = [], gone = new Set(['item-itm_1', 'space-spc_1']); let away = false;
  x.w.env.CORE = { ...real, call: async (c: Call) => {
    if (c.route === 'items.get') { asked.push(`${c.actor!.account} ${c.params!.id}`); if (away) return { ok: false, error: { code: 'source_down', message: 'no' } }; return gone.has(`item-${c.params!.id}`) ? { ok: false, error: { code: 'not_found', message: 'no' } } : { ok: true, body: {} }; }
    if (c.route === 'spaces.accounts') return { ok: true, body: { accounts: gone.has(`space-${c.params!.id}`) ? [TOM] : [TOM, ADA] } }; return real.call(c);
  } } as never;
  const share = async (tag: string, title: string) => { await x.w.t.ok({ ...x.w.ada, via: 'system' }, 'live.tell', { body: { touched: [], tell: [{ account: ADA, title, body: 'Tom settled it', url: '/', tag, kind: 'space' }] } }); await x.w.pass(1000); };
  await share('item-itm_1', 'Taken out of it'); await share('space-spc_1', 'Not in it'); await share('item-itm_2', 'Supper'); assert.deepEqual(x.heard, []);
  await x.morning(); assert.deepEqual(x.heard, [{ title: 'Supper', body: 'Tom settled it' }]); assert.deepEqual(asked.sort(), [`${ADA} itm_1`, `${ADA} itm_2`], 'as her, so the rules are hers'); assert.deepEqual((await x.w.t.ok(x.w.ada, 'push.list')).missed.map((n) => n.title), ['Supper']);
  // (core not answering says nothing about it: she’s told)
  x.heard.splice(0); away = true; await x.w.pass(HOUR * 15); await share('item-itm_1', 'Later'); await x.w.pass(HOUR * 9); assert.deepEqual((x.heard as { title: string }[]).map((h) => h.title), ['Later']);
});
