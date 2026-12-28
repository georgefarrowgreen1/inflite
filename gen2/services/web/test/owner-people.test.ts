// What whoever runs InFlite does for all of it. What's asked of every service at once is src/older.ts's, so it's pretended here but in one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { Refused, type Actor, type RouteName, type Standing } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { OWN, answerOf, codeOf, requestFor, stage, type Stage } from './fake.ts'; import { perform } from '../src/calls.ts'; import { runBy, type Asks } from '../src/owner.ts'; import { world } from '../src/router.ts';
const DAY = 864e5, ago = (d: number) => new Date(Date.now() - d * DAY).toISOString(), no = (code: string, message = 'No.') => () => ({ ok: false, error: { code, message } }), refuses = (code: string, message = /./) => (e: unknown) => e instanceof Refused && e.code === code && message.test(e.message);
const quietly = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };
type Leaning = Awaited<ReturnType<Asks['leansOn']>>;
type First = NonNullable<Leaning['first']>;
/** The day has come: it moved forty days ago, everyone's across, and it's been quiet for a month. (src/older.ts says when that is) */
const first = (o: Partial<First> = {}): First => ({ join: 'on', since: null, moved: ago(40), found: 3, brought: 3, stuck: [], ...o }), leaning = (o: Partial<Leaning> = {}): Leaning => ({ parts: [{ part: 'notes', n: 0, chose: 1, say: 'Notes: nobody’s.' }], whose: {}, rest: [], asleep: 0, quiet: ago(10), first: first(), ...o });
const notes = { part: 'notes' as const, n: 2, chose: 0, say: 'Notes: 2 people’s are still only in the older InFlite.' }, rest = (o: object = {}) => ({ what: 'owed', say: 'Ada has no way back in but the older InFlite.', n: 1, stops: 'shut' as const, ...o });
/** One route, as the front door does it from a checked request on. */
function owner(lean: Leaning | (() => Leaning) = leaning(), stands: Partial<Awaited<ReturnType<Asks['standings']>>> | null = {}, o: { actor?: Partial<Actor>; env?: Parameters<typeof stage>[0] extends infer T ? T extends { env?: infer E } ? E : never : never } = {}) {
  const s = stage({ env: o.env }), waits: Promise<unknown>[] = [], w = world(s.env, { waitUntil(p) { waits.push(p); } }, OWN, s.oauth); let looked = 0; s.answers['moves.list'] = () => ({ moves: [] });
  w.special = { ...w.special, ...runBy({ async leansOn() { looked++; return typeof lean === 'function' ? lean() : lean; }, async standings(_, accounts) { if (!stands) throw new Refused('busy'); assert.deepEqual(accounts, ['acc_ada']); return { rows: [], rest: [], silent: [], ...stands }; } }) }; w.ip = '203.0.113.9';
  w.key = 'key-12345678'; const ask = (n: RouteName, body?: unknown) => perform(w, n, n === 'contact.send' ? null : testActor({ account: 'acc_maya', name: 'Maya', role: 'owner', ...o.actor }), { params: { id: 'acc_ada' }, query: {}, body });
  return { s, ask, looked: () => looked, sent: (n: RouteName) => s.asked.filter((a) => a.name === n).map((a) => a.call) };
}
const look = async (o: Partial<Leaning>) => await owner(leaning(o)).ask('first.look') as { join: string; can: boolean; move: boolean; quiet?: string; left: { part: string; n: number; say: string }[]; behind?: { part: string; n: number }[]; waiting: unknown };

