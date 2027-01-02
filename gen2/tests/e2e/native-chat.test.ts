// A chat as the iPhone app draws it, from the web page’s side: a pretend app that’s told what’s on it (as native-rooms.test.ts), with Chat’s real service behind it (chat-whole.ts). What’s
// written in the app’s box is kept as the web’s is, what’s come while they’re further up isn’t read, and Reply puts the cursor in the box. Nobody in it is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Paper, Part } from '../../app/src/native/paper.ts'; import { MAYA, TOM, place, town, type Person, type Place } from './chat-whole.ts';

interface Kept { papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var pocket: Kept }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 10 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 }, g: Kept = globalThis.pocket = { papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path: string; paper: Paper }) => {
    if (m.do === 'native.at') g.path = m.path; if (m.do === 'native.paper') g.papers[m.paper.at] = JSON.parse(JSON.stringify(m.paper)) as Paper; if (m.do === 'native.none') g.papers[m.path] = null; return m.do === 'shares.take' ? { shares: [] } : ['hello', 'native.use', 'token.set'].includes(m.do) ? { ...hello } : null;
  } } } } });
};
let on: Place; before(async () => { on = await place(); }, { timeout: 110_000 }); after(() => on?.shut());
type Field = Extract<Part, { k: 'field' }>; const box = (x: Paper) => x.parts.find((p) => p.k === 'field') as Field;

test('what’s written is kept, what comes while they’re further up isn’t read, and Reply is this page too', { timeout: 100_000 }, async () => {
  const t = await town(), m: Person = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM), path = `/people/chat/${tom}`; await m.context().addInitScript(standIn);
  const press = (id: string, value?: string) => m.evaluate(([at, id, value]) => pocket.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [path, id, value] as const), unread = () => m.evaluate((id) => whole.chat.chats.value!.find((c) => c.id === id)!.unread, tom);
  const once = async (good: (x: Paper) => boolean): Promise<Paper> => { let x: Paper | null = null; for (let i = 0; i < 60; i++) { x = await m.evaluate((at) => pocket.papers[at] ?? null, path); if (x && good(x)) return x; await m.waitForTimeout(200); } assert.fail(`it stayed as ${JSON.stringify(x)?.slice(0, 700)}`); };
  const says = (x: Paper) => x.parts.flatMap((p) => p.k === 'talk' ? p.items.map((i) => i.text) : []);
  try {
    await his.h.say(tom, { t: 'Are you about?' }); await m.at(path); let x = await once((y) => says(y).includes('Are you about?')); assert.equal(box(x).text, undefined); for (let i = 0; i < 40 && await unread(); i++) await m.waitForTimeout(100); assert.equal(await unread(), 0, 'it’s read, at its foot');
    // (further up, what comes waits; back at the foot, it’s read)
    await press('foot', 'off'); await his.h.say(tom, { t: 'We leave at nine' }); await once((y) => says(y).includes('We leave at nine')); await m.waitForTimeout(900); assert.equal(await unread(), 1); await press('foot', 'on'); for (let i = 0; i < 40 && await unread(); i++) await m.waitForTimeout(100); assert.equal(await unread(), 0);
    // (it isn’t given back to the box they’re typing in, and it’s there when they come back, or the app’s been closed)
    await press('say:typed', 'I’ll bring'); await press('say:typed', 'I’ll bring the soup'); await m.waitForTimeout(700); x = await once(() => true); assert.equal(box(x).text, undefined); await m.at(path); x = await once((y) => !!box(y).text); assert.equal(box(x).text, 'I’ll bring the soup');
    // (what else can be sent has it as well, in a sheet over this page, and what’s written there is in the box after)
    await press('say:typed', 'I’ll bring the soup and'); await m.waitForTimeout(500); await press('whole', 'I’ll bring the soup and'); await m.waitForFunction(() => pocket.papers['/~over']?.parts.some((p) => p.k === 'input' && p.value === 'I’ll bring the soup and')); assert.ok(await m.evaluate((at) => pocket.papers[at], path)); await m.evaluate(() => pocket.says({ t: 'press', at: '/~over', id: 'close' })); await m.waitForFunction(() => !document.querySelector('dialog[open]')); x = await once((y) => box(y).text === 'I’ll bring the soup and');
    // (sent, it’s gone from both, and what’s begun while it was going is what’s kept)
    await press('say', 'I’ll bring the soup and bread'); await press('say:typed', 'Two'); x = await once((y) => says(y).includes('I’ll bring the soup and bread')); await m.waitForTimeout(900); assert.equal(box(await once(() => true)).text, undefined); await m.at(path); assert.equal(box(await once((y) => !!box(y).text)).text, 'Two'); await press('say:typed', ''); await m.waitForTimeout(600); await m.at(path); assert.equal(box(await once((y) => says(y).length > 2)).text, undefined);
    // (Reply: the same page, with the cursor in its box, and once)
    await m.at('/people'); await m.evaluate((url) => pocket.says({ t: 'go', url }), `${path}?write=1`); await once((y) => y.focus === 'say'); await m.waitForFunction(() => !location.search); assert.equal((await once((y) => !y.focus)).title, 'Tom Reyes');
    const n = await m.evaluate(() => history.length); await m.evaluate((url) => pocket.says({ t: 'go', url }), `${path}?write=1`); await once((y) => y.focus === 'say'); assert.equal(await m.evaluate(() => history.length), n); assert.deepEqual(m.errors, []);
  } finally { await his.gone(); t.end(); await m.done(); }
});
