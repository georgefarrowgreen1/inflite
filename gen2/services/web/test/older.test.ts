// Every ten minutes the front door asks what's still only in the first generation, and live keeps the answer for the tools.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { PARTS, Part, Refused, type Call, type RouteName, type Standing } from '@inflite/contract';
import { OWN, stage } from './fake.ts'; import type { Older } from '../src/older.ts'; import type { World } from '../src/env.ts';
const { keepOlder, leansOn, standings, stillOlder } = await import('../src/older.ts'), { world } = await import('../src/router.ts'), job = (await import('../src/index.ts')).default;

/** Runs the job, and gives what was asked for and what was written down. */
async function ran(s: ReturnType<typeof stage>) {
  const wrote: string[] = [], was = console.error; console.error = (x: string) => { wrote.push(x); };
  try { await job.scheduled!({ cron: '*/10 * * * *', scheduledTime: 0, noRetry() {} } as ScheduledController, s.env, { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext); } finally { console.error = was; } return { asked: s.names(), wrote };
}
/** It asked: live was given an answer, or there wasn't one, which is said. */
const looked = (x: { asked: RouteName[]; wrote: string[] }) => x.asked.includes('older.keep') || x.wrote.some((l) => /"older"/.test(l));

test('live is given every part, as it was said', async () => {
  const s = stage(), parts: Older = [{ part: 'files', n: 2, chose: 1, say: 'Files: 2.' }, { part: 'mail', n: 0, chose: 0, say: 'Mail: 0.' }]; await keepOlder(world(s.env, { waitUntil() {} }, OWN, null) as World, async () => parts);
  assert.deepEqual(s.asked.map((a) => [a.service, a.name, a.call.body]), [['live', 'older.keep', { parts: [...parts, { part: 'home', n: 0, chose: 0, say: OWN }] }]]);
});
test('an answer nobody had isn’t kept', async () => { const s = stage(); await assert.rejects(keepOlder(world(s.env, { waitUntil() {} }, OWN, null), async () => { throw new Error('no'); })); assert.deepEqual(s.names(), []); });
test('every ten minutes, both are done, and one that can’t be doesn’t stop the other', async () => {
  const x = await ran(stage()); assert.ok(x.asked.includes('identity.due')); assert.ok(looked(x));
  const s = stage(); s.answers['identity.due'] = () => { throw new Error('down'); }; const y = await ran(s); assert.ok(y.wrote.some((l) => /"due"/.test(l))); assert.ok(looked(y));
  const t = stage(); t.answers['older.keep'] = () => { throw new Error('down'); }; const z = await ran(t); assert.ok(z.asked.includes('identity.due')); assert.ok(looked(z));
});

/* ---- asking them all ---- */
const HERE = (accounts: string[], parts: Part[], is: Standing['is'] = 'here'): Standing[] => accounts.flatMap((account) => parts.map((part) => ({ account, part, is, chose: false }))), its = (c: Call) => (c.body as unknown as { accounts: string[] }).accounts, MAIL = ['mail'] as Part[];
/** Identity knows these accounts, mail is as it's told, and what's written down is kept. Core and Chat are asked too, and say what they're pretended to. */
function asks(accounts: string[], more: object = {}) {
  const s = stage(), w = world(s.env, { waitUntil() {} }, OWN, null) as World; s.answers['identity.older'] = () => ({ accounts, rest: [], ...more }); s.answers['mail.stands'] = (c) => ({ rows: HERE(its(c), MAIL), rest: [] }); s.answers['live.older'] = () => ({ rest: [], quiet: null });
  const quietly = async <T,>(f: () => Promise<T>) => { const wrote: string[] = [], was = console.error; console.error = (x: string) => { wrote.push(x); }; try { return { it: await f(), wrote }; } finally { console.error = was; } };
  return { s, w, quietly, mail: () => s.asked.filter((a) => a.name === 'mail.stands'), older: async () => new Map((await quietly(() => stillOlder(w))).it.map((p) => [p.part, p])) };
}
test('someone no service mentions is left in every part, and one that’s said to be finished isn’t', async () => {
  const x = asks(['acc_ada', 'acc_tom']); x.s.answers['mail.stands'] = () => ({ rows: HERE(['acc_ada'], MAIL), rest: [] }); const p = await x.older(); assert.deepEqual([...p.keys()], Object.keys(PARTS)); assert.equal(p.get('mail')!.n, 1); assert.equal(p.get('mail')!.say, 'Mail: one person’s is still only in the older InFlite.');
});
test('one that can’t answer has everyone’s left, and it’s written down without a word of theirs', async () => {
  for (const no of [() => { throw new Error('SECRET'); }, () => { throw new Refused('cannot', 'SECRET'); }, () => ({ ok: false, error: { code: 'broken', message: 'SECRET' } })]) {
    const x = asks(['acc_ada', 'acc_tom']); x.s.answers['mail.stands'] = no; const { it, wrote } = await x.quietly(() => stillOlder(x.w)); assert.equal(it.find((p) => p.part === 'mail')!.n, 2); assert.ok(wrote.some((l) => /"service":"mail"/.test(l))); assert.ok(!wrote.join().includes('acc_') && !wrote.filter((l) => /couldn’t say/.test(l)).join().includes('SECRET'));
  }
});
test('every service that has a part is asked for it', async () => {
  const x = asks(['acc_ada']); const { it } = await x.quietly(() => standings(x.w, ['acc_ada'])); for (const s of new Set(Object.values(PARTS))) assert.ok(x.s.names().includes(`${s}.stands`), s); assert.deepEqual(it.silent, []);
});
test('nobody answers for a part that isn’t theirs', async () => {
  const x = asks(['acc_ada']); x.s.answers['mail.stands'] = () => ({ rows: HERE(['acc_ada'], ['files', 'chat', 'mail']), rest: [] }); const { it } = await x.quietly(() => standings(x.w, ['acc_ada'])); assert.deepEqual(it.rows.filter((r) => PARTS[r.part] === 'mail').map((r) => r.part), MAIL); assert.ok(!it.rows.some((r) => r.part === 'files' || r.part === 'chat'));
});
test('more than five hundred are asked about in lots, and one lot that fails is all of them', async () => {
  const all = Array.from({ length: 1201 }, (_, i) => `acc_${i}`), x = asks(all); assert.equal((await x.older()).get('mail')!.n, 0); assert.deepEqual(x.mail().map((a) => its(a.call).length), [500, 500, 201]); assert.deepEqual(x.mail().flatMap((a) => its(a.call)), all);
  x.s.answers['mail.stands'] = (c) => { if (its(c).length < 500) throw new Refused('busy'); return { rows: HERE(its(c), MAIL), rest: [] }; }; assert.equal((await x.older()).get('mail')!.n, 1201);
});
test('a guest who only ever had chats there leaves nothing once those are here, and nothing but those until then', async () => {
  const chat = ['chat'] as Part[], x = asks(['acc_ada', 'acc_tom'], { guests: ['acc_tom'] }); x.s.answers['core.stands'] = () => ({ rows: HERE(['acc_ada'], Part.options.filter((p) => PARTS[p] === 'core')) }); x.s.answers['mail.stands'] = () => ({ rows: HERE(['acc_ada'], MAIL), rest: [] });
  x.s.answers['chat.stands'] = () => ({ rows: HERE(['acc_ada'], chat) }); const left = async () => [...(await x.older()).values()].filter((p) => p.n).map((p) => p.part), whose = async () => (await x.quietly(() => leansOn(x.w))).it.whose; assert.deepEqual(await left(), chat); assert.deepEqual(await whose(), { chat: ['acc_tom'] });
  x.s.answers['chat.stands'] = (c) => ({ rows: HERE(its(c), chat) }); assert.deepEqual(await left(), []); assert.deepEqual(await whose(), {});
});
test('mail is asked as whoever’s InFlite this is, by the front door itself, and as nobody when that isn’t known', async () => {
  const x = asks(['acc_ada'], { owner: 'acc_maya' }); await x.older(); const [a] = x.mail(); assert.deepEqual([a!.call.actor!.account, a!.call.actor!.role, a!.call.actor!.via], ['acc_maya', 'owner', 'system']); const y = asks(['acc_ada']); await y.older(); assert.deepEqual([y.mail()[0]!.call.actor!.account, y.mail()[0]!.call.actor!.role], ['acc_inflite', 'member']);
});
test('when identity can’t say who there is, there’s no answer at all, and nothing’s kept', async () => {
  const x = asks([]); x.s.answers['identity.older'] = () => { throw new Refused('busy'); }; await x.quietly(async () => { for (const f of [stillOlder, leansOn, keepOlder]) await assert.rejects(f(x.w)); }); assert.ok(!x.s.names().includes('older.keep')); assert.ok(!x.s.names().includes('mail.stands'));
});
test('nobody there at all: nobody’s asked after, and nothing’s left', async () => { const x = asks([]); assert.ok([...(await x.older()).values()].every((p) => p.n === 0)); assert.equal(x.mail().length, 0); });
test('every ten minutes the real answer is what’s kept', async () => {
  const x = asks(['acc_ada']); await x.quietly(() => keepOlder(x.w)); const kept = x.s.asked.find((a) => a.name === 'older.keep')!.call.body as unknown as { parts: Older }; assert.deepEqual(kept.parts.map((p) => p.part), [...Object.keys(PARTS), 'anyone', 'home']); assert.equal(kept.parts.find((p) => p.part === 'mail')!.n, 0); assert.ok(!JSON.stringify(kept).includes('acc_'), 'how many, and never whose');
});
test('live is told where InFlite is, for what it writes to people by itself', async (t) => {
  const x = asks([]); x.s.env.HOME = 'https://inflite.ai'; t.mock.method(globalThis, 'fetch', async () => Response.json({ app: '3.0.1', build: '3.0.1', min: null })); await x.quietly(() => keepOlder(x.w)); assert.deepEqual((x.s.asked.find((a) => a.name === 'older.keep')!.call.body as unknown as { parts: { part: string }[] }).parts.at(-1), { part: 'home', n: 0, chose: 0, say: 'https://inflite.ai' });
});
test('beside the parts is how many people that is, each once however many parts they’ve left', async () => {
  const x = asks(['acc_ada', 'acc_tom', 'acc_maya']), mail = (...left: string[]) => { x.s.answers['mail.stands'] = (c) => ({ rows: its(c).filter((a) => !left.includes(a)).flatMap((a) => HERE([a], MAIL)), rest: [] }); }; for (const s of ['core', 'chat'] as const) x.s.answers[`${s}.stands`] = (c) => ({ rows: HERE(its(c), Part.options.filter((p) => PARTS[p] === s && !(p === 'files' || p === 'notes'))).concat(HERE(its(c).filter((a) => a !== 'acc_tom'), s === 'core' ? ['files', 'notes'] : [])) });
  const n = async () => { await x.quietly(() => keepOlder(x.w)); const all = (x.s.asked.filter((a) => a.name === 'older.keep').at(-1)!.call.body as unknown as { parts: { part: string; n: number; say: string }[] }).parts; return all.find((p) => p.part === 'anyone')!; };
  mail('acc_tom'); assert.deepEqual(await n(), { part: 'anyone', n: 1, chose: 0, say: '1 person has something only in the older InFlite.' }); mail('acc_ada'); assert.equal((await n()).n, 2); mail(); assert.equal((await n()).n, 1);
});
test('the owner’s page is given everything else that leans on it, whoever said so', async () => {
  const one = (what: string) => ({ what, say: what, n: 1, stops: 'shut' as const }), first = { join: 'on', since: null, moved: '2026-03-01T00:00:00.000Z', found: 2, brought: 1, stuck: [] }, x = asks(['acc_ada'], { rest: [one('owed')], first }); x.s.answers['live.older'] = () => ({ rest: [one('devices')], asleep: 2, quiet: null, moves: false }); x.s.answers['mail.stands'] = () => ({ rows: [], rest: [one('new-mail')] });
  const { it } = await x.quietly(() => leansOn(x.w)); assert.deepEqual(it.rest.filter((r) => !r.what.startsWith('silent-')).map((r) => r.what), ['owed', 'devices', 'new-mail']); assert.deepEqual(it.first, first); assert.equal(it.asleep, 2); assert.equal(it.moves, false); assert.deepEqual(it.whose.mail, ['acc_ada']); assert.equal(it.parts.find((p) => p.part === 'mail')!.n, 1);
});
test('it’s quiet thirty days after the address moved or the last late thing came, whichever’s later, and not before it has moved', async () => {
  const quiet = async (moved: string | null, late: string | null) => { const x = asks([], { first: { join: 'on', since: null, moved, found: 0, brought: 0, stuck: [] } }); x.s.answers['live.older'] = () => ({ rest: [], quiet: late }); return (await x.quietly(() => leansOn(x.w))).it.quiet; };
  assert.equal(await quiet(null, '2026-05-01T00:00:00.000Z'), null); assert.equal(await quiet('2026-03-03T00:00:00.000Z', null), '2026-04-02T00:00:00.000Z'); assert.equal(await quiet('2026-03-03T00:00:00.000Z', '2026-03-20T00:00:00.000Z'), '2026-04-02T00:00:00.000Z'); assert.equal(await quiet('2026-03-03T00:00:00.000Z', '2026-05-01T00:00:00.000Z'), '2026-05-01T00:00:00.000Z');
});
test('while the owner has let the month by, it’s quiet from when the address moved, and not before that', async () => {
  const quiet = async (moved: string | null, until: string, says = true) => { const x = asks([], { first: { join: 'on', since: null, moved, found: 0, brought: 0, stuck: [] } }); x.w.env.NO_MONTH = until; x.s.answers['live.older'] = () => { if (!says) throw new Refused('busy'); return { rest: [], quiet: '2026-05-01T00:00:00.000Z' }; }; return (await x.quietly(() => leansOn(x.w))).it.quiet; }, moved = '2026-03-03T00:00:00.000Z', soon = new Date(Date.now() + 864e5).toISOString(), over = new Date(Date.now() - 864e5).toISOString();
  assert.equal(await quiet(moved, soon), moved); assert.equal(await quiet(null, soon), null); assert.equal(await quiet(moved, soon, false), null); for (const no of ['', 'soon', over]) assert.equal(await quiet(moved, no), '2026-05-01T00:00:00.000Z', no);
});
test('one that can’t say is itself something that stops both', async () => {
  const x = asks([], { first: { join: 'on', since: null, moved: '2026-03-03T00:00:00.000Z', found: 0, brought: 0, stuck: [] } }); x.s.answers['live.older'] = () => { throw new Refused('busy'); }; const { it } = await x.quietly(() => leansOn(x.w)); assert.equal(it.quiet, null);
  assert.deepEqual(it.rest.find((r) => r.what === 'silent-live'), { what: 'silent-live', n: 1, stops: 'both', say: 'Connections couldn’t say what’s left just now. Try again in a minute.' });
});