/* ---- the first generation ---- */
test('it can be stopped once it’s moved, nothing’s left and a month has been quiet', async () => {
  const l = await look({}); assert.deepEqual([l.join, l.can, l.move, l.left], ['on', true, true, []]); assert.deepEqual(l.behind, [{ part: 'notes', n: 1 }], 'what someone chose to leave is said, and stops nothing'); assert.deepEqual(l.waiting, { found: 3, brought: 3, stuck: [] });
  const early = await look({ quiet: ago(-5) }); assert.deepEqual([early.can, early.move], [false, true]); assert.equal(Math.round((Date.parse(early.quiet!) - Date.now()) / DAY), 5, 'and it says from when');
  const not = await look({ first: first({ moved: null }), quiet: null }); assert.deepEqual([not.can, not.move, not.quiet], [false, true, undefined], 'it may move, and there’s no day to give until it has');
});
test('what’s left stops one or both, and is said by name', async () => {
  const part = await look({ parts: [notes] }); assert.deepEqual([part.can, part.move, part.left], [false, false, [{ part: 'notes', n: 2, say: notes.say, who: [] }]]);
  const shut = await look({ rest: [rest(), rest({ what: 'late', n: 0 })] }); assert.deepEqual([shut.can, shut.move, shut.left.map((x) => x.part)], [false, true, ['owed']]); const both = await look({ rest: [rest({ stops: 'both' })] }); assert.deepEqual([both.can, both.move], [false, false]);
});
test('whose things are left is said by name, for a part and for nothing else, and what’s kept for the tools has none of it', async () => {
  const x = owner(leaning({ parts: [notes, { part: 'files', n: 0, chose: 0, say: 'Files: nobody’s.' }], whose: { notes: ['acc_ada', 'acc_gone'] }, rest: [rest()], asleep: 2 })); x.s.answers['people.all'] = () => ({ people: [person('acc_ada'), person('acc_tom')], invites: [], log: [] });
  const l = await x.ask('first.look') as { left: object[]; asleep?: number }; assert.deepEqual(l.left, [{ part: 'notes', n: 2, say: notes.say, who: [{ account: 'acc_ada', name: 'acc_ada' }] }, { part: 'owed', n: 1, say: rest().say }]); assert.equal(l.asleep, 2); assert.equal('behind' in l, false);
  x.s.answers['people.all'] = no('busy'); assert.deepEqual((await quietly(() => x.ask('first.look')) as { left: object[] }).left[0], { part: 'notes', n: 2, say: notes.say }, 'and without the names, what’s left is still said'); const y = owner(leaning()); await y.ask('first.look'); assert.deepEqual(y.sent('people.all'), [], 'nor is anyone’s asked for when nothing is');
});
test('what someone still has only there can be brought by whoever runs InFlite, who sees how far it’s got and nothing of it', async () => {
  const x = owner(); x.s.answers['identity.older'] = () => ({ accounts: ['acc_ada'], rest: [] }); x.s.answers['moves.run'] = () => ({ moves: [{ id: 'diary', state: 'moving', canGoBack: false, note: 'Ada’s own', counts: [] }] });
  assert.deepEqual(await x.ask('people.move'), { moves: [{ id: 'diary', state: 'moving' }] }); const [c] = x.sent('moves.run'); assert.deepEqual([c!.actor!.account, c!.actor!.via, c!.body], ['acc_maya', 'system', { account: 'acc_ada' }]);
  x.s.answers['moves.run'] = () => ({ moves: [] }); await assert.rejects(x.ask('people.move'), refuses('cannot', /^Moving things across hasn’t been opened yet\.$/)); x.s.asked.length = 0; x.s.answers['identity.older'] = () => ({ accounts: ['acc_tom'], rest: [] }); await assert.rejects(x.ask('people.move'), refuses('cannot', /nothing in the older/)); assert.deepEqual(x.sent('moves.run'), []);
  for (const [z, code] of [[owner(leaning(), {}, { actor: { fresh: false } }), 'confirm'], [owner(leaning(), {}, { env: { GEN1: undefined } }), 'cannot']] as const) { await assert.rejects(z.ask('people.move'), refuses(code)); assert.deepEqual(z.s.names(), []); }
});
test('while nothing may be moved for anyone, that’s said, so that nobody’s offered it', async () => {
  for (const moves of [true, false]) assert.equal((await look({ moves }) as { moves?: boolean }).moves, moves); assert.equal('moves' in await look({}), false, 'nor made up when nobody said');
});
test('identity not saying how it stands is something left', async () => { const l = await look({ first: null }); assert.deepEqual([l.join, l.can, l.move, l.left.length], ['on', false, false, 1]); assert.match(l.left[0]!.say, /couldn’t check/); });
test('stopped, or gone altogether, there’s nothing left to say', async () => {
  const l = await look({ first: first({ join: 'shut', since: ago(1) }), parts: [notes] }); assert.deepEqual([l.join, l.can, l.left, l.quiet], ['shut', false, [], undefined]); const g = owner(leaning(), {}, { env: { GEN1: undefined } }); assert.deepEqual([(await g.ask('first.look') as { join: string }).join, g.looked()], ['gone', 0]);
});
test('stopping it asks everyone again first, and says why not', async () => {
  let now = leaning(); const x = owner(() => now); const after = first({ join: 'shut', since: ago(0) }); x.s.answers['identity.join'] = () => { now = leaning({ first: after }); return { ok: true }; };
  assert.equal((await x.ask('first.join', { to: 'shut' }) as { join: string }).join, 'shut'); assert.equal(x.looked(), 2); const [c] = x.sent('identity.join'); assert.deepEqual([c!.actor!.account, c!.actor!.via, c!.body], ['acc_maya', 'system', { to: 'shut' }]);
  assert.equal((await x.ask('first.join', { to: 'shut' }) as { join: string }).join, 'shut'); assert.equal(x.sent('identity.join').length, 1, 'stopped already');
  for (const [o, words] of [[{ parts: [notes] }, /^The older InFlite is still needed\. Notes: 2 people’s/], [{ parts: [notes], rest: [rest()] }, /There is one more thing like that/], [{ first: first({ moved: null }), quiet: null }, /hasn’t moved/], [{ quiet: '2100-01-31T12:00:00.000Z' }, /from 31 January/], [{ first: null, quiet: null }, /couldn’t check/]] as [Partial<Leaning>, RegExp][]) { const y = owner(leaning(o)); await assert.rejects(y.ask('first.join', { to: 'shut' }), refuses('cannot', words)); assert.deepEqual(y.sent('identity.join'), []); }
});
test('using it again waits for nothing; both need a passkey just used, and one to be there', async () => {
  let n = 0; const x = owner(() => { if (!x.sent('identity.join').length) throw new Error('asked first'); n++; return leaning({ parts: [notes] }); }); assert.equal((await x.ask('first.join', { to: 'on' }) as { join: string }).join, 'on'); assert.equal(n, 1);
  for (const to of ['on', 'shut']) { const y = owner(leaning(), {}, { actor: { fresh: false } }); await assert.rejects(y.ask('first.join', { to }), refuses('confirm')); const z = owner(leaning(), {}, { env: { GEN1: undefined } }); await assert.rejects(z.ask('first.join', { to }), refuses('cannot')); assert.deepEqual([...y.s.names(), ...z.s.names()], []); }
});
test('asked for whole, it’s every service that’s asked, and one that can’t say stands in the way', async () => {
  const s = stage({ actor: { role: 'owner', account: 'acc_maya' } }), it = (n: RouteName, body?: unknown) => s.go(requestFor(n, { headers: s.as('good'), body })); s.answers['identity.older'] = () => ({ accounts: ['acc_ada'], rest: [], first: first() }); s.answers['live.older'] = () => ({ rest: [], quiet: null }); s.answers['mail.stands'] = () => ({ rows: [], rest: [] });
  const said = async () => quietly(async () => await (await it('first.look')).json() as { join: string; can: boolean; left: { part: string }[] }); const l = await said(); assert.equal(l.join, 'on'); for (const n of ['identity.older', 'live.older', 'mail.stands'] as const) assert.ok(s.names().includes(n), n);
  s.answers['mail.stands'] = no('busy'); const m = await said(); assert.equal(m.can, false); assert.ok(m.left.some((x) => x.part === 'silent-mail')); s.asked.length = 0;
  assert.equal(await quietly(async () => codeOf(await it('first.join', { to: 'shut' }))), 'cannot'); assert.ok(!s.names().includes('identity.join')); assert.equal((await quietly(() => it('first.join', { to: 'on' }))).status, 200); assert.ok(s.names().includes('identity.join'));
  s.asked.length = 0; assert.equal((await quietly(() => it('people.help'))).status, 200); assert.deepEqual(s.asked.filter((a) => a.name === 'identity.help').map((a) => (a.call.body as unknown as { bare: boolean }).bare), [false]);
});

