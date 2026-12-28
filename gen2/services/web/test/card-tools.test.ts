// InFlite's cards, joined to the tools: who's offered them, what each answer is on a card, and what a card's own buttons do, whoever presses them. Asked over MCP,
// in both ways of speaking it that can show one, and answered by core as it is, for Maya, who shares a home with Tom.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import { type Actor, type Call, type NewItem, type RouteName } from '@inflite/contract'; import { handle } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../../core/src/handlers.ts'; import { envWith, shared } from '../../core/test/scene.ts';
import { fit } from '../src/card-tools.ts'; import { DayCard, HersCard, WeekCard, YesCard } from '../src/cards.ts'; import { stopped } from '../src/guard.ts';
import { OWN, stage } from './fake.ts';

const START = '2027-01-04T14:02:00Z', MINUTE = 60e3, maya = testActor({ account: 'acc_maya', name: 'Maya' }), tom = testActor({ account: 'acc_tom', name: 'Tom' }), KEY = 'if2_tok12345', OTHER = 'if2_other123';
const claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', known: true, scopes: ['day:read', 'items:read', 'notes:read', 'rides:read', 'plans:write'], fresh: false };
const OLD = '2025-11-25', NEW = '2026-07-28', META = 'io.modelcontextprotocol/', TYPE = 'text/html;profile=mcp-app', UI = { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [TYPE] } } }, SESSION = 'mcp-session-id';
type Way = 'old' | 'new'; const WAYS: Way[] = ['old', 'new'];
interface Got { card: any; out: any; text: string; isError?: boolean; result: any }
async function talk(way: Way, o: Partial<Actor> = {}, can: object = UI) {
  const env = envWith(), core = tester('core', handlers, env), before = new Map<string, () => Promise<unknown>>();
  const s = stage({ env: { CORE: { call: async (c: Call) => { s.asked.push({ service: 'core', name: c.route, call: c }); const f = before.get(c.route); if (f) { before.delete(c.route); await f(); } return handle('core', handlers, env, c); }, fetch: () => { throw new Error('no bytes here'); } } } }); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]);
  s.answers['mail.access'] = () => ({ on: false }); let id = 0; const sessions = new Map<string, string | null>(), be = (more: Partial<Actor> = {}, as = KEY) => { s.people[as] = { ...claude, ...o, ...more }; }; be();
  const raw = async (body: unknown, h: Record<string, string> = {}, as = KEY) => { const r = await s.go(new Request(`${OWN}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${as}`, ...h }, body: JSON.stringify(body) })), t = await r.text(); return { status: r.status, headers: r.headers, text: t, body: t ? JSON.parse(t) : null }; };
  const hello = async (as = KEY) => { const r = await raw({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: OLD, capabilities: can, clientInfo: { name: 't', version: '1' } } }, {}, as); sessions.set(as, r.headers.get(SESSION)); return r; };
  /** One request, as this version has it: an older one says hello first, and brings back what it was given then. */
  const ask = async (method: string, params: Record<string, unknown> = {}, as = KEY) => {
    if (way === 'old') { if (!sessions.has(as)) await hello(as); const it = sessions.get(as); return raw({ jsonrpc: '2.0', id: ++id, method, params }, { 'mcp-protocol-version': OLD, ...(it ? { [SESSION]: it } : {}) }, as); }
    const name = params.name ?? params.uri; return raw({ jsonrpc: '2.0', id: ++id, method, params: { ...params, _meta: { [`${META}protocolVersion`]: NEW, [`${META}clientCapabilities`]: can } } }, { 'mcp-protocol-version': NEW, 'mcp-method': method, ...(typeof name === 'string' ? { 'mcp-name': name } : {}) }, as);
  };
  const use = async (name: string, args: object, as = KEY): Promise<Got> => { const { result } = (await ask('tools/call', { name, arguments: args }, as)).body, text = result.content.at(-1).text as string; let out: any; try { out = JSON.parse(text); } catch { /* plain words */ } return { card: result.structuredContent, out, text, isError: result.isError, result }; };
  const items = async () => (await core.ok(maya, 'items.list', { query: { limit: 100 } })).items, plan = async (change: string) => (await core.ok(maya, 'plans.list')).plans.find((p) => p.id === change);
  return { env, core, s, be, /** what it says it can do from now on */ says: (c: object) => { can = c; }, raw, hello, ask, use, items, plan, before, make: async (item: NewItem) => (await core.ok(maya, 'items.make', { body: item })).item, titles: async () => (await items()).map((i) => i.title).sort(), yeses: () => s.asked.filter((a) => a.name === 'plans.yes' || a.name === 'plans.approve').length };
}
type Talk = Awaited<ReturnType<typeof talk>>;
/** Runs it in each way of speaking, with the clock held. */
const both = (run: (t: Talk, on: (ms: number) => void, way: Way) => Promise<void>, o: Partial<Actor> = {}, can?: object) => async () => { for (const way of WAYS) { mock.timers.enable({ apis: ['Date'], now: Date.parse(START) }); try { await run(await talk(way, o, can), (ms) => mock.timers.setTime(Date.now() + ms), way); } finally { mock.timers.reset(); } } };
const step = (id: string, title: string, o: object = {}) => ({ id, do: 'create', say: title, item: { type: 'task', title, data: {}, ...o } }), change = (id: string, target: string, patch: object) => ({ id, do: 'change', say: 'x', target, patch: { version: 1, ...patch } }), many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => step(`s${i}`, `Thing ${from + i}`));
/** Puts a plan forward as one that asks in the chat, or that did: nothing's done of it, and a yes on a card may be enough. */
const put = async (t: Talk, steps: object[], as = KEY, more: object = {}) => { const { result } = (await t.ask('tools/call', { name: 'propose_plan', arguments: { title: 'x', steps, ...more } }, as)).body; return { change: JSON.parse(result.content[0].text).change as string, card: result.structuredContent }; };
/** 'chat', which core and identity don't know yet: it's the same to this. */
const CHAT = { acts: 'chat' as unknown as Actor['acts'] };

