// A chat in an app that draws every page (can.native 13), whatever state the chat’s in and whatever’s asked of it: a pretend app that’s told what’s on it, with Chat’s real service behind it
// (chat-whole.ts). The app’s never told that there’s no page for it. Nobody in it is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Paper, Part } from '../../app/src/native/paper.ts'; import { ADA, MAYA, TOM, newKey, place, town, type Person, type Place } from './chat-whole.ts';

interface Kept { papers: Record<string, Paper | null>; path: string; none: string[]; says(d: object): void }
declare global { var whole13: Kept }
const standIn = () => {
  const hello = { v: 1, app: { version: '34.1', build: '90' }, ios: '26.1', can: { health: false, model: 'cannot', native: 13 }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 }, g: Kept = globalThis.whole13 = { papers: {}, path: '', none: [], says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path: string; paper: Paper }) => {
    if (m.do === 'native.at') g.path = m.path; if (m.do === 'native.paper') g.papers[m.paper.at] = JSON.parse(JSON.stringify(m.paper)) as Paper; if (m.do === 'native.none') { g.papers[m.path] = null; g.none.push(m.path); } return m.do === 'shares.take' ? { shares: [] } : ['hello', 'native.use', 'token.set'].includes(m.do) ? { ...hello } : null;
  } } } } });
};
let on: Place; before(async () => { on = await place(); }, { timeout: 110_000 }); after(() => on?.shut());
const OVER = '/~over', box = (x: Paper) => x.parts.find((p) => p.k === 'field') as Extract<Part, { k: 'field' }> | undefined, text = (x: Paper) => JSON.stringify(x.parts);
type Thing = Record<string, unknown>;
/** The id of whatever’s pressed by these words, wherever on it that is. */
const idOf = (x: unknown, words: string): string | undefined => { if (!x || typeof x !== 'object') return; const o = x as Thing; if (!Array.isArray(x) && (o.label === words || o.title === words)) { const id = o.press ?? o.id; if (typeof id === 'string') return id; } for (const v of Object.values(o)) { const y = idOf(v, words); if (y) return y; } return undefined; };
function app(m: Person) {
  const at = (path: string) => m.evaluate((x) => whole13.papers[x] ?? null, path), press = (path: string, id: string, value?: string) => m.evaluate(([at, id, value]) => whole13.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [path, id, value] as const), go = (url: string) => m.evaluate((u) => whole13.says({ t: 'go', url: u }), url);
  const once = async (path: string, good: (x: Paper) => boolean, why: string): Promise<Paper> => { let x: Paper | null = null; for (let i = 0; i < 60; i++) { x = await at(path); if (x && good(x)) return x; await m.waitForTimeout(150); } assert.fail(`${why}: ${path} stayed as ${JSON.stringify(x)?.slice(0, 1500)}`); };
  const pushes = async (path: string, words: string, value?: string) => { const x = await once(path, (y) => !!idOf(y, words), `nothing says ${words}`); await press(path, idOf(x, words)!, value); }, shut = async () => { for (let i = 0; i < 60; i++) { if (!await at(OVER)) return; await m.waitForTimeout(100); } assert.fail('the sheet’s still there'); }, never = async () => assert.deepEqual((await m.evaluate(() => whole13.none)).filter((p) => p !== OVER && p !== '/signin'), [], 'the app was told there’s no page');
  return { at, press, go, once, pushes, shut, never };
}
const said = (x: Paper) => x.parts.flatMap((p) => p.k === 'talk' ? p.items.map((i) => i.text) : []);