/* ---- a way back in ---- */
const help = (o: object = {}) => ({ ...answerOf('identity.help') as object, sent: null, told: 2, ...o }), post = (kind: string) => ({ to: 'ada@home.example', kind, values: { url: 'https://2.inflite.ai/back/x' } });
const bareIs = async (stands: Parameters<typeof owner>[1], moves?: (x: Stage) => void) => { const x = owner(leaning(), stands); moves?.(x.s); await quietly(() => x.ask('people.help')); return (x.sent('identity.help')[0]!.body as unknown as { bare: boolean }).bare; };
test('there’s nothing in an account to be seen only when every service says so', async () => {
  const row = (is: Standing['is']): Standing => ({ account: 'acc_ada', part: 'notes', is, chose: false }), move = (state: string) => (s: Stage) => { s.answers['moves.list'] = () => ({ moves: [{ id: 'notes', state, canGoBack: false, note: null, counts: [] }] }); };
  assert.equal(await bareIs({ rows: [row('left'), row('none')] }), true); assert.equal(await bareIs({ rows: [row('left'), row('here')] }), false); assert.equal(await bareIs({ silent: ['mail'] }), false); assert.equal(await bareIs(null), false);
  assert.equal(await bareIs({}, move('offered')), true); for (const st of ['moving', 'waiting', 'stuck', 'returning', 'moved']) assert.equal(await bareIs({}, move(st)), false, `${st}: some of it may be here`);
  // (one that came and went back is offered again, as if it never had: what's in the account says otherwise)
  for (const n of ['items.list', 'bin.list'] as const) assert.equal(await bareIs({ rows: [row('left')] }, (s) => { s.answers[n] = (c) => { assert.equal(c.actor!.account, 'acc_ada'); return { items: [{ id: 'itm_1' }], next: null, kinds: [] }; }; }), false, n);
  for (const n of ['moves.list', 'items.list', 'bin.list'] as const) assert.equal(await bareIs({}, (s) => { s.answers[n] = no('busy'); }), false, `${n} couldn’t say`);
});
test('the way in is made as whoever asked, who’s just shown it’s them', async () => {
  const x = owner(); x.s.answers['identity.help'] = () => help(); const r = await x.ask('people.help') as { told: number }; assert.equal(r.told, 2); const c = x.sent('identity.help')[0]!; assert.deepEqual([c.actor!.account, c.actor!.via, c.body], ['acc_maya', 'system', { account: 'acc_ada', bare: true }]); assert.equal(c.key, undefined, 'nor is its answer kept, as one with a key is'); assert.equal(x.sent('moves.list')[0]!.actor!.account, 'acc_ada'); assert.deepEqual(x.sent('mail.notice'), []);
  const y = owner(leaning(), {}, { actor: { fresh: false } }); await assert.rejects(y.ask('people.help'), refuses('confirm')); assert.deepEqual(y.s.names(), []);
});
test('its letter goes before the answer, once, and a link nobody was sent isn’t one', async () => {
  for (const kind of ['back-link', 'back-made']) {
    const x = owner(); x.s.answers['identity.help'] = () => help({ sent: kind === 'back-link' ? 'a…@home.example' : null, post: post(kind) }); const r = await x.ask('people.help') as { told: number }; assert.equal(r.told, 2); assert.ok(!('post' in r)); assert.deepEqual(x.sent('mail.notice').map((c) => c.body), [post(kind)]);
    x.s.answers['mail.notice'] = no('source_down'); if (kind === 'back-link') await assert.rejects(x.ask('people.help'), refuses('source_down', /nobody has it/)); else assert.equal((await x.ask('people.help') as { told: number }).told, 1, 'one fewer was told');
  }
});

