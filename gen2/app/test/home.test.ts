// Which Chat is this person's: the older InFlite's or the one here. It's the same for everyone, and it can change while a page is open.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { signal } from '@preact/signals'; import type { LiveNote } from '@inflite/contract';
import { HOLD, WAIT, follow, held, hold, home, homeIs, type Home } from '../src/chat/home.ts';

const turn = () => new Promise((r) => setTimeout(r)), chat: LiveNote = { t: 'changed', kind: 'chat' }, hello: LiveNote = { t: 'hello', at: '2026-12-21T09:00:00.000Z' };
const DAY = 864e5;
/** A device, and what InFlite would say. `says`: null is nothing yet, 'no' is that it can't be reached. */
function device(o: { says?: Home | 'no' | null; kept?: Record<string, unknown>; who?: string | null } = {}) {
  const w = { says: o.says === undefined ? 'gen1' as const : o.says, asked: 0, now: 0, kept: { ...o.kept } as Record<string, unknown>, who: signal<string | null>(o.who === undefined ? 'maya' : o.who), waits: [] as (() => void)[], late: [] as [number, () => void][], hear: (_: LiveNote) => {}, end: () => {} } as { says: Home | 'no' | null; asked: number; now: number; kept: Record<string, unknown>; who: ReturnType<typeof signal<string | null>>; waits: (() => void)[]; late: [number, () => void][]; hear(n: LiveNote): void; end(): void };
  const say = () => { if (w.says === 'no') throw new Error('offline'); return w.says!; };
  w.end = follow({ who: w.who as never, now: () => w.now, pause: (ms) => new Promise((ok) => { w.late.push([ms, () => { ok(null); }]); }), kept: { get: async (k) => w.kept[`${w.who.peek()} ${k}`] as never, set: async (k, v) => { w.kept[`${w.who.peek()} ${k}`] = v; } }, heard: (f) => { w.hear = f; return () => { w.hear = () => {}; }; },
    ask: () => { w.asked++; return w.says === null ? new Promise<Home>((ok, no) => { w.waits.push(() => { try { ok(say()); } catch (e) { no(e); } }); }) : Promise.resolve().then(say); } });
  return w;
}
test('nothing’s known until InFlite says, and then this device remembers', async () => {
  const w = device({ says: null }); try { await turn(); assert.equal(home.value, null); w.says = 'here'; w.waits[0]!(); await turn(); assert.equal(home.value, 'here'); assert.equal(w.kept['maya chat.home'], 'here'); } finally { w.end(); }
  const again = device({ says: 'no', kept: w.kept }); try { await turn(); assert.equal(home.value, 'here', 'with no connection too'); } finally { again.end(); }
});
test('what’s remembered is shown at once, and put right when it’s changed since', async () => {
  const w = device({ says: null, kept: { 'maya chat.home': 'gen1' } }); try { await turn(); assert.equal(home.value, 'gen1'); assert.equal(w.asked, 1); w.says = 'here'; w.waits[0]!(); await turn(); assert.deepEqual([home.value, w.kept['maya chat.home']], ['here', 'here']); } finally { w.end(); }
});
test('when it can’t be asked it’s the older one, as it’s always been, and that isn’t remembered', async () => {
  const w = device({ says: 'no' }); try { await turn(); assert.equal(home.value, 'gen1'); assert.deepEqual(w.kept, {}); } finally { w.end(); }
  const slow = device({ says: null }); try { await turn(); assert.equal(home.value, null); assert.equal(slow.late[0]![0], WAIT); slow.late[0]![1](); await turn(); assert.equal(home.value, 'gen1', 'nobody waits long for it'); slow.says = 'here'; slow.waits[0]!(); await turn(); assert.equal(home.value, 'here', 'and a late answer still counts'); } finally { slow.end(); }
  const odd = device({ says: 'elsewhere' as Home, kept: { 'maya chat.home': 7 } }); try { await turn(); assert.equal(home.value, 'gen1', 'nor is what makes no sense'); assert.deepEqual(odd.kept, { 'maya chat.home': 7 }); } finally { odd.end(); }
});
test('told that something’s changed in Chat, it asks again: once more if it’s told while it’s asking', async () => {
  const w = device(); try {
    await turn(); assert.equal(w.asked, 1); w.hear({ t: 'changed', kind: 'items' }); await turn(); assert.equal(w.asked, 1); w.says = 'here'; w.hear(chat); await turn(); assert.deepEqual([w.asked, home.value], [2, 'here']);
    w.hear(chat); await turn(); assert.equal(w.asked, 2, 'here, its own client is told by every answer');
  } finally { w.end(); }
  const busy = device({ says: null }); try { await turn(); busy.hear(chat); busy.hear(chat); busy.says = 'gen1'; busy.waits[0]!(); busy.says = 'here'; await turn(); assert.deepEqual([busy.asked, home.value], [2, 'here'], 'what it was told of is in the second answer'); } finally { busy.end(); }
});
test('back in touch after a while, it asks, since it may not have been told', async () => {
  const w = device(); try { await turn(); w.hear(hello); await turn(); assert.equal(w.asked, 1, 'the stream opening as the page does is no news'); w.now += 61e3; w.says = 'here'; w.hear(hello); await turn(); assert.deepEqual([w.asked, home.value], [2, 'here']); } finally { w.end(); }
  const off = device({ says: 'no' }); try { await turn(); off.says = 'here'; off.hear(hello); await turn(); assert.equal(home.value, 'here', 'at once, when it’s never been answered'); } finally { off.end(); }
});
test('back in touch, it asks however lately it had: what it missed can’t have been told', async () => {
  const w = device(); try { await turn(); w.hear(hello); await turn(); assert.equal(w.asked, 1); w.now += 5e3; w.says = 'here'; w.hear(hello); await turn(); assert.deepEqual([w.asked, home.value], [2, 'here']); } finally { w.end(); }
});
test('the stream opening while it’s still being asked isn’t a second question', async () => {
  for (const before of [true, false]) {
    const w = device({ says: null }); try {
      if (before) w.hear(hello); await turn(); if (!before) w.hear(hello); w.says = 'gen1'; w.waits[0]!(); await turn(); assert.deepEqual([w.asked, home.value], [1, 'gen1']); w.hear(hello); await turn(); assert.equal(w.asked, 2, 'the next is the stream coming back');
    } finally { w.end(); }
  }
  const late = device(); try { await turn(); late.now += 61e3; late.says = 'here'; late.hear(hello); await turn(); assert.deepEqual([late.asked, home.value], [2, 'here'], 'and one that took a minute to open is news'); } finally { late.end(); }
});
test('once chats are known to be here it’s asked once a day, however often InFlite’s opened, and by a clock that’s been put back too', async () => {
  let kept: Record<string, unknown> = {}; const noon = Date.parse('2027-03-14T12:00:00Z');
  const opened = async (at: number, says: Home | 'no' = 'here') => { const w = device({ says, kept }); w.now = at; try { await turn(); w.hear(hello); await turn(); kept = w.kept; return [w.asked, home.value]; } finally { w.end(); } };
  assert.deepEqual(await opened(noon), [1, 'here']); for (const later of [1e3, 36e5, DAY - 1]) assert.deepEqual(await opened(noon + later), [0, 'here'], `${later} ms on`);
  assert.deepEqual(await opened(noon + DAY, 'no'), [1, 'here'], 'the next day'); assert.deepEqual(await opened(noon + DAY + 1e3), [1, 'here'], 'one that couldn’t be answered doesn’t count'); assert.deepEqual(await opened(noon + 2 * DAY), [0, 'here']);
  assert.deepEqual(await opened(noon - 30 * DAY), [1, 'here'], 'a clock put back a month'); assert.deepEqual(await opened(noon - 30 * DAY + 5), [0, 'here']);
  // (a device from before this was kept has nothing to go by, and one that knows they're in the older InFlite goes on asking each time)
  kept = { 'maya chat.home': 'here' }; assert.deepEqual(await opened(noon), [1, 'here']); kept = { 'maya chat.home': 'gen1', 'maya chat.asked': noon }; assert.deepEqual(await opened(noon + 5), [1, 'here'], 'so it hears that they’ve moved'); kept = {}; assert.deepEqual([await opened(noon, 'gen1'), await opened(noon + 5, 'gen1')], [[1, 'gen1'], [1, 'gen1']]);
  const w = device({ says: 'here', kept: { 'maya chat.home': 'here', 'maya chat.asked': noon } }); w.now = noon + 5; try { await turn(); homeIs('gen1'); assert.deepEqual([w.asked, home.value], [0, 'gen1'], 'its own client still says when they go back'); } finally { w.end(); }
});
test('told that chats have moved while it can’t be asked, it tries again by itself, less and less often, until it knows', async () => {
  const w = device(); try {
    await turn(); w.says = 'no'; w.hear(chat); await turn(); w.hear(chat); await turn(); assert.deepEqual([w.asked, home.value, w.late.map(([ms]) => ms)], [3, 'gen1', [WAIT, 20e3]], 'one wait, however often it’s told');
    w.late[1]![1](); await turn(); assert.deepEqual([w.asked, w.late.length], [4, 3]); assert.ok(w.late[2]![0] > w.late[1]![0]); w.says = 'here'; w.late[2]![1](); await turn(); assert.deepEqual([w.asked, home.value, w.late.length], [5, 'here', 3]);
  } finally { w.end(); }
  const left = device({ says: 'no' }); try { await turn(); const wait = left.late.find(([ms]) => ms === 20e3)![1]; left.who.value = null; wait(); await turn(); assert.equal(left.asked, 1, 'and not for someone who’s gone'); } finally { left.end(); }
});
test('its own client says when it goes back, and that’s remembered', async () => {
  const w = device({ says: 'here' }); try { await turn(); homeIs('gen1'); await turn(); assert.deepEqual([home.value, w.kept['maya chat.home']], ['gen1', 'gen1']); } finally { w.end(); }
  homeIs('here'); assert.equal(home.value, null, 'nobody’s here to be told');
});
test('someone else on this device is asked about afresh, and an answer about the last person isn’t theirs', async () => {
  const w = device({ says: null }); try {
    await turn(); w.who.value = 'tom'; assert.equal(home.value, null); await turn(); assert.equal(w.asked, 2); w.says = 'here'; w.waits[0]!(); await turn(); assert.equal(home.value, null); assert.deepEqual(w.kept, {}); w.waits[1]!(); await turn(); assert.equal(home.value, 'here'); assert.deepEqual(w.kept, { 'tom chat.home': 'here', 'tom chat.asked': 0 });
    w.who.value = null; assert.equal(home.value, null); await turn(); assert.equal(w.asked, 2, 'nobody’s asked about when nobody’s signed in');
  } finally { w.end(); }
});
test('the older one’s screen is kept while it has something in hand, but once chats have moved not for ever', async (t) => {
  const w = device(); try {
    await turn(); t.mock.timers.enable({ apis: ['setTimeout'] }); hold(true); t.mock.timers.tick(HOLD * 2); assert.equal(held.value, true, 'they live there: there’s nothing to wait for'); homeIs('here'); t.mock.timers.tick(HOLD - 1); assert.equal(held.value, true); t.mock.timers.tick(1); assert.equal(held.value, false);
    homeIs('gen1'); hold(true); homeIs('here'); hold(false); hold(true); t.mock.timers.tick(HOLD - 1); assert.equal(held.value, true, 'each time’s its own'); assert.ok(HOLD > 120e3, 'longer than a recording can be');
  } finally { hold(false); t.mock.timers.reset(); w.end(); }
});