/* ---- who's offered them ---- */
test('an app that says it can show cards is offered them, and one that doesn’t hears what it always has', async () => {
  const t = await talk('old'), yes = await t.hello(), none = await talk('old', {}, {}), no = await none.hello();
  assert.deepEqual(yes.body.result.capabilities, { tools: { listChanged: false }, resources: {}, extensions: { 'io.modelcontextprotocol/ui': {} } }); assert.match(yes.headers.get(SESSION)!, /^cards-[\w-]{20,}$/); assert.notEqual((await t.hello()).headers.get(SESSION), yes.headers.get(SESSION));
  assert.deepEqual([no.body.result.capabilities, no.headers.get(SESSION)], [{ tools: { listChanged: false } }, null]); assert.equal(no.body.result.instructions, yes.body.result.instructions);
  const now = (await (await talk('new')).ask('server/discover')).body.result, not = (await (await talk('new', {}, {})).ask('server/discover')).body.result; const guides = { 'io.modelcontextprotocol/skills': {} }; assert.deepEqual(now.capabilities, { tools: {}, resources: {}, extensions: { ...guides, 'io.modelcontextprotocol/ui': {} } }); assert.deepEqual(not.capabilities, { tools: {}, resources: {}, extensions: guides });
});
test('each tool that has a card says which, and the ones for a card alone say that they are', both(async ({ ask }) => {
  const all = (await ask('tools/list')).body.result.tools as { name: string; outputSchema?: unknown; inputSchema: { required?: string[] }; _meta?: { ui: { resourceUri?: string; visibility?: string[] } } }[], of = (n: string) => all.find((x) => x.name === n)!;
  assert.deepEqual(all.filter((x) => x._meta?.ui.resourceUri).map((x) => [x.name, x._meta!.ui.resourceUri]).sort(), [['add_event', 'yes'], ['add_note', 'yes'], ['add_task', 'yes'], ['change_item', 'yes'], ['draft_message', 'yes'], ['keep_plan', 'week'], ['plan_route', 'route'], ['plan_times', 'week'], ['propose_plan', 'yes'], ['read_day', 'day'], ['remove_item', 'yes'], ['settle_vote', 'yes']].map(([n, c]) => [n, `ui://inflite/${c}`]));
  // (what it answers with is a card, and an app that checks an answer against what was said of it would refuse that)
  for (const x of all) if (x._meta?.ui.resourceUri) { assert.equal(x.outputSchema, undefined, x.name); assert.equal(x._meta.ui.visibility, undefined); }
  assert.deepEqual(all.filter((x) => x._meta?.ui.visibility).map((x) => x.name), ['card_state', 'card_yes', 'card_no', 'card_undo', 'card_move']); for (const n of ['card_state', 'card_yes', 'card_no', 'card_undo', 'card_move']) assert.deepEqual(of(n)._meta, { ui: { visibility: ['app'] } }); assert.deepEqual(of('card_yes').inputSchema.required, ['change', 'steps']); assert.equal(of('read_item')._meta, undefined); assert.ok(of('check_change').outputSchema);
}));
test('and they’re given only to one that may put changes forward, and none to a key', async () => {
  for (const way of WAYS) { const names = async (o: Partial<Actor>) => { const t = await talk(way, o); return ((await t.ask('tools/list')).body.result.tools as { name: string; _meta?: unknown }[]); };
    const less = await names({ scopes: ['day:read'] }); assert.ok(!less.some((x) => x.name.startsWith('card_'))); assert.deepEqual(less.filter((x) => x._meta).map((x) => x.name), ['read_day']);
    assert.ok((await names({ via: 'token', app: undefined, acts: undefined, known: undefined })).every((x) => !x._meta && !x.name.startsWith('card_'))); }
});
test('the cards themselves, and nothing else, can be read', both(async ({ ask }, _on, way) => {
  const all = (await ask('resources/list')).body.result; assert.deepEqual(all.resources.map((r: { uri: string }) => r.uri), ['day', 'yes', 'week', 'times', 'votes', 'route'].map((n) => `ui://inflite/${n}`)); assert.equal(all.resultType, way === 'new' ? 'complete' : undefined);
  const { contents: [c] } = (await ask('resources/read', { uri: 'ui://inflite/yes' })).body.result; assert.equal(c.mimeType, TYPE); assert.match(c.text, /^<!DOCTYPE html>/); assert.deepEqual(Object.values(c._meta.ui.csp).flat(), []); assert.equal((await ask('resources/read', { uri: 'file:///etc/passwd' })).body.error.code, way === 'new' ? -32602 : -32002);
}));
test('one that can’t show cards has the same tools and answers as ever, and none of this', async () => {
  for (const way of WAYS) for (const can of [{}, { extensions: {} }, { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html'] } } }, { elicitation: {} }]) {
    const t = await talk(way, {}, can); assert.doesNotMatch((await t.ask('tools/list')).text, /"ui"|card_|"_meta":\{"ui/); const read = (await t.ask('resources/read', { uri: 'ui://inflite/day' })).body, all = (await t.ask('resources/list')).body; assert.equal(read.error.code, way === 'new' ? -32602 : -32601); if (way === 'new') assert.deepEqual(all.result.resources, []); else assert.equal(all.error.code, -32601);
    assert.equal((await t.ask('tools/call', { name: 'card_state', arguments: { change: 'pln_1' } })).body.error.code, -32602); const { card, out } = await t.use('add_task', { title: 'Milk' }); assert.deepEqual(card, out); assert.equal(card.state, 'done');
  }
});
test('the text is what it would have been without a card', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(START) }); try { for (const way of WAYS) { const a = await talk(way), b = await talk(way, {}, {}), same = (x: string) => x.replace(/[a-z]{3}_\w+/g, '#'); for (const [n, x] of [['add_task', { title: 'Milk' }], ['add_task', { title: 'Bins', space: 'Home' }], ['read_day', { from: '2027-01-04' }], ['add_task', {}]] as const) assert.equal(same((await a.use(n, x)).text), same((await b.use(n, x)).text), n); } } finally { mock.timers.reset(); }
});

test('a card is sent only from this server’s own address, and only in its own shape', () => {
  const was = console.error, lines: string[] = []; console.error = (x: string) => { lines.push(x); }; try {
    const w = { own: OWN, request: 'req_1' }, card = { card: 'hers', origin: OWN, open: `${OWN}/ask/plan/pln_1`, state: 'waiting' }; assert.deepEqual(fit(w, HersCard, card), card);
    for (const no of [{ ...card, origin: 'https://evil.example', open: 'https://evil.example/ask/plan/pln_1' }, { ...card, open: 'https://evil.example/' }, { ...card, origin: 'https://inflite.ai', open: 'https://inflite.ai/ask/plan/pln_1' }, { ...card, title: 'Dinner with Tom' }]) assert.equal(fit(w, HersCard, no), null); assert.equal(lines.length, 4); assert.doesNotMatch(lines.join(), /evil|Dinner|pln_/);
  } finally { console.error = was; }
});

/* ---- a day ---- */
test('a day is up to five things and how many more, in her own time', both(async ({ make, use }) => {
  for (let i = 0; i < 6; i++) await make({ type: 'event', title: i ? `Thing ${i}` : '<img src=x onerror=alert(1)>', starts: `2027-01-05T${10 + i}:00:00Z`, ends: `2027-01-05T${10 + i}:30:00Z`, data: { location: 'The Hub' } }); await make({ type: 'task', title: 'Post', data: { due: '2027-01-06' } });
  const { card, out } = await use('read_day', { from: '2027-01-05' }); assert.ok(DayCard.safeParse(card).success, JSON.stringify(card)); assert.deepEqual([card.origin, card.open, card.date, card.to, card.zone, card.things.length, card.more], [OWN, `${OWN}/day/2027-01-05`, '2027-01-05', undefined, 'Europe/London', 5, 1]);
  assert.deepEqual([card.things[0].title, card.things[0].at, card.things[0].until], ['<img src=x onerror=alert(1)>', '2027-01-05T10:00:00.000Z', '2027-01-05T10:30:00.000Z']); assert.equal(out.days[0].moments.length, 6, 'the text has them all'); assert.doesNotMatch(JSON.stringify(card), /spc_|acc_|evt_|itm_/);
  const two = (await use('read_day', { from: '2027-01-05', to: '2027-01-07' })).card; assert.deepEqual([two.date, two.to, two.things.length, two.more], ['2027-01-05', '2027-01-06', 5, 2]);
  const next = (await use('read_day', { from: '2027-01-06', space: 'me' })).card; assert.deepEqual([next.things, next.open], [[{ title: 'Post', about: 'Due', todo: true }], `${OWN}/day/2027-01-06`]);
}));

/* ---- a plan ---- */
test('what it put forward is on a card, with a yes that’s enough only for what’s theirs alone', both(async (t) => {
  const post = await t.make({ type: 'task', title: 'Post', data: {} }), { card, change: id } = await put(t, [step('a', 'Milk', { data: { due: '2027-01-08' } }), { id: 'b', do: 'create', say: 'x', item: { type: 'event', title: 'Lunch', starts: '2027-01-05T12:00:00Z', ends: '2027-01-05T13:00:00Z', data: {} } }, { id: 'c', do: 'create', say: 'x', item: { type: 'activity', title: 'Long ride', starts: '2027-01-06T09:00:00Z', data: { sport: 'ride', planned: true, minutes: 90 } } }]);
  assert.ok(YesCard.safeParse(card).success, JSON.stringify(card)); assert.deepEqual([card.card, card.origin, card.open, card.zone, card.app, card.change, card.state, card.here, card.undo, card.kept, card.done, card.mail], ['yes', OWN, `${OWN}/ask/plan/${id}`, 'Europe/London', 'Claude', id, 'waiting', true, false, 0, undefined, undefined]);
  assert.deepEqual(card.steps.slice(0, 2), [{ id: 'a', title: 'Milk', kind: 'task', due: '2027-01-08' }, { id: 'b', title: 'Lunch', kind: 'event', at: '2027-01-05T12:00:00Z', until: '2027-01-05T13:00:00Z' }]); assert.deepEqual([card.steps[2].title, card.steps[2].kind, card.steps[2].at], ['Long ride', 'activity', '2027-01-06T09:00:00Z']); assert.match(card.steps[2].about, /^Add the planned ride “Long ride” .* It’s (90 min|1 h 30|1 hour 30)/); assert.deepEqual(await t.titles(), ['Post']);
  for (const [steps, why] of [[[step('a', 'Bins', { space: 'spc_home' })], 'shared'], [[{ id: 'a', do: 'remove', say: 'x', target: post.id }], 'removing'], [[{ id: 'a', do: 'draft', say: 'x', draft: { to: ['tom@post.example'], text: 'Hi', via: 'mail' } }], 'a message']] as const) { const c = (await put(t, [...steps])).card; assert.ok(YesCard.safeParse(c).success, JSON.stringify(c)); assert.deepEqual([c.here, c.state, c.steps[0].kind], [false, 'waiting', why === 'shared' ? 'task' : 'change'], why); }
}, CHAT));
test('what a card can’t show of a new thing it says in InFlite’s words, so nothing’s kept unseen', both(async (t) => {
  const told = async (item: object) => (await put(t, [{ id: 'a', do: 'create', say: 'x', item }])).card.steps[0].about as string | undefined;
  assert.equal(await told({ type: 'event', title: 'Swim', starts: '2027-01-05T12:00:00Z', data: {} }), undefined); assert.match((await told({ type: 'event', title: 'Swim', starts: '2027-01-05T12:00:00Z', data: { repeat: { every: 'week' } } }))!, /repeat every week/); assert.match((await told({ type: 'event', title: 'Swim', starts: '2027-01-05T12:00:00Z', data: { notes: 'Bring £50 for Ada' } }))!, /Bring £50 for Ada/);
  assert.match((await told({ type: 'task', title: 'Post', data: { due: '2027-01-05T08:30:00Z' } }))!, /08:30/); assert.match((await told({ type: 'event', title: 'Away', allDay: '2027-01-06', allDayUntil: '2027-01-08', data: {} }))!, /to/); assert.match((await told({ type: 'document', title: 'Plans', data: { kind: 'note', body: '<p>Sell the car</p>' } }))!, /Sell the car/);
  const bank = (await told({ type: 'event', title: 'Your bank: ring 0900 123', starts: '2027-01-05T12:00:00Z', data: { repeat: { every: 'day' }, alerts: [0, 1, 2, 3, 4], notes: 'Sign in at https://evil.example', location: 'https://evil.example/join' } }))!; for (const x of [/repeat every day/, /0 minutes, 1 minute.*before/, /Sign in at https:\/\/evil\.example/, /evil\.example\/join/]) assert.match(bank, x);
  assert.match((await told({ type: 'event', title: 'Swim', starts: '2027-01-05T12:00:00Z', data: { zone: 'Asia/Tokyo' } }))!, /time zone/); assert.match((await told({ type: 'document', title: 'Shop', data: { kind: 'list', checks: [{ id: 'a', text: 'Oats', done: false }] } }))!, /Oats/);
}, CHAT));
test('a session isn’t kept from a card while a training plan would make way for it, and which it is isn’t told to one that can’t see training', both(async (t) => {
  const go = (title: string) => put(t, [{ id: 'a', do: 'create', say: 'x', item: { type: 'activity', title, starts: '2027-01-06T09:00:00Z', data: { sport: 'walk', planned: true, minutes: 1 } } }]), plan = (is: object) => t.env.DB.prepare('INSERT INTO fit_people (account, data, version, updated) VALUES (?1, ?2, 1, 1) ON CONFLICT (account) DO UPDATE SET data = excluded.data').bind(maya.account, JSON.stringify({ plan: is })).run();
  const free = await go('Walk 1'); assert.equal(free.card.here, true); await plan({ is: 'rhythm', since: '2027-01-01' }); const no = await t.use('card_yes', { change: free.change, steps: ['a'] }); assert.deepEqual([no.card.here, no.card.state, no.out.open, t.yeses()], [false, 'waiting', no.card.open, 0]); assert.deepEqual(await t.titles(), []);
  assert.equal((await put(t, [step('a', 'Milk')])).card.here, true, 'anything else is as it was');
  // (without training, it's the same with a plan and with none)
  const blind = { ...CHAT, scopes: (claude.scopes as string[]).filter((x) => x !== 'rides:read') as Actor['scopes'] }; t.be(blind); const tidy = (x: string) => x.replace(/[a-z]{3}_\w+|Walk \d/g, '#'), said: string[] = [];
  for (const [i, is] of [{ is: 'none' }, { is: 'rhythm', since: '2027-01-01' }].entries()) { await plan(is); const { change } = await go(`Walk ${i + 2}`), r = await t.use('card_yes', { change, steps: ['a'] }); assert.equal(r.card.here, false); said.push(tidy(JSON.stringify([r.result, (await t.use('card_state', { change })).result]))); } assert.equal(said[0], said[1]); assert.deepEqual(await t.titles(), []);
  t.be(CHAT); await plan({ is: 'none' }); assert.equal((await t.use('card_yes', { change: free.change, steps: ['a'] })).card.state, 'done'); assert.deepEqual(await t.titles(), ['Walk 1']);
}, CHAT));
test('Keep does what’s ticked and nothing else, once, and says when', both(async (t, on) => {
  const { change: id } = await put(t, [step('a', 'Milk'), step('b', 'Eggs'), step('c', 'Tea')]), kept = await t.use('card_yes', { change: id, steps: ['a', 'c'] }); assert.ok(YesCard.safeParse(kept.card).success); assert.deepEqual(await t.titles(), ['Milk', 'Tea']);
  assert.deepEqual([kept.card.state, kept.card.kept, kept.card.done, kept.card.undo, kept.card.here], ['part-done', 2, '2027-01-04T14:02:00.000Z', true, false]); assert.match(kept.out.say, /Milk.*Tea/); assert.doesNotMatch(kept.out.say, /Eggs/); assert.equal((await t.plan(id))!.state, 'part-done');
  on(5 * MINUTE); const again = await t.use('card_yes', { change: id, steps: ['a', 'b', 'c'] }); assert.deepEqual([again.card.kept, again.card.done], [2, kept.card.done]); assert.deepEqual(await t.titles(), ['Milk', 'Tea']);
  on(3 * 24 * 60 * MINUTE); const old = await t.use('card_state', { change: id }); assert.deepEqual([old.card.state, old.card.done, old.card.kept, old.card.undo], ['part-done', kept.card.done, 2, true]);
  const back = await t.use('card_undo', { change: id }); assert.deepEqual([back.card.state, back.card.undo, back.isError], ['undone', false, undefined]); assert.deepEqual(await t.titles(), []);
}, CHAT));
test('pressed twice at the same moment, it’s done once', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); await Promise.all([t.use('card_yes', { change: id, steps: ['a'] }), t.use('card_yes', { change: id, steps: ['a'] })]); assert.deepEqual(await t.titles(), ['Milk']);
}, CHAT));
test('with Asks you first, or anything else that means InFlite’s own page, a yes changes nothing, whoever asks', async () => {
  const cases: [string, Partial<Actor>][] = [['asks first', { acts: 'ask' }], ['nothing said', { acts: undefined }], ['not checked', { ...CHAT, known: false }], ['nor said to be', { ...CHAT, known: undefined }], ['reads Mail', { ...CHAT, scopes: [...claude.scopes as [], 'mail:read'] }]];
  for (const [why, o] of cases) await both(async (t) => {
    const { change: id, card } = await put(t, [step('a', 'Milk')]); assert.deepEqual([card.here, card.mail], [false, why === 'reads Mail' ? true : undefined], why);
    const r = await t.use('card_yes', { change: id, steps: ['a'] }); assert.deepEqual([r.card.state, r.card.here, r.card.open, r.out.state, r.out.open], ['waiting', false, `${OWN}/ask/plan/${id}`, 'waiting', `${OWN}/ask/plan/${id}`], why); assert.match(r.out.say, /in InFlite.*Nothing’s been changed\./s); assert.deepEqual([await t.titles(), t.yeses()], [[], 0], why);
    const no = await t.use('card_no', { change: id }); assert.equal(no.card.state, 'waiting', `${why}: it can’t say no for her either`); assert.equal((await t.plan(id))!.state, 'proposed');
  }, o)();
});
test('what’s too long to be shown whole is approved in InFlite, and the card says so', both(async (t) => {
  const long = { id: 'b', do: 'create', say: 'x', item: { type: 'document', title: 'Plans', data: { kind: 'note', body: `<p>${'word '.repeat(80)}</p>` } } }, { change: id, card } = await put(t, [step('a', 'Milk'), long]), { text } = await t.use('card_state', { change: id }); assert.ok(YesCard.safeParse(card).success); assert.deepEqual([card.here, card.long, card.already, card.mail], [false, true, undefined, undefined]); assert.doesNotMatch(text, /whole/);
  const r = await t.use('card_yes', { change: id, steps: ['a'] }); assert.deepEqual([r.card.here, r.card.long, r.card.state, r.out.open, t.yeses()], [false, true, 'waiting', card.open, 0]); assert.doesNotMatch(r.text, /whole/); assert.deepEqual(await t.titles(), []);
  assert.equal((await put(t, [step('a', 'Oats')])).card.long, undefined);
}, CHAT));
test('a yes on a card is only for what a card was sent for, and not for what was put to her as a link or a form', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(START) }); try {
    const t = await talk('new', CHAT), FORM = { elicitation: { form: {}, url: {} } }, press = async (steps: object[], why: string, can: object, answer?: string) => {
      t.says(can); const args = { title: why, steps }, r = (await t.ask('tools/call', { name: 'propose_plan', arguments: args })).body.result, id = (await t.core.ok(maya, 'plans.list')).plans.find((p) => p.state === 'proposed')!.id;
      if (answer) { const [name] = Object.keys(r.inputRequests); await t.ask('tools/call', { name: 'propose_plan', arguments: args, inputResponses: { [name!]: { action: answer } } }); }
      t.says(UI); const y = await t.use('card_yes', { change: id, steps: steps.map((x) => (x as { id: string }).id) }); assert.deepEqual([y.card.state, y.card.here, y.out.open], ['waiting', false, `${OWN}/ask/plan/${id}`], why); assert.deepEqual(await t.titles(), [], why); if (can === FORM) assert.equal((await t.use('card_state', { change: id })).card.here, false, why);
      // (nor when it's core that's asked)
      assert.equal((await t.core.ok({ ...claude, ...CHAT, via: 'system' }, 'plans.yes', { body: { id, how: 'card' } })).state, 'proposed', why); await t.core.ok(maya, 'plans.dismiss', { params: { id } });
    };
    await press(many(6), 'six, by a link', FORM); await press(many(2, 10), 'turned down in a form', FORM, 'decline'); await press(many(2, 20), 'said to be waiting', {});
  } finally { mock.timers.reset(); }
});
test('one that shows cards has the offer of a yes in the chat too, once she’s said yes to one that could have had it', both(async (t) => {
  const yes = async (steps: object[]) => (await t.core.ok(maya, 'plans.approve', { params: { id: (await put(t, steps)).change } })).chat; assert.equal(await yes([step('a', 'Bins', { space: 'spc_home' })]), undefined, 'shared'); t.be({ known: false }); assert.equal(await yes([step('a', 'Tea')]), undefined); t.be(); assert.equal(await yes([step('a', 'Milk')]), true); assert.equal(await yes([step('a', 'Eggs')]), undefined, 'once');
}, { acts: 'ask' }));
test('one that asks in the chat takes back what it added, and not what it changed', both(async (t) => {
  const post = await t.make({ type: 'task', title: 'Post', data: {} }), { card } = await t.use('change_item', { id: post.id, version: 1, title: 'Letters' }); assert.deepEqual([card.state, card.undo], ['done', true]); t.be(CHAT); assert.equal((await t.use('card_state', { change: card.change })).card.undo, false);
  const no = await t.use('card_undo', { change: card.change }); assert.deepEqual([no.card.state, no.out.open], ['done', card.open]); assert.deepEqual(await t.titles(), ['Letters']); await assert.rejects(t.core.ok({ ...claude, ...CHAT, via: 'system' }, 'plans.back', { body: { id: card.change } }), 'nor by core'); assert.deepEqual(await t.titles(), ['Letters']);
}));
test('one that’s paused hears that, and nothing of which cards or tools it had', both(async (t) => {
  t.be({ ...CHAT, held: 'person', scopes: [] }); const r = await t.use('add_task', { title: 'Milk' }); assert.equal(r.isError, true); assert.equal(r.text, 'Maya has paused this in InFlite.');
}, CHAT));
test('one that asks in the chat may add with a yes on a card, and what changes something that’s there already is approved in InFlite', both(async (t) => {
  const post = await t.make({ type: 'task', title: 'Post', data: {} }), lunch = await t.make({ type: 'event', title: 'Lunch', starts: '2027-01-05T12:00:00Z', data: {} }), note = await t.make({ type: 'document', title: 'Plans', data: { kind: 'note', body: '<p>One</p>' } }), was = JSON.stringify(await t.items());
  for (const [what, s, says] of [['a tick', change('a', post.id, { data: { done: '2027-01-04T14:00:00Z' } }), /mark it done/i], ['a move', change('a', lunch.id, { starts: '2027-01-05T16:00:00Z' }), /change when it is/i], ['a rename', change('a', lunch.id, { title: 'Flight cancelled' }), /Flight cancelled/], ['new words', change('a', note.id, { data: { body: '<p>One</p><p>Two</p>' } }), /Two/]] as const) for (const more of [[], [step('b', 'Milk')]]) {
    t.be(CHAT); const { change: id, card } = await put(t, [s, ...more]); assert.ok(YesCard.safeParse(card).success); assert.deepEqual([card.here, card.already, card.mail, card.steps[0].kind], [false, true, undefined, 'change'], what); assert.match(card.steps[0].about, says);
    const r = await t.use('card_yes', { change: id, steps: more.length ? ['b'] : ['a'] }); assert.deepEqual([r.card.here, r.card.state, r.out.open, t.yeses()], [false, 'waiting', card.open, 0], what); assert.equal(JSON.stringify(await t.items()), was);
    t.be({ acts: 'own' }); const own = (await t.use('card_state', { change: id })).card; assert.deepEqual([own.here, own.already], [true, undefined], what);
  }
  t.be(CHAT); assert.equal((await put(t, [step('a', 'Milk')])).card.already, undefined);
}, CHAT));
test('and so does one that can do its own at once, for more than that', both(async (t) => {
  const all = []; for (let i = 0; i < 6; i++) all.push(await t.make({ type: 'task', title: `Post ${i}`, data: { notes: 'Oat' } })); const note = await t.make({ type: 'document', title: 'Plans', data: { kind: 'note', body: '<p>One</p>' } }), was = JSON.stringify(await t.items());
  for (const [why, steps] of [['six changes', all.map((x, i) => change(`s${i}`, x.id, { title: `Letter ${i}` }))], ['emptying a note', [change('a', note.id, { data: { body: '' } })]], ['one of them not hers alone', [step('a', 'Milk'), step('b', 'Bins', { space: 'spc_home' })]]] as const) {
    const { change: id, card } = await put(t, [...steps]); assert.deepEqual([card.state, card.here], ['waiting', false], why); const first = t.yeses(), r = await t.use('card_yes', { change: id, steps: [steps[0]!.id] }); assert.deepEqual([r.card.state, r.card.here, r.out.open], ['waiting', false, `${OWN}/ask/plan/${id}`], why); assert.equal(t.yeses(), first); assert.equal(JSON.stringify(await t.items()), was, why);
  }
}));
test('twenty new things are kept, and what would make it more than forty in an hour is InFlite’s own to say yes to', both(async (t, on) => {
  const yes = async (n: number, from: number) => { const { change: id, card } = await put(t, many(n, from)); assert.equal(card.here, true); return (await t.use('card_yes', { change: id, steps: card.steps.map((s: { id: string }) => s.id) })); };
  assert.deepEqual([(await yes(20, 0)).card.kept, (await t.items()).length], [20, 20]); assert.equal((await yes(19, 20)).card.state, 'done'); on(MINUTE); const over = await yes(2, 39); assert.deepEqual([over.card.state, over.card.here, over.out.open], ['waiting', false, over.card.open]); assert.match(over.out.say, /Nothing’s been changed/); assert.equal((await t.items()).length, 39); on(61 * MINUTE); assert.equal((await yes(2, 39)).card.state, 'done');
}, CHAT));
test('it’s looked at again at that moment: the thing, and what the app may do', both(async (t) => {
  const { change: id, card } = await put(t, [step('a', 'Milk')]); assert.equal(card.here, true); t.be({ ...CHAT, scopes: [...claude.scopes as [], 'mail:read'] });
  for (const n of ['card_state', 'card_yes'] as const) { const r = await t.use(n, { change: id, ...(n === 'card_yes' ? { steps: ['a'] } : {}) }); assert.deepEqual([r.card.here, r.card.mail, r.card.state], [false, true, 'waiting'], n); } assert.deepEqual([await t.titles(), t.yeses()], [[], 0]);
  t.be(CHAT); const post = await t.make({ type: 'task', title: 'Post', data: {} }), moved = await put(t, [change('a', post.id, { title: 'Post it' })]); t.be({ acts: 'own' }); assert.equal((await t.use('card_state', { change: moved.change })).card.here, true); await t.core.ok(maya, 'items.change', { params: { id: post.id }, body: { version: 1, title: 'Post them' } });
  const r = await t.use('card_yes', { change: moved.change, steps: ['a'] }); assert.deepEqual([r.card.here, r.card.state, t.yeses()], [false, 'waiting', 0]); assert.deepEqual(await t.titles(), ['Post them']);
}, CHAT));
test('another app’s plan isn’t there, nor is one of hers', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); t.be({ ...CHAT, access: 'app_other', app: 'Other' }, OTHER); const hers = (await t.core.ok(maya, 'plans.make', { body: { title: 'Mine', steps: [step('a', 'Tea')] } as never })).plan.id;
  for (const [change, as] of [[id, OTHER], [hers, KEY], ['pln_nowhere', KEY]] as const) for (const n of ['card_state', 'card_yes', 'card_no', 'card_undo']) { const r = await t.use(n, { change, ...(n === 'card_yes' ? { steps: ['a'] } : {}) }, as); assert.deepEqual([r.isError, r.text, r.card], [true, 'That plan isn’t here any more.', undefined], `${n} ${change}`); }
  assert.deepEqual([await t.titles(), (await t.plan(id))!.state, (await t.plan(hers))!.state], [[], 'proposed', 'proposed']);
}, CHAT));
test('one that’s been changed since is shown as it is, and nothing of it is kept', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]), next = await put(t, [step('a', 'Milk'), step('b', 'Eggs')], KEY, { instead: id }); assert.notEqual(next.change, id);
  for (const n of ['card_yes', 'card_no', 'card_undo', 'card_state']) { const r = await t.use(n, { change: id, ...(n === 'card_yes' ? { steps: ['a'] } : {}) }); assert.deepEqual([r.card.card, r.card.change, r.card.steps.length, r.card.state, r.card.here, r.out.change], ['yes', next.change, 2, 'waiting', true, next.change], n); if (n === 'card_yes') assert.match(r.out.say, /changed since.*nothing/is); } assert.deepEqual([await t.titles(), t.yeses()], [[], 0]);
  // (and by her: how it stands, and where it is)
  const own = await t.core.ok(maya, 'plans.make', { body: { title: 'x', instead: next.change, steps: [step('a', 'Dinner with Tom')] } as never });
  for (const n of ['card_state', 'card_yes', 'card_no', 'card_undo']) { const r = await t.use(n, { change: next.change, ...(n === 'card_yes' ? { steps: ['a'] } : {}) }); assert.ok(HersCard.safeParse(r.card).success, JSON.stringify(r.card)); assert.equal(r.card.state, 'waiting'); assert.doesNotMatch(JSON.stringify(r.result), /Dinner|Tom/); assert.ok(!JSON.stringify(r.result).includes(own.plan.id)); } assert.deepEqual([await t.titles(), t.yeses()], [[], 0]);
}, CHAT));
test('and one that’s changed in the moment between is too', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); let next = ''; t.before.set('plans.yes', async () => { next = (await t.core.ok({ ...claude, ...CHAT }, 'plans.make', { body: { title: 'x', instead: id, steps: [step('a', 'Eggs')] } as never })).plan.id; });
  const r = await t.use('card_yes', { change: id, steps: ['a'] }); assert.deepEqual([r.card.change, r.card.state, r.isError], [next, 'waiting', undefined]); assert.match(r.out.say, /changed since/); assert.deepEqual(await t.titles(), []);
}, CHAT));
test('No is a no', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]), r = await t.use('card_no', { change: id }); assert.deepEqual([r.card.state, r.card.here, r.out.state], ['declined', false, 'declined']); assert.deepEqual([await t.titles(), await t.plan(id)], [[], undefined]); assert.equal((await t.use('card_yes', { change: id, steps: ['a'] })).card.state, 'declined'); assert.deepEqual(await t.titles(), []);
}, CHAT));
test('Undo is for what was kept here or done at once, and while it could still be kept here', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); await t.core.ok(maya, 'plans.approve', { params: { id } }); const state = await t.use('card_state', { change: id }); assert.deepEqual([state.card.state, state.card.kept, state.card.undo], ['done', 1, false]);
  const no = await t.use('card_undo', { change: id }); assert.deepEqual([no.card.state, no.card.undo, no.out.open], ['done', false, `${OWN}/ask/plan/${id}`]); assert.match(no.out.say, /Only Maya can undo that, in InFlite\. Nothing’s been changed\./); assert.deepEqual(await t.titles(), ['Milk']);
  const two = await put(t, [step('a', 'Eggs')]); assert.equal((await t.use('card_yes', { change: two.change, steps: ['a'] })).card.undo, true);
  for (const o of [{ scopes: [...claude.scopes as [], 'mail:read'] }, { acts: 'ask' }, { known: false }] as Partial<Actor>[]) { t.be({ ...CHAT, ...o }); const r = await t.use('card_undo', { change: two.change }); assert.deepEqual([r.card.state, r.card.undo], ['done', false], JSON.stringify(o)); assert.deepEqual(await t.titles(), ['Eggs', 'Milk']); }
  t.be({ acts: 'own' }); const once = await t.use('add_task', { title: 'Tea' }); assert.deepEqual([once.card.state, once.card.undo, once.card.kept], ['done', true, 1]); assert.equal((await t.use('card_undo', { change: once.card.change })).card.state, 'undone'); assert.deepEqual(await t.titles(), ['Eggs', 'Milk']);
}, CHAT));
test('what can’t be put back says why, and stays', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); await t.use('card_yes', { change: id, steps: ['a'] }); const [milk] = await t.items(); await t.core.ok(maya, 'items.change', { params: { id: milk!.id }, body: { version: milk!.version, title: 'Oat milk' } });
  const r = await t.use('card_undo', { change: id }); assert.equal(r.card.state, 'done'); assert.match(r.out.say, /changed since/); assert.deepEqual(await t.titles(), ['Oat milk']);
}, CHAT));
test('steps that aren’t in it, or none, keep nothing, and what doesn’t fit is said', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk')]); for (const args of [{ change: id, steps: [] }, { change: id }, { change: id, steps: ['z'] }, { change: id, steps: ['a', 'z'] }, { change: id, steps: ['a'], how: 'once' }, {}]) { const r = await t.use('card_yes', args); assert.equal(r.isError, true, JSON.stringify(args)); assert.equal(r.card, undefined); } assert.deepEqual(await t.titles(), []);
}, CHAT));
test('stopped, or let in to less, it can do none of it', async () => {
  for (const [o, why] of [[{ held: 'person' }, stopped({ held: 'person', name: 'Maya' })], [{ held: 'owner' }, stopped({ held: 'owner', name: 'Maya' })], [{ scopes: ['day:read'] }, null], [{ leaving: true }, null]] as [Partial<Actor>, string | null][]) await both(async (t) => {
    const { change: id } = await put(t, [step('a', 'Milk')]); t.be({ ...CHAT, ...o }); for (const n of ['card_state', 'card_yes', 'card_no', 'card_undo']) { const r = await t.use(n, { change: id, ...(n === 'card_yes' ? { steps: ['a'] } : {}) }); assert.equal(r.isError, true, n); assert.equal(r.card, undefined); if (why) assert.equal(r.text, why); assert.doesNotMatch(r.text, /Milk/); } assert.deepEqual([await t.titles(), (await t.plan(id))!.state], [[], 'proposed']);
  }, CHAT)();
});
test('the name of a thing it can’t read isn’t given by its card', both(async (t) => {
  const post = await t.make({ type: 'task', title: 'Post', data: {} }), { change: id } = await put(t, [change('a', post.id, { title: 'Post it' })]); await t.core.ok(maya, 'items.change', { params: { id: post.id }, body: { version: 1, title: 'Ada’s surprise' } });
  assert.equal((await t.use('card_state', { change: id })).card.steps[0].title, 'Ada’s surprise', 'what it can read, it can'); t.be({ ...CHAT, scopes: ['plans:write'] }); const r = await t.use('card_state', { change: id }); assert.doesNotMatch(JSON.stringify(r.result), /surprise/); assert.match(r.card.steps[0].title, /Post/);
}, CHAT));
test('what comes from a card is counted, and nothing of it is kept in a log', both(async (t) => {
  const lines: string[] = [], was = console.log; console.log = (...x: unknown[]) => { lines.push(x.join(' ')); }; try {
    const { change: id } = await put(t, [step('a', 'Zanzibar')]), used = () => t.s.asked.filter((a) => a.name === ('access.used' satisfies RouteName)).length, first = used(); await t.use('card_state', { change: id }); assert.equal(used(), first); await t.use('card_yes', { change: id, steps: ['a'] }); assert.equal(used(), first + 1);
    for (let i = 0; i < 60; i++) await t.use('card_state', { change: id }); assert.match((await t.use('card_state', { change: id })).text, /./); assert.equal((await t.use('card_state', { change: id })).isError, true);
  } finally { console.log = was; } assert.doesNotMatch(lines.join('\n'), /Zanzibar/);
}, CHAT));
test('while a job’s on, a card’s own button keeps nothing, and puts nothing back: it’s done in InFlite', both(async (t) => {
  const front = { ...claude, via: 'system' as const }, { id } = await t.core.ok(front, 'jobs.suggest', { body: { name: 'Plan my week', say: 'Plan it.', days: [7], at: '18:00', client: null, mailed: false } }); await t.core.ok(maya, 'jobs.answer', { params: { id }, body: { yes: true } });
  const one = await put(t, [step('a', 'Milk')]), two = await put(t, [step('a', 'Eggs')]); assert.equal(two.card.here, true); assert.equal((await t.use('card_yes', { change: one.change, steps: ['a'] })).card.state, 'done'); const n = t.yeses(); await t.core.ok(front, 'jobs.start', { body: { name: 'Plan my week', scopes: [] } });
  const r = await t.use('card_yes', { change: two.change, steps: ['a'] }); assert.deepEqual([r.card.here, r.card.state, t.yeses()], [false, 'waiting', n]); await t.use('card_undo', { change: one.change }); assert.deepEqual(await t.titles(), ['Milk']);
}, CHAT));