/* ---- everyone here ---- */
const go = (s: Stage, n: RouteName, body?: unknown) => s.go(requestFor(n, { headers: s.as('good'), body })), runs = () => stage({ actor: { role: 'owner', account: 'acc_maya' } }), to = (s: Stage) => s.asked.map((a) => [a.name, a.call.actor!.account]);
const person = (account: string) => ({ account, name: account, role: 'member', email: null, state: 'here', made: ago(9), used: null, devices: 1, apps: 0, back: { passkeys: 1, recovery: false, trusted: 0, email: false } });
test('how much each keeps is said beside them, and left out when it can’t be', async () => {
  const s = runs(); s.answers['people.all'] = () => ({ people: ['acc_ada', 'acc_tom'].map(person), invites: [], log: [] }); s.answers['files.room'] = (c) => c.actor!.account === 'acc_tom' ? no('busy')() : { ...answerOf('files.room') as object, used: 4096 };
  const r = await (await go(s, 'people.all')).json() as { people: { account: string; bytes?: number }[] }; assert.deepEqual(r.people.map((p) => [p.account, p.bytes]), [['acc_ada', 4096], ['acc_tom', undefined]]);
});
test('what’s done to someone reaches what they had open, and nothing of whoever did it', async () => {
  const s = runs(), id = 'me', did = async (n: RouteName, body?: unknown) => { s.asked.length = 0; const r = await go(s, n, body); assert.equal(r.status, 200, await r.clone().text()); await s.settle(); return to(s).filter(([, a]) => a !== 'acc_maya'); };
  const who = decodeURIComponent(new URL(requestFor('people.end').url).pathname.split('/')[4]!); assert.ok(who && who !== id);
  assert.deepEqual(await did('people.end'), [['jobs.stop', who], ['hooks.list', who], ['connections.list', who], ['live.end', who]], 'nor what somebody who’d got in had set up to send their things on'); assert.deepEqual(await did('people.keep'), [['live.sync', who]]); s.answers['hooks.list'] = () => ({ hooks: [{ id: 'hok_1', url: 'https://hooks.example/in', events: [], state: 'on' }] }); assert.deepEqual(await did('people.role', { role: 'guest' }), [['jobs.stop', who], ['hooks.list', who], ['hooks.remove', who]], 'a guest has no webhooks, and no assistants'); assert.deepEqual(s.asked.at(-1)!.call.params, { id: 'hok_1' }); assert.deepEqual(await did('people.role', { role: 'member' }), []);
  s.answers['people.remove'] = () => ({ leaves: ago(-14) }); assert.deepEqual(await did('people.remove', { sure: true }), [['jobs.stop', who]], 'they’re still here until then, and their assistants aren’t');
  s.answers['people.remove'] = () => ({ leaves: null }); assert.deepEqual(await did('people.remove', { sure: true, now: true }), ['drive.leave', 'live.remove', 'mail.remove', 'chat.remove', 'chat.ties', 'core.remove', 'jobs.stop', 'identity.remove', 'live.end', 'chat.remove', 'live.remove'].map((n) => [n, who]));
  assert.deepEqual(s.asked.filter((a) => a.name === 'chat.remove').map((a) => a.call.body), [{ never: true }, { never: true }], 'and their friends keep what they’d said to them in the older Chat');
});
test('a guest, or someone who’s going or is signed out everywhere, has no apps let in', async () => {
  for (const [n, body, answer] of [['people.role', { role: 'guest' }, { ok: true }], ['people.remove', { sure: true }, { leaves: ago(-14) }], ['people.end', undefined, { ended: 1 }]] as [RouteName, object | undefined, object][]) {
    const s = runs(), who = decodeURIComponent(new URL(requestFor(n).url).pathname.split('/')[4]!); s.answers[n] = () => answer; const kept = s.env.OAUTH_KV!; for (const a of [who, 'acc_tom']) await kept.put(`grant:${a}:g1`, JSON.stringify({ id: 'g1', clientId: 'c', userId: a, scope: [], metadata: { access: 'app_1' }, encryptedProps: '', createdAt: 1 }), { metadata: {} });
    assert.equal((await go(s, n, body)).status, 200); assert.deepEqual((await kept.list({ prefix: 'grant:' })).keys.map((k) => k.name), ['grant:acc_tom:g1'], n);
  }
});

