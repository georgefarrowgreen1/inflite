// How fast Chat is with 5,000 messages on this device, in a browser slowed six times: a chat's there in under 100 ms from being pressed, and what's looked for is
// found in under 400. What the first visit loads is held to 60 KB by the build itself (tools/build.mjs, MOST).
// Each is done several times over, afresh, and it's the middle one that counts: whatever else the machine is doing makes one or two slower, and one that's quick by
// luck proves nothing. How long each took is said either way.
import { after, before, test, type TestContext } from 'node:test'; import assert from 'node:assert/strict';
import { sealSaid } from '@inflite/crypto'; import { newId } from '@inflite/server';
import { DAY, MAYA, NAN, TOM, place, town, type Person, type Place } from './chat-whole.ts';

const ALL = 5000, TIMES = 7, SLOW = 6, OPENS = 100, FINDS = 400;
let at: Place; before(async () => { at = await place(); }, { timeout: 120_000 }); after(() => at?.shut());
const WORDS = 'the lake was still when we set off and by noon the wind had come round so we took the long way back past the mill and the old bridge'.split(' ');
/** From four words to twenty, some with an accent in them. One of them, long ago, says something that no other does. */
const saying = (i: number) => `${Array.from({ length: 4 + i % 17 }, (_, j) => WORDS[(i * 7 + j * 5) % WORDS.length]).join(' ')}${i % 11 ? '' : ' to the café'}${i === 40 ? ' with a lantern' : ''}`;

/** Maya, with a chat of 5,000 with Tom, all said in the last four weeks, and one of a single message with Nan. `over`: how many groups have had something said in them since. (They're put on her device as they'd have come, each sealed to her: saying so many would only take long.) */
async function many(go: (m: Person, tom: string, slow: (on: boolean) => Promise<unknown>) => Promise<void>, over = 0): Promise<void> {
  const t = await town(), m = await at.on(t.w, MAYA), his = t.w.mine(TOM); try {
    const tom = await t.w.pair(MAYA, TOM), nan = await t.w.pair(MAYA, NAN); await t.w.DB.prepare('UPDATE members SET joined = joined - ?1, "read" = "read" - ?1').bind(29 * DAY).run();
    for (const [who, chat, says] of [[TOM, tom, 'The newest'], [NAN, nan, 'Hello from Nan']] as const) { const d = await t.on(who); await d.h.say(chat, { t: says }); await d.gone(); }
    if (over) { const d = await t.on(TOM); for (let i = 1; i <= over; i++) await d.h.say(await d.h.group(`Riders ${i}`, [MAYA]), { t: 'Are you coming?' }); await d.gone(); }
    await m.at(`/people/chat/${tom}`); await m.msg('The newest').waitFor(); await m.evaluate(() => whole.chat.caughtUp());
    const now = Date.now(), all = await Promise.all(Array.from({ length: ALL }, async (_, i) => { const id = newId('msg'), b = await sealSaid(his, { kind: 'said', chat: tom, id, n: 0 }, { v: 1, t: saying(i) }, { [MAYA]: m.key(), [TOM]: his.key }); return { id, at: new Date(now - 28 * DAY + i * 27 * DAY / ALL).toISOString(), key: b.key, body: b.body, wrap: b.wraps[MAYA] }; }));
    await m.evaluate(async ([all, chat]) => {
      const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('inflite2-chat-acc_maya'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), tx = db.transaction('said', 'readwrite'), s = tx.objectStore('said'), had = s.getAll(); had.onsuccess = () => { const one = had.result.find((x) => x.chat === chat); for (const x of all) s.put({ ...one, ...x }); };
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); db.close();
    }, [all, tom] as const);
    const cdp = await m.context().newCDPSession(m); await go(m, tom, (on) => cdp.send('Emulation.setCPUThrottlingRate', { rate: on ? SLOW : 1 })); assert.deepEqual(m.errors, []);
  } finally { t.end(); await m.done(); }
}
/** Presses a chat in the list, and says how long it was until its newest message was there to read. */
const opens = (m: Person, name: string, last: string) => m.evaluate(async ([name, last]) => {
  const line = [...document.querySelectorAll<HTMLElement>('#main .i-people-line a')].find((a) => a.textContent!.includes(name) || a.getAttribute('aria-label')?.includes(name))!, from = performance.now(); line.click();
  while (![...document.querySelectorAll('#pane .i-talk-msg')].at(-1)?.textContent?.includes(last)) await new Promise(requestAnimationFrame); return Math.round(performance.now() - from);
}, [name, last] as const);
const middling = (t: TestContext, all: number[], most: number, what: string) => { const took = `${what} took ${all.join(', ')} ms, each time it was tried, and may take ${most}`; t.diagnostic(took); assert.ok([...all].sort((a, b) => a - b)[all.length >> 1]! < most, took); };

for (const [where, over] of [['near the top of the list', 0], ['further down it, that isn’t had ready', 8]] as const) test(`a chat with 5,000 messages, ${where}, is there in under 100 ms`, { timeout: 300_000 }, (t) => many(async (m, _, slow) => {
  const took: number[] = []; for (let i = 0; i < TIMES; i++) {
    // (from the start each time, with what draws a chat here already: the other one's been open)
    await slow(false); await m.at('/people'); await opens(m, 'Nan Hill', 'Hello from Nan'); await m.evaluate(() => whole.chat.search('lantern')); await slow(true); took.push(await opens(m, 'Tom Reyes', 'The newest'));
  }
  // (and it's all there, not only what's seen first)
  await slow(false); await m.waitForFunction(() => document.querySelectorAll('#pane .i-talk-msg').length >= 50); middling(t, took, OPENS, 'Opening it');
}, over));
test('what’s looked for among 5,000 messages is found in under 400 ms', { timeout: 300_000 }, (t) => many(async (m, tom, slow) => {
  // (it's all been opened by the time it's asked for: chat/search.ts goes through it in quiet moments, and its own test says that it does)
  await m.at(`/people/chat/${tom}`); assert.equal((await m.evaluate(() => whole.chat.search('lantern'))).length, 1); await slow(true);
  for (const [q, n] of [['lantern', 1], ['cafe', 100], ['mill bridge lantern', 0], ['nobody said this', 0]] as const) {
    const took: number[] = []; for (let i = 0; i < TIMES; i++) { const [ms, found] = await m.evaluate(async (q) => { const from = performance.now(), all = await whole.chat.search(q); return [Math.round(performance.now() - from), all.length] as const; }, q); assert.equal(found, n, q); took.push(ms); } middling(t, took, FINDS, `Looking for “${q}”`);
  }
}));
