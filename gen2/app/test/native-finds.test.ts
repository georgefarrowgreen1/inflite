// What the iPhone's own search is given: names and where they open, and nothing that's sealed, or that anybody wouldn't want found.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { MOST, findsOf, type Asking } from '../src/native/finds.ts';
const NOW = Date.parse('2026-12-21T09:00:00Z'), brief = (id: string, kind: string, title: string, o: object = {}) => ({ id, type: kind === 'trip' ? 'trip' : 'document', kind, title, space: 'me', source: 'inflite', updated: '2026-12-20T09:00:00Z', ...o });
const event = (id: string, title: string, o: object = {}, data: object = {}) => ({ id, type: 'event', title, space: 'me', sealed: false, source: 'inflite', links: [], version: 1, data, ...o });
const asking = (o: { libs?: Record<string, object[]>; events?: object[]; people?: object[]; next?: (kind: string, cursor?: string) => string | null } = {}) => { const asked: string[] = []; return { asked, ask: {
  library: async (kind: string, cursor?: string) => { asked.push(`${kind}${cursor ?? ''}`); return { items: cursor ? [] : o.libs?.[kind] ?? [], next: o.next?.(kind, cursor) ?? null, pinned: [] }; }, events: async () => ({ items: o.events ?? [], next: null }), people: async () => ({ people: o.people ?? [], shared: [] }),
} as unknown as Asking }; };

test('people, plans, notes, lists, trips and routes, each with where it opens', async () => {
  const { ask } = asking({ people: [{ id: 'per_1', name: 'Tom', kind: 'person', detail: 'tom@home.example' }], libs: { note: [brief('itm_n', 'note', 'Soup for Sunday', { detail: 'Leeks and cream' })], list: [brief('itm_l', 'list', 'Packing')], trip: [brief('itm_t', 'trip', 'Lisbon')], route: [brief('itm_r', 'route', 'River loop')] },
    events: [event('itm_e', 'Dentist', { starts: '2026-12-22T09:30:00Z' }, { location: 'High Street', notes: 'ask about the bill' }), event('itm_w', 'Choir', { starts: '2026-01-06T19:00:00Z' }, { repeat: { every: 'week', interval: 1 } })] });
  const all = await findsOf(ask, 'Europe/London', NOW);
  assert.deepEqual(all.map((f) => [f.kind, f.title, f.path]), [['person', 'Tom', '/people/per_1'], ['plan', 'Dentist', '/item/itm_e'], ['plan', 'Choir', '/item/itm_w'], ['note', 'Soup for Sunday', '/note/itm_n'], ['list', 'Packing', '/list/itm_l'], ['trip', 'Lisbon', '/trip/itm_t'], ['route', 'River loop', '/fitness/routes/itm_r']]);
  assert.equal(all[1]!.says, '22 December at 09:30, High Street'); assert.equal(all[2]!.says, undefined, 'one that repeats has no one day'); assert.doesNotMatch(JSON.stringify(all), /Leeks|ask about|home\.example/, 'never what’s written in it, nor an address');
});
test('nothing sealed, nothing without a name, and nothing twice', async () => {
  const { ask } = asking({ libs: { note: [brief('itm_s', 'note', 'Sealed note', { sealed: true }), brief('itm_b', 'note', '  '), brief('itm_n', 'note', 'Soup'), brief('itm_n', 'note', 'Soup')] }, events: [event('itm_x', 'Hidden', { sealed: true })] });
  assert.deepEqual((await findsOf(ask, 'Europe/London', NOW)).map((f) => f.title), ['Soup']);
});
test('a big library stops where the app would, and asking stops too', async () => {
  const many = Array.from({ length: 4000 }, (_, i) => brief(`itm_${i}`, 'note', `Note ${i} ${'é'.repeat(60)}`)), { ask, asked } = asking({ libs: { note: many }, next: (kind, c) => kind === 'note' ? `${Number(c ?? 0) + 1}` : null }), all = await findsOf(ask, 'Europe/London', NOW);
  assert.ok(all.length <= MOST.things && all.length > 500); assert.ok(Buffer.byteLength(JSON.stringify(all)) <= MOST.bytes + 2); assert.equal(asked.filter((a) => a.startsWith('note')).length, 5);
});
test('a bill, a letter or a message is never given to the iPhone to find, whatever comes back, as what it knows isn’t locked with Money, Mail and Chats', async () => {
  const asked: string[] = [], day = '2027-07-15T09:00:00Z', got = await findsOf({ library: async (kind) => { asked.push(kind); return { items: [], next: null } as never; }, people: async () => ({ people: [] }) as never,
    events: async () => ({ items: [{ id: 'itm_1', type: 'event', title: 'Walk at Keswick', starts: day, data: {} }, { id: 'itm_2', type: 'money', title: 'Boiler cover', starts: day, data: {} }, { id: 'itm_3', type: 'message', title: 'Whitby cottage', starts: day, data: { kind: 'mail' } }], next: null }) as never }, 'Europe/London', Date.parse(day));
  assert.deepEqual([got.map((f) => f.title), asked], [['Walk at Keswick'], ['note', 'list', 'trip', 'route']]);
});