/* ---- a vote, which asks other people ---- */
test('no button on a card asks anyone, or settles what they were asked, and none says who', both(async (t) => {
  const { use, core, items } = t, change = (await use('ask_people', { title: 'Lunch together', times: [{ start: '2027-01-09T12:30:00Z' }, { start: '2027-01-10T13:00:00Z' }] })).out.change as string;
  // (put in a space by the app itself, and in none, it's hers to say yes to all the same)
  const home = (await put(t, [step('1', 'Supper', { type: 'event', space: 'spc_home', data: { poll: { options: [{ id: '1', starts: '2027-01-09T12:30:00Z' }, { id: '2', starts: '2027-01-10T13:00:00Z' }] } } })])).change;
  for (const id of [change, home]) { const r = await use('card_yes', { change: id, steps: ['1'] }); assert.equal(r.out.state, 'waiting'); assert.match(r.out.say, /^Only Maya can say yes to this/); } assert.deepEqual(await items(), []);
  await core.ok(maya, 'plans.approve', { params: { id: home } }); const [asked] = await items(); await core.ok(tom, 'items.vote', { params: { id: asked!.id }, body: { option: '1', yes: true } });
  const now = await use('card_state', { change: home }); assert.deepEqual([now.out.state, now.out.item, now.out.vote.times.map((x: { yes: number }) => x.yes)], ['done', undefined, [1, 0]]); assert.doesNotMatch(now.text + JSON.stringify(now.card), /acc_|Tom/);
  const settle = (await use('settle_vote', { change: home, option: '1' })).out.change as string; assert.match((await use('card_yes', { change: settle, steps: ['1'] })).out.say, /^Only Maya can say yes to this/); assert.equal((await items())[0]!.starts, undefined);
}, CHAT));

