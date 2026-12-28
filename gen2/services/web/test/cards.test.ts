// The cards InFlite draws in a chat, as they're served: what's in each file, who's given one, and what each may be told. How they look and
// what they do in a chat is tests/e2e/cards.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { made } from '../../../tools/cards.mjs';
import { ASKS, CARDS, DayCard, EndedCard, HersCard, RouteCard, TimesCard, VotesCard, WeekCard, YesCard, canShow, cardFor, listed, readOne, type Card } from '../src/cards.ts';

const NAMES: Card[] = ['day', 'yes', 'week', 'times', 'votes', 'route'], TYPE = 'text/html;profile=mcp-app', OLD = '2025-11-25', NOW = '2026-07-28';
const all = Object.entries(CARDS) as [Card, { uri: string; html: string }][];

test('there are six, each at its own address, and what’s kept is what would be made now', async () => {
  assert.deepEqual(all.map(([n]) => n), NAMES); for (const [n, c] of all) assert.equal(c.uri, `ui://inflite/${n}`);
  assert.equal(readFileSync(join(import.meta.dirname, '../src/cards-made.ts'), 'utf8'), await made(), 'run npm run cards');
});
test('each is one file under 60 KB, that asks for nothing and puts no words in as a page', () => {
  for (const [n, { html }] of all) {
    assert.ok(Buffer.byteLength(html) < 60 * 1024, `${n}: ${Buffer.byteLength(html)}`); assert.match(html, /^<!DOCTYPE html>/);
    for (const no of [/https?:\/\//i, /\bimport\b/, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|createContextualFragment|srcdoc/, /\beval\b|new Function|\bFunction\(/, /\bfetch\b|XMLHttpRequest|WebSocket|sendBeacon|EventSource|localStorage|indexedDB|document\.cookie/, /url\(/, /<(?:link|img|iframe|object|embed|form|base)\b/i, /\ssrc=|\ssrcset=/, /\son\w+=/]) assert.doesNotMatch(html, no, `${n} has ${no}`);
    assert.equal(html.match(/<script>/g)?.length, 1); assert.equal(html.match(/<\/script/g)?.length, 1); assert.equal(html.match(/<style>/g)?.length, 1);
  }
});
test('a card is only for an assistant that says it can show one', () => {
  const ui = (x: unknown) => ({ extensions: { 'io.modelcontextprotocol/ui': x } });
  assert.equal(canShow(ui({ mimeTypes: [TYPE] })), true); assert.equal(canShow(ui({ mimeTypes: ['text/plain', TYPE] })), true);
  for (const no of [undefined, null, 'x', 7, [], {}, { extensions: null }, { extensions: {} }, ui(null), ui({}), ui({ mimeTypes: TYPE }), ui({ mimeTypes: [] }), ui({ mimeTypes: ['text/html'] }), { 'io.modelcontextprotocol/ui': { mimeTypes: [TYPE] } }]) assert.equal(canShow(no), false, JSON.stringify(no));
});
test('each tool has its card, and one that isn’t known has none', () => {
  assert.deepEqual(['read_day', 'add_event', 'add_task', 'add_note', 'change_item', 'remove_item', 'propose_plan', 'plan_times', 'keep_plan', 'ask_people', 'check_change', 'plan_route'].map(cardFor), ['day', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'week', 'week', 'times', 'votes', 'route']);
  for (const no of ['', 'search', 'card_yes', 'card_state', 'constructor', '__proto__', 'toString']) assert.equal(cardFor(no), null, no);
});
test('the list and each card, as each version has them', () => {
  const old = listed(OLD) as { resources: { uri: string; name: string; mimeType: string; size: number }[] }; assert.deepEqual(Object.keys(old), ['resources']); assert.deepEqual(old.resources.map((r) => r.uri), NAMES.map((n) => `ui://inflite/${n}`));
  for (const r of old.resources) { assert.equal(r.mimeType, TYPE); assert.ok(r.name); assert.equal(r.size, Buffer.byteLength(CARDS[r.uri.split('/').at(-1) as Card]!.html)); }
  const now = listed(NOW) as unknown as Record<string, unknown>; assert.equal(now.resultType, 'complete'); assert.equal(now.cacheScope, 'public'); assert.ok(Number(now.ttlMs) > 0); assert.deepEqual(now.resources, old.resources);
  for (const n of NAMES) for (const v of [OLD, NOW]) {
    const r = readOne(`ui://inflite/${n}`, v) as { result: { resultType?: string; contents: { uri: string; mimeType: string; text: string; _meta: { ui: { csp: Record<string, string[]>; permissions?: unknown } } }[] } };
    const [c, ...more] = r.result.contents; assert.equal(more.length, 0); assert.equal(c!.uri, `ui://inflite/${n}`); assert.equal(c!.mimeType, TYPE); assert.equal(c!.text, CARDS[n]!.html); assert.equal(r.result.resultType, v === NOW ? 'complete' : undefined);
    assert.deepEqual(Object.values(c!._meta.ui.csp).flat(), [], 'it names no outside address'); assert.equal(c!._meta.ui.permissions, undefined);
  }
});
test('any other address is an error, in that version’s own number, and it isn’t said back', () => {
  for (const uri of ['ui://inflite/other', 'ui://inflite/', 'ui://inflite/day/', 'ui://inflite/Day', 'ui://inflite/constructor', 'ui://other/day', 'file:///etc/passwd', '', undefined, null, 7, {}, ['ui://inflite/day']]) for (const [v, code] of [[OLD, -32002], ['2025-06-18', -32002], [NOW, -32602]] as const) {
    const r = readOne(uri, v) as { error: { code: number; message: string } }; assert.equal(r.error?.code, code, `${String(uri)} ${v}`); assert.doesNotMatch(r.error.message, /passwd|other/); assert.ok(!('result' in r));
  }
});

const ours = { origin: 'https://inflite.ai', open: 'https://inflite.ai/ask/plan/pln_1', zone: 'Europe/London' }, plan = { ...ours, app: 'Claude', change: 'pln_1', state: 'waiting' as const, here: true, undo: false, kept: 0 };
const GOOD = [
  [DayCard, { card: 'day', ...ours, date: '2026-12-27', things: [{ title: 'Lunch', at: '2026-12-27T13:30:00Z' }], more: 0 }],
  [YesCard, { card: 'yes', ...plan, steps: [{ id: 's0', title: 'Buy brake pads', kind: 'task' }] }],
  [WeekCard, { card: 'week', ...plan, title: 'Next week', unseen: false, from: '2026-12-28', to: '2027-01-03', things: [{ id: 's0', title: 'See Gran', start: '2026-12-31T14:00:00Z', times: [{ start: '2026-12-31T14:00:00Z', end: '2026-12-31T16:00:00Z' }] }] }],
  [TimesCard, { card: 'times', ...plan, title: 'Lunch together', unseen: false, times: [{ id: 'a', start: '2027-01-02T12:30:00Z' }] }],
  [VotesCard, { card: 'votes', ...ours, app: 'Claude', change: 'pln_1', title: 'Lunch together', state: 'open', of: 2, times: [{ id: 'a', start: '2027-01-02T12:30:00Z', yes: 1 }] }],
  [HersCard, { card: 'hers', origin: ours.origin, open: ours.open, state: 'waiting' }],
  [RouteCard, { card: 'route', ...ours, open: 'https://inflite.ai/fitness/routes', ways: [{ metres: 90000, climb: 600, minutes: 230, unpaved: 0, main: 0, heights: [10, 60, 20], climbs: [{ from: 1000, to: 3000, up: 60 }], wind: [] }] }],
  [EndedCard, { card: 'ended', origin: ours.origin, open: 'https://inflite.ai/settings/assistants' }],
] as const;
test('a card is told what it draws, and anything more is refused', () => {
  for (const [shape, x] of GOOD) {
    assert.ok(shape.safeParse(x).success, `${x.card}: ${JSON.stringify(shape.safeParse(x).error?.issues)}`);
    // (so that who voted, or a space's name, can't be passed along by mistake)
    assert.equal(shape.safeParse({ ...x, space: 'spc_home' }).success, false, x.card);
    for (const open of ['https://evil.example/ask', 'javascript:alert(1)', 'https://inflite.ai.evil.example/', 'https://maya@inflite.ai/', 'http://inflite.ai/ask', '/ask']) assert.equal(shape.safeParse({ ...x, open }).success, false, `${x.card} ${open}`);
  }
  const votes = GOOD[4][1]; assert.equal(VotesCard.safeParse({ ...votes, times: [{ ...votes.times[0], who: ['acc_tom'] }] }).success, false);
  assert.ok(YesCard.safeParse({ ...GOOD[1][1], steps: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, title: 'x', kind: 'task' })) }).success); assert.equal(YesCard.safeParse({ ...GOOD[1][1], steps: Array.from({ length: 21 }, (_, i) => ({ id: `s${i}`, title: 'x', kind: 'task' })) }).success, false);
});
test('a plan the person changed is only how it stands and where it is', () => {
  const hers = GOOD[5][1]; for (const state of ['waiting', 'done', 'part-done', 'declined', 'undone', 'expired']) assert.ok(HersCard.safeParse({ ...hers, state }).success, state);
  for (const more of [{ steps: [] }, { things: [] }, { times: [] }, { title: 'Dinner with Tom' }, { kept: 1 }, { change: 'pln_2' }, { app: 'Claude' }]) assert.equal(HersCard.safeParse({ ...hers, ...more }).success, false, JSON.stringify(more));
  // (and none of the others can be sent empty in its place)
  assert.equal(YesCard.safeParse({ ...GOOD[1][1], steps: [] }).success, false); assert.equal(WeekCard.safeParse({ ...GOOD[2][1], things: [] }).success, false); assert.equal(TimesCard.safeParse({ ...GOOD[3][1], times: [] }).success, false);
});
test('a way to ride is how it is, and never where', () => {
  const { ways: [way], ...rest } = GOOD[6][1]; for (const more of [{ line: 'abc' }, { lat: 52.9 }, { at: ['Holt'] }, { from: 'Holt' }, { points: [[52.9, 1.1]] }]) assert.equal(RouteCard.safeParse({ ...rest, ways: [{ ...way, ...more }] }).success, false, JSON.stringify(more)); assert.equal(RouteCard.safeParse({ ...rest, ways: [] }).success, false);
});
test('a vote someone changed is only that word, and one that’s gone has no times', () => {
  const votes = GOOD[4][1], bare = { card: 'votes', origin: ours.origin, open: ours.open }, times = votes.times; assert.ok(VotesCard.safeParse({ ...bare, state: 'changed' }).success);
  for (const more of [{ title: 'Tom’s party' }, { times }, { of: 2 }, { app: 'Claude' }, { change: 'pln_1' }]) assert.equal(VotesCard.safeParse({ ...bare, state: 'changed', ...more }).success, false, JSON.stringify(more));
  const { times: _, of: _o, ...gone } = { ...votes, state: 'gone' }; assert.ok(VotesCard.safeParse(gone).success); assert.equal(VotesCard.safeParse({ ...gone, times }).success, false); assert.equal(VotesCard.safeParse({ ...gone, of: 2 }).success, false);
  assert.ok(VotesCard.safeParse({ ...votes, state: 'settled' }).success); assert.equal(VotesCard.safeParse({ ...votes, times: undefined }).success, false); assert.equal(VotesCard.safeParse({ ...votes, state: 'other' }).success, false);
});
test('an assistant that can’t see everything isn’t told of a time it can’t say what’s in', () => {
  const week = GOOD[2][1], busy = { day: '2026-12-29', at: '2026-12-29T15:30:00Z' }, seen = { ...busy, title: 'Dentist' };
  assert.ok(WeekCard.safeParse({ ...week, had: [busy, seen] }).success); assert.ok(WeekCard.safeParse({ ...week, unseen: true, had: [seen] }).success);
  for (const had of [[busy], [seen, busy], [{ ...busy, title: '' }], [{ ...busy, title: '  ' }], [{ day: '2026-12-29' }]]) assert.equal(WeekCard.safeParse({ ...week, unseen: true, had }).success, false, JSON.stringify(had));
  const vote = GOOD[3][1], at = vote.times[0]; for (const free of [true, false]) { assert.ok(TimesCard.safeParse({ ...vote, times: [{ ...at, free }] }).success); assert.equal(TimesCard.safeParse({ ...vote, unseen: true, times: [{ ...at, free }] }).success, false); }
  assert.ok(TimesCard.safeParse({ ...vote, unseen: true }).success); assert.equal(TimesCard.safeParse({ ...vote, unseen: undefined }).success, false, 'it has to say');
});
test('what’s in a day already can be all of it, something to do, or one day of several', () => {
  const week = GOOD[2][1]; for (const x of [{ day: '2026-12-29', title: 'Gran’s birthday' }, { day: '2026-12-29', title: 'Buy brake pads', todo: true }, { day: '2026-12-30', at: '2026-12-28T09:00:00Z', until: '2026-12-31T17:00:00Z', title: 'Conference' }]) assert.ok(WeekCard.safeParse({ ...week, had: [x] }).success, JSON.stringify(x));
  assert.equal(WeekCard.safeParse({ ...week, had: [{ at: '2026-12-29T15:30:00Z', title: 'Dentist' }] }).success, false, 'the day it’s on has to be said');
});
test('what finding times can say of a wish, a card can be told', () => {
  const week = GOOD[2][1], [w] = week.things; for (const none of ['full', 'wet', 'far', 'dark', 'never']) assert.ok(WeekCard.safeParse({ ...week, things: [{ id: 'w1', title: 'Ride', times: [], none }] }).success, none);
  assert.ok(WeekCard.safeParse({ ...week, things: [{ ...w, moved: 'dark', unchecked: ['weather', 'travel', 'dark'] }] }).success); assert.equal(WeekCard.safeParse({ ...week, things: [{ ...w, none: 'hidden' }] }).success, false);
});
test('an address says nothing else', () => {
  for (const open of ['https://inflite.ai/?space=spc_home', 'https://inflite.ai/ask/plan/pln_1?with=acc_tom', 'https://inflite.ai/ask/plan/pln_1#spc_home']) assert.equal(YesCard.safeParse({ ...GOOD[1][1], open }).success, false, open);
  assert.ok(DayCard.safeParse({ ...GOOD[0][1], open: 'https://inflite.ai/?day=2026-12-27' }).success);
});
test('what a card may ask is named, with what goes in', () => {
  assert.deepEqual(Object.keys(ASKS), ['card_state', 'card_yes', 'card_no', 'card_undo', 'card_move', 'card_times']);
  assert.ok(ASKS.card_yes.safeParse({ change: 'pln_1', steps: ['s0'] }).success); assert.equal(ASKS.card_yes.safeParse({ change: 'pln_1' }).success, false, 'nothing is kept by leaving it out'); assert.equal(ASKS.card_yes.safeParse({ change: 'pln_1', steps: [] }).success, false);
});