test('everything there is to do with one message is a sheet of the app’s, and so is what else can be sent', { timeout: 110_000 }, async () => {
  const t = await town(), m = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM), path = `/people/chat/${tom}`; await m.context().addInitScript(standIn); const a = app(m);
  try {
    await his.h.say(tom, { t: 'Are you about on Sunday?' }); await m.at(path); await a.once(path, (y) => said(y).includes('Are you about on Sunday?'), 'it’s here'); const id = await m.evaluate((c) => whole.chat.chats.value!.find((x) => x.id === c)!.id, tom); assert.equal(id, tom);
    // (what the app isn’t told an address for, it isn’t sent away for)
    await a.go(`${path}?fbclid=zz`); await m.waitForTimeout(600); assert.ok(await a.at(path));
    // what else can be sent, with what’s been typed
    await a.press(path, 'whole', 'With a picture'); let over = await a.once(OVER, (y) => y.title === 'Send something' && text(y).includes('With a picture'), 'what else can be sent'); for (const w of ['Photos or films', 'A photo to be seen once', 'A file', 'From your Library', 'An event', 'Find a time', 'A note', 'A place', 'Send later', 'Send']) assert.ok(idOf(over, w), w);
    const asked = m.waitForEvent('filechooser'); await a.pushes(OVER, 'Photos or films'); const jpg = Buffer.from(await on.photos[0]!.arrayBuffer()); await (await asked).setFiles({ name: 'lake.jpg', mimeType: 'image/jpeg', buffer: jpg }); over = await a.once(OVER, (y) => text(y).includes('Take out'), 'it’s to go');
    // (put away, it’s kept, and the page says so)
    await a.press(OVER, 'close'); await a.shut(); const kept = await a.once(path, (y) => text(y).includes('Something’s to go with what you write'), 'it’s kept'); assert.equal(box(kept)!.text, 'With a picture');
    await a.pushes(path, 'Something’s to go with what you write'); await a.pushes(OVER, 'Send'); await a.shut(); await a.once(path, (y) => said(y).includes('With a picture') && !text(y).includes('Something’s to go') && !box(y)!.text, 'it’s gone, and so’s what was in the box');
    // one message, and what’s done with it
    await a.press(path, 'whole', ''); await a.pushes(OVER, 'Answer, react to or change a message'); await a.pushes(OVER, 'Are you about on Sunday?'); over = await a.once(OVER, (y) => y.title === 'Tom’s message', 'the message'); for (const w of ['Answer', 'Copy', 'Forward', 'Details', 'Report', 'Delete for me']) assert.ok(idOf(over, w), w);
    await a.pushes(OVER, '👍 Yes'); await a.once(path, (y) => text(y).includes('👍'), 'it’s marked'); await a.pushes(OVER, 'Answer'); over = await a.once(OVER, (y) => text(y).includes('Answering Tom'), 'an answer'); await m.sheet.locator('textarea').fill('Yes, from nine'); await a.pushes(OVER, 'Send'); await a.shut();
    const x = await a.once(path, (y) => said(y).includes('Yes, from nine') && text(y).includes('Answering Tom: Are you about on Sunday?'), 'it’s answered'), its = x.parts.flatMap((p) => p.k === 'talk' ? p.items : []).find((i) => i.text === 'With a picture')!;
    // (and by its own address, which is what’s under a message that has more to it)
    await a.go(`${path}?see=${its.id}`); await a.once(OVER, (y) => y.title === 'Your message' && !!idOf(y, 'Take back'), 'its own sheet'); await m.waitForFunction(() => !location.search); await a.pushes(OVER, 'Take back'); await a.pushes(OVER, 'Take it back'); await a.shut(); await a.once(path, (y) => !said(y).includes('With a picture'), 'it’s taken back');
    // looking through it
    await a.go(`${path}?find=1`); await a.once(OVER, (y) => y.title === 'Search this chat', 'looking through it'); await m.sheet.locator('input').fill('Sunday'); await a.pushes(OVER, 'Tom: Are you about on Sunday?'); await a.shut(); await a.never(); assert.deepEqual(m.errors, []);
  } finally { await his.gone(); t.end(); await m.done(); }
});
test('a message far up is gone to, words from an address go in the box once, and later waits in a sheet', { timeout: 110_000 }, async () => {
  const t = await town(), m = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM), path = `/people/chat/${tom}`; await m.context().addInitScript(standIn); const a = app(m);
  try {
    for (let i = 0; i < 14; i++) await his.h.say(tom, { t: `Line ${i}` }); await m.at(path); let x = await a.once(path, (y) => said(y).includes('Line 13'), 'the newest'); const third = x.parts.flatMap((p) => p.k === 'talk' ? p.items : []).find((i) => i.text === 'Line 3')!.id;
    await a.go(`${path}?at=${third}`); x = await a.once(path, (y) => said(y).at(-1) === 'Line 3', 'it ends at that one'); assert.ok(idOf(x, 'Go to the newest')); await a.pushes(path, 'Go to the newest'); await a.once(path, (y) => said(y).at(-1) === 'Line 13', 'and back');
    await a.go(`${path}?say=${encodeURIComponent('See you there')}`); await a.once(path, (y) => box(y)?.text === 'See you there', 'in the box'); await m.waitForFunction(() => !location.search); await m.waitForTimeout(600); assert.equal(box((await a.at(path))!)!.text, 'See you there');
    await m.evaluate((c) => whole.chat.later(c, { t: 'Happy birthday' }, Date.now() + 864e5), tom); await a.pushes(path, '1 to be sent later'); await a.once(OVER, (y) => y.title === 'To be sent later' && text(y).includes('Happy birthday'), 'what’s waiting'); await a.press(OVER, 'close'); await a.shut(); await a.never(); assert.deepEqual(m.errors, []);
  } finally { await his.gone(); t.end(); await m.done(); }
});
test('a chat that can’t be written in says why, with what to do about it', { timeout: 110_000 }, async () => {
  const t = await town(), m = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), ada = await t.w.pair(MAYA, ADA), his = await t.on(TOM), hers = await t.on(ADA), path = `/people/chat/${tom}`, other = `/people/chat/${ada}`; await m.context().addInitScript(standIn); const a = app(m);
  try {
    await his.h.say(tom, { t: 'Morning' }); await hers.h.say(ada, { t: 'Hello you' }); await m.at(path); await a.once(path, (y) => said(y).includes('Morning') && !!box(y), 'it’s here');
    await m.evaluate(async (who) => { await whole.chat.block(who, true); }, TOM); await m.at('/people'); await m.at(path); let x = await a.once(path, (y) => text(y).includes('You’ve blocked Tom'), 'blocked'); assert.equal(box(x), undefined); assert.ok(said(x).includes('Morning')); await a.pushes(path, 'Unblock'); await a.once(path, (y) => !!box(y), 'and not any more');
    // (a new device of hers has a new key)
    await t.w.enter(ADA, await newKey()); await m.at(other); x = await a.once(other, (y) => text(y).includes('Ada’s key has changed'), 'her key'); assert.equal(box(x), undefined); await a.pushes(other, 'Check it’s them'); await a.once(OVER, (y) => y.title.includes('Ada'), 'the check'); await a.press(OVER, 'close'); await a.shut();
    // (somebody who isn’t in any chat with them)
    await a.go('/people/chat/cht_nobodyhere'); x = await a.once('/people/chat/cht_nobodyhere', (y) => y.parts.some((p) => p.k === 'none'), 'no such chat'); assert.ok(idOf(x, 'Go to People')); await a.never(); assert.deepEqual(m.errors, []);
  } finally { await his.gone(); await hers.gone(); t.end(); await m.done(); }
});