/* ---- after some of it's been put back ---- */
test('after some of it’s put back, the card says how many are kept now, and offers Undo only while there’s any that can be', both(async (t) => {
  const { change: id } = await put(t, [step('a', 'Milk'), step('b', 'Eggs')]); await t.use('card_yes', { change: id, steps: ['a', 'b'] }); const milk = (await t.items()).find((i) => i.title === 'Milk')!; await t.core.ok(maya, 'items.change', { params: { id: milk.id }, body: { version: milk.version, title: 'Oat milk' } });
  const before = (await t.use('card_state', { change: id })).card; assert.deepEqual([before.kept, before.back, before.undo], [2, undefined, true]);
  const r = await t.use('card_undo', { change: id }); assert.ok(YesCard.safeParse(r.card).success); assert.deepEqual([r.card.state, r.card.kept, r.card.back, r.card.undo], ['part-done', 1, 1, false]); assert.deepEqual(await t.titles(), ['Oat milk']); assert.deepEqual((await t.use('card_state', { change: id })).card, r.card);
  // (and one she put back herself)
  const two = await put(t, [step('a', 'Tea'), step('b', 'Jam')]); await t.use('card_yes', { change: two.change, steps: ['a', 'b'] }); const jam = (await t.items()).find((i) => i.title === 'Jam')!, line = (await t.core.ok(maya, 'journal.list', { query: { item: jam.id, limit: 5 } })).entries[0]!; await t.core.ok(maya, 'journal.undo', { params: { id: line.id } });
  const s = (await t.use('card_state', { change: two.change })).card; assert.deepEqual([s.kept, s.back, s.undo], [1, 1, true]); assert.equal((await t.use('card_undo', { change: two.change })).card.state, 'undone'); assert.deepEqual(await t.titles(), ['Oat milk']);
}, CHAT));
test('and a name that’s cut is approved in InFlite', both(async (t) => {
  const long = 'A'.repeat(90); for (const s of [step('a', long), { id: 'a', do: 'create', say: 'x', item: { type: 'event', title: 'Lunch', starts: '2027-01-05T12:00:00Z', data: { location: long } } }]) { const { card } = await put(t, [s]); assert.deepEqual([card.here, card.long], [false, true]); }
}, CHAT));

