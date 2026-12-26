// What's done with nobody looking, all the way through: what `mine` lets by takes nothing away once core has done it. And a time that couldn't be read back isn't kept.
import test from 'node:test'; import assert from 'node:assert/strict';
import { mine, type Actor, type Item, type ItemPatch, type NewItem } from '@inflite/contract';
import { tester } from '@inflite/server/testing.ts';
import { plainOf, tidy } from '../../../app/src/parts/note.ts';
import { handlers } from '../src/handlers.ts'; import { safeHtml } from '../src/html.ts';
import { ada, envWith } from './scene.ts';

const app: Actor = { ...ada, via: 'app', access: 'app_1', scopes: ['items:read', 'plans:write'], fresh: false }, starts = '2027-01-05T12:00:00.000Z', ends = '2027-01-05T13:00:00.000Z';
const stage = () => { const env = envWith(), core = tester('core', handlers, env); return { env, core, make: async (item: NewItem) => (await core.ok(ada, 'items.make', { body: item })).item, get: async (id: string) => (await core.ok(ada, 'items.get', { params: { id } })).item, all: async () => (await core.ok(ada, 'items.list', { query: { limit: 100 } })).items }; };
const refused = async (p: Promise<unknown>) => { try { await p; } catch (e) { return String((e as Error).message); } return 'kept'; };
type Patch = Omit<ItemPatch, 'version'>;
/** Puts a change forward as an app would, and says whether it could be done at once. If it could, it's done. */
async function put(s: ReturnType<typeof stage>, was: Item, patch: Patch): Promise<Item | null> {
  const { plan } = await s.core.ok(app, 'plans.make', { body: { title: 'P', steps: [{ id: 'a', do: 'change', say: 'x', target: was.id, patch: { version: was.version, ...patch } }] } });
  if (!mine(plan, new Map([[was.id, was]]), { mail: false })) return null; const done = await s.core.ok(ada, 'plans.approve', { params: { id: plan.id } }); assert.equal(done.plan.state, 'done'); return s.get(was.id);
}