/* ---- the contact page ---- */
const letter = { name: 'Tom', email: 'tom@home.example', words: 'Hello.' };
test('a letter is kept with where it came from, and one a program filled in isn’t, though it’s told the same', async () => {
  const x = owner(), r = await x.ask('contact.send', letter); assert.deepEqual(r, { ok: true }); const [c] = x.sent('letter.take'); assert.deepEqual([c!.actor!.via, c!.body], ['system', { ...letter, from: '203.0.113.9' }]);
  x.s.asked.length = 0; assert.deepEqual(await x.ask('contact.send', { ...letter, sent: 'https://spam.example' }), r); assert.deepEqual(x.s.names(), []);
});
test('sent again from somewhere else, or put right first, it’s kept, not refused as another use of its key', async () => {
  const x = owner(), used = new Map<string, string>(); x.s.answers['letter.take'] = (c) => { const was = c.key && used.get(c.key), now = JSON.stringify(c.body); if (was && was !== now) return no('bad_request')(); if (c.key) used.set(c.key, now); return { ok: true }; };
  await x.ask('contact.send', letter); assert.deepEqual(await x.ask('contact.send', { ...letter, words: 'Hello again.' }), { ok: true }); assert.deepEqual(x.sent('letter.take').map((c) => [c.key, (c.body as unknown as { words: string }).words]), [['key-12345678', 'Hello.'], ['key-12345678', 'Hello again.'], [undefined, 'Hello again.']]);
  x.s.answers['letter.take'] = no('bad_request'); await assert.rejects(x.ask('contact.send', letter), refuses('bad_request'), 'one that isn’t right at all still says so');
});
test('one that couldn’t be kept is said, so they can send it again', async () => { const x = owner(); x.s.answers['letter.take'] = no('busy'); await assert.rejects(x.ask('contact.send', letter), refuses('busy')); });
test('it’s only written from our own page', async () => { const s = stage(); assert.equal(await codeOf(await s.go(requestFor('contact.send', { origin: 'https://evil.example', body: letter }))), 'not_allowed'); assert.equal((await s.go(requestFor('contact.send', { body: letter }))).status, 200); assert.deepEqual(s.names(), ['letter.take']); });