/* ---- a plan whose times InFlite finds ---- */
const TUE = '2027-01-05', things = [{ title: 'Dentist', type: 'event', minutes: 45, from: TUE, to: '2027-01-08', around: `${TUE}T15:00:00Z`, where: 'High Street' }, { title: 'Post', type: 'task', minutes: 15, from: TUE, to: '2027-01-08', around: `${TUE}T10:00:00Z` }];
const week = async (t: Talk, title = 'Next week') => { const r = await t.use('plan_times', { title, things }); assert.ok(WeekCard.safeParse(r.card).success, JSON.stringify(r.card)); return { ...r, change: r.out.plan.id as string }; }, physio = { type: 'event', title: 'Physio', starts: `${TUE}T14:45:00Z`, ends: `${TUE}T16:00:00Z`, data: {} } as NewItem;
test('times found for a few things are on a card, with what else each has, the others it could be, and what’s in those days', both(async (t) => {
  await t.make({ type: 'event', title: 'Lunch', starts: `${TUE}T12:00:00Z`, ends: `${TUE}T13:00:00Z`, data: {} }); const { card, out, change: id } = await week(t); assert.equal(out.offers.length, 2);
  assert.deepEqual([card.card, card.change, card.state, card.here, card.title, card.from, card.to, card.open], ['week', id, 'waiting', true, 'Next week', TUE, '2027-01-08', `${OWN}/ask/plan/${id}`]); assert.deepEqual(card.things.map((x: { title: string; start: string; about?: string }) => [x.title, x.start, x.about]), [['Post', `${TUE}T10:00:00.000Z`, 'To-do'], ['Dentist', `${TUE}T15:00:00.000Z`, 'At High Street']]); assert.ok(card.things[1].times.length > 1); assert.ok(card.had.some((x: { title: string }) => x.title === 'Lunch')); assert.ok(t.s.asked.some((x) => x.name === 'access.used' && (x.call.body as unknown as { route: string }).route === 'day.get')); assert.deepEqual(await t.titles(), ['Lunch']);
  assert.deepEqual((await t.use('card_state', { change: id })).card, card); assert.equal((await t.use('card_no', { change: id })).card.state, 'declined'); assert.deepEqual(await t.titles(), ['Lunch']);
}, CHAT));
test('Keep looks at the times again: what fits is kept, and what doesn’t has new ones, which wait', both(async (t) => {
  const { card, change: id } = await week(t); await t.make(physio); const r = await t.use('card_yes', { change: id, steps: card.things.map((x: { id: string }) => x.id) }); assert.ok(WeekCard.safeParse(r.card).success, JSON.stringify(r.card));
  assert.deepEqual([r.card.state, r.card.kept, r.card.rest.things.map((x: { title: string }) => x.title), r.card.here], ['part-done', 1, ['Dentist'], true]); assert.notEqual(r.card.rest.change, id); assert.equal(r.card.open, `${OWN}/ask/plan/${r.card.rest.change}`); assert.equal(r.out.open, r.card.open); assert.match(r.out.say, /1 of the 2 fit/); assert.deepEqual(await t.titles(), ['Physio', 'Post']);
  const rest = await t.use('card_yes', { change: r.card.rest.change, steps: r.card.rest.things.map((x: { id: string }) => x.id) }); assert.deepEqual([rest.card.state, rest.card.kept, rest.card.undo], ['done', 1, true]); assert.deepEqual(await t.titles(), ['Dentist', 'Physio', 'Post']); assert.equal((await t.use('card_undo', { change: id })).card.state, 'undone'); assert.deepEqual(await t.titles(), ['Dentist', 'Physio']);
}, CHAT));
test('only what’s ticked, and none of it by one whose yes isn’t enough here', both(async (t) => {
  for (const [o, why] of [[{ scopes: [...claude.scopes as [], 'mail:read'] }, 'mail'], [{ acts: 'ask' }, null], [{ known: false }, null]] as [Partial<Actor>, string | null][]) {
    t.be({ ...CHAT, ...o }); const { card, change: id } = await week(t, `Week ${why} ${o.acts}`); assert.equal(card.here, false); if (why) assert.equal(card[why], true);
    for (const [n, x] of [['card_yes', { steps: [card.things[0].id] }], ['card_move', { step: card.things[1].id, start: card.things[1].times[1].start }]] as const) { const r = await t.use(n, { change: id, ...x }); assert.deepEqual([r.card.state, r.card.change, r.card.here], ['waiting', id, false], n); assert.match(r.out.say, /Nothing’s been changed/); } assert.ok(!t.s.asked.some((x) => x.name === 'plans.keep' || x.name === 'plans.move')); }
  t.be(CHAT); const { card, change: id } = await week(t, 'Mine'), r = await t.use('card_yes', { change: id, steps: [card.things[0].id] }); assert.deepEqual([r.card.state, r.card.kept], ['part-done', 1]); assert.deepEqual(await t.titles(), ['Post']);
}, CHAT));
test('one thing is moved to another of its times, and to no other', both(async (t) => {
  const { card, change: id } = await week(t), one = card.things[1], to = one.times[1].start, r = await t.use('card_move', { change: id, step: one.id, start: to }); assert.ok(WeekCard.safeParse(r.card).success, JSON.stringify(r.card)); assert.notEqual(r.card.change, id); assert.equal(r.card.things.find((x: { id: string }) => x.id === one.id).start, to); assert.equal(r.card.here, true); assert.deepEqual(await t.titles(), []);
  assert.equal((await t.use('card_move', { change: r.card.change, step: one.id, start: '2027-01-05T03:00:00.000Z' })).isError, true); const old = await t.use('card_yes', { change: id, steps: [one.id] }); assert.deepEqual([old.card.change, old.card.state], [r.card.change, 'waiting']); assert.match(old.out.say, /changed since/); assert.deepEqual(await t.titles(), []);
}, CHAT));
test('nothing it wasn’t given is on the card: only that there may be more', both(async (t) => {
  await t.core.ok(tom, 'items.make', { body: { type: 'event', title: 'Birthday tea', space: 'spc_home', starts: `${TUE}T15:00:00Z`, ends: `${TUE}T16:00:00Z`, data: {} } }); const { result, card } = await week(t); assert.equal(card.unseen, true); assert.doesNotMatch(JSON.stringify(result), /Birthday|Home/); const r = await t.use('card_yes', { change: card.change, steps: card.things.map((x: { id: string }) => x.id) }); assert.equal(r.card.state, 'done'); assert.doesNotMatch(JSON.stringify(r.result), /Birthday|Home|runs into/);
}, { ...CHAT, spaces: [] }));
test('keep_plan answers with the same card, for one that can do its own at once', both(async (t) => {
  const { change: id } = await week(t); await t.make(physio); const r = await t.use('keep_plan', { plan: id }); assert.ok(WeekCard.safeParse(r.card).success, JSON.stringify(r.card)); assert.deepEqual([r.card.state, r.card.kept, r.card.rest.things.length], ['part-done', 1, 1]); assert.match(r.out.say, /1 of the 2 fit/);
}));