test('what’s done at once leaves everything else as it was', async () => {
  const s = stage(), hub = await s.make({ type: 'place', title: 'The Hub', data: { lat: 50.9, lon: 0, saved: true } }), lunch: NewItem = { type: 'event', title: 'Lunch', starts, ends, data: { location: 'The Hub, Lewes', notes: 'Bring cake', alerts: [10] } }, leave = '2027-01-05T11:00:00.000Z';
  const things: NewItem[] = [lunch, { ...lunch, links: [hub.id] }, { ...lunch, data: { ...lunch.data, leave } } as NewItem, { ...lunch, links: [hub.id], data: { ...lunch.data, leave } } as NewItem, { type: 'task', title: 'Post', data: { due: starts, alert: leave, notes: 'Ring first' } }, { type: 'task', title: 'Bins', data: { due: '2027-01-05', repeat: { every: 'week' } } }];
  const patches: Patch[] = [{ title: 'New' }, { starts: '2027-01-06T12:00:00Z' }, { data: { location: 'Brighton' } }, { data: { location: 'the hub, lewes' } }, { data: { due: '2027-01-06' } }, { data: { due: '2027-01-06T12:00:00Z' } }, { data: { done: '2027-01-05T09:00:00Z' } }, { data: { zone: 'Asia/Tokyo' } }, { data: { alerts: [10, 60] } }];
  let done = 0; for (const thing of things) for (const patch of patches) {
    const was = await s.make(thing), now = await put(s, was, patch).catch((e: Error) => { if (/bad_request/.test(e.message)) return null; throw e; }); if (!now) continue; done++;
    assert.deepEqual(now.links, was.links, `${JSON.stringify([thing, patch])} keeps its links`); for (const k of Object.keys(was.data)) if (!(k in (patch.data ?? {})) && k !== 'due') assert.ok(k in now.data, `${JSON.stringify([thing, patch])} keeps its ${k}`);
    if (was.type === 'task' && now.type === 'task' && was.data.due!.length > 10) assert.ok(now.data.due!.length > 10, 'and its time');
  }
  assert.ok(done > 20, `${done} were`); assert.equal(await put(s, await s.make(things[1]!), patches[2]!), null); assert.equal(await put(s, await s.make(things[2]!), patches[3]!), null); assert.ok(await put(s, await s.make(lunch), patches[2]!));
});
test('nothing added to a note runs on from what was there, as it’s kept or as it’s shown', () => {
  const blocks = ['p', 'div', 'br', 'hr', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'blockquote', 'pre'], olds = ['Cake for 15', '<b>Cake for 15', 'Cake for <b>15</b>', '<p>Cake for 15', '<p>Cake for 15</p>', '<p>Cake for <b>15</b>', 'Cake for 15</p>', '</div>Cake for 15</div>', 'Cake for 15 ', 'Cake for 15<br>', 'Cake for 15</li>\n', '<pre>Cake for 15', '<h1>Cake for 15', '<blockquote>Cake for 15', '<a href="https://x.example">Cake for 15', '<p><a href="https://x.example">Cake for 15</a>', ...['', '<b>', '<p>', '<h2>'].map((x) => `<ul><li>${x}Cake for 15`), '<ul>Cake for 15', '<ul><li>Cake for 15</li></ul>'];
  const adds = ['0', '', ...blocks.flatMap((b) => [`<${b}>0`, `<${b}/>0`, `</${b}>0`, `<${b}></${b}>0`, `<${b}> </${b}>0`, `<${b}><b></b></${b}>0`, `<${b}>&nbsp;</${b}>0`, `<${b}>\u200b</${b}>0`, `<${b}><!-- x --></${b}>0`, ` </${b}>0`, `\n<${b}></${b}>0`, ` <${b}>0`, `<${b}><b>0`, `<${b}><li>0`, `<${b} hidden>0`, `<${b} a="></${b}>">0`, `<${b}><a href="https://x.example">0`, `<${b}><a href="x"></a></${b}>0`]), ' 0', '\n0', '\t0', '<b> 0', '<!-- -->0', ' <!-- -->0', '<pop>0', ' <pop>0', '&nbsp;0', '&#8203;0', ' &#8203;0', '<script>x</script>0', ' <script>x</script>0', '<p><script>x</script></p>0', '<img src="x">0', '<p><img src="x"></p>0'];
  const at = '2026-12-26T09:00:00Z', said = new Set<string>(), ran: string[] = []; for (const old of olds) for (const more of adds) {
    const body = safeHtml(old), was = { id: 'itm_1', type: 'document', title: 'Party', space: 'me', owner: ada.account, source: 'inflite', sealed: false, links: [], version: 1, created: at, updated: at, data: { kind: 'note', body } } as unknown as Item;
    const go = mine({ steps: [{ id: 'a', do: 'change', say: 'x', target: 'itm_1', patch: { version: 1, data: { body: body + more } } }] } as unknown as Parameters<typeof mine>[0], new Map([['itm_1', was]]), { mail: false }); if (!go) continue; said.add(more);
    const kept = safeHtml(body + more), shown = plainOf(tidy(kept)); assert.ok(kept.startsWith(body), JSON.stringify([old, more])); if (!/^Cake for 15(?!\S)/.test(shown)) ran.push(JSON.stringify([old, more, shown]));
  }
  assert.deepEqual(ran, []); for (const more of ['<p>0', ' 0', '\n0', '<br>0', '<ul><li>0', '<p><b>0']) assert.ok(said.has(more), `${more} is added at once`);
});
test('a time at the very edge of the calendar isn’t kept, by anyone, and everything can still be read', async () => {
  const s = stage(), lunch: NewItem = { type: 'event', title: 'Lunch', starts, ends, data: {} }, was = await s.make(lunch), days = await s.make({ type: 'event', title: 'Away', allDay: '2027-01-04', allDayUntil: '2027-01-08', data: {} }), change = (i: Item, patch: Patch, who = ada) => refused(s.core.ok(who, 'items.change', { params: { id: i.id }, body: { version: i.version, ...patch } }));
  const edge: [Item, Patch][] = [[was, { starts: '9999-12-31T23:59:00Z' }], [was, { ends: '9999-12-31T23:59:00-10:00' }], [was, { starts: '0000-01-01T00:00:00+14:00' }]];
  for (const [i, patch] of edge) { assert.match(await change(i, patch), /bad_request.*too far off/, JSON.stringify(patch)); assert.match(await refused(s.core.ok(app, 'plans.make', { body: { title: 'P', steps: [{ id: 'a', do: 'change', say: 'x', target: i.id, patch: { version: i.version, ...patch } }] } })), /too far off/); }
  assert.match(await change(days, { allDay: '9999-12-31' }), /bad_request/, 'nor days that would run past it');
  for (const more of [{ starts: '9999-12-31T23:59:00-10:00', ends: undefined }, { starts: '0000-01-01T00:00:00+14:00' }, { starts: undefined, ends: undefined, data: { poll: { options: [{ id: 'a', starts }, { id: 'b', starts: '9999-12-31T23:59:00-10:00' }] } } }]) assert.match(await refused(s.make({ ...lunch, ...more } as NewItem)), /too far off/, JSON.stringify(more));
  assert.deepEqual((await s.all()).map((i) => [i.title, i.version]).sort(), [['Away', 1], ['Lunch', 1]]); assert.equal(await change(was, { starts: '9998-12-31T23:59:00Z' }), 'kept', 'one that can be read back is theirs to choose');
});
test('one that’s been kept already can still be changed, and put right', async () => {
  const s = stage(), was = await s.make({ type: 'event', title: 'Lunch', starts, ends, data: {} }); await s.env.DB.prepare('UPDATE items SET ends = ?2 WHERE id = ?1').bind(was.id, Date.parse('9999-12-31T23:59:00-10:00')).run();
  // (its own answer is still one the contract can't say, as it was before. What's kept is what's asked about)
  await refused(s.core.ok(ada, 'items.change', { params: { id: was.id }, body: { version: 1, title: 'Late lunch' } })); assert.equal((await s.env.DB.prepare('SELECT title FROM items WHERE id = ?1').bind(was.id).first<string>('title')), 'Late lunch');
  assert.equal((await s.core.ok(ada, 'items.change', { params: { id: was.id }, body: { version: 2, ends } })).item.ends, ends); assert.equal((await s.all()).length, 1);
});
