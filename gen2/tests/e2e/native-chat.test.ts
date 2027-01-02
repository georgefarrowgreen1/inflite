// A chat as the iPhone app draws it, from the web page’s side: a pretend app that’s told what’s on it (as native-rooms.test.ts), with Chat’s real service behind it (chat-whole.ts). What’s
// written in the app’s box is kept as the web’s is, what’s come while they’re further up isn’t read, and Reply puts the cursor in the box. Nobody in it is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Paper, Part } from '../../app/src/native/paper.ts'; import type { Line } from '../../app/src/chat/index.ts'; import { MAYA, TOM, place, town, type Person, type Place } from './chat-whole.ts';

interface Kept { papers: Record<string, Paper | null>; path: string; says(d: object): void }
declare global { var put: IDBObjectStore['put'] | undefined; var pocket: Kept; /** a message can be held in this one, and answered in its box */ var marks: boolean | undefined }
const standIn = () => {
  const hello = { v: 1, app: { version: '3.1.0', build: '9' }, ios: '26.1', can: { health: false, model: 'cannot', native: 10, ...(globalThis.marks ? { marks: true } : {}) }, native: 'on', pass: null, health: 'off', notices: 'off', waiting: 0 }, g: Kept = globalThis.pocket = { papers: {}, path: '', says: (detail) => { dispatchEvent(new CustomEvent('inflite:native', { detail })); } };
  Object.assign(globalThis, { webkit: { messageHandlers: { inflite: { postMessage: async (m: { do: string; path: string; paper: Paper }) => {
    if (m.do === 'native.at') g.path = m.path; if (m.do === 'native.paper') g.papers[m.paper.at] = JSON.parse(JSON.stringify(m.paper)) as Paper; if (m.do === 'native.none') g.papers[m.path] = null; return m.do === 'shares.take' ? { shares: [] } : ['hello', 'native.use', 'token.set'].includes(m.do) ? { ...hello } : null;
  } } } } });
};
let on: Place; before(async () => { on = await place(); }, { timeout: 110_000 }); after(() => on?.shut());
type Field = Extract<Part, { k: 'field' }>; const box = (x: Paper) => x.parts.find((p) => p.k === 'field') as Field;
const said = (x: Paper) => x.parts.flatMap((p) => p.k === 'talk' ? p.items : []), one = (x: Paper, t: string) => said(x).find((i) => i.text === t);
/** A chat with Tom, open in an app where a message can be held (or, without `marks`, can't be), and his own device. */
async function held(marks = true) {
  const t = await town(), m: Person = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM), path = `/people/chat/${tom}`; if (marks) await m.context().addInitScript(() => { globalThis.marks = true; }); await m.context().addInitScript(standIn);
  const press = (id: string, value?: string) => m.evaluate(([at, id, value]) => pocket.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [path, id, value] as const), now = () => m.evaluate((at) => pocket.papers[at] ?? null, path);
  /** several at once, with nothing between them: no page is drawn meanwhile */ const presses = (...all: [string, string?][]) => m.evaluate(([at, all]) => { for (const [id, value] of all) pocket.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }); }, [path, all] as const);
  const once = async (good: (x: Paper) => unknown): Promise<Paper> => { let x: Paper | null = null; for (let i = 0; i < 60; i++) { x = await now(); if (x && good(x)) return x; await m.waitForTimeout(200); } assert.fail(`it stayed as ${JSON.stringify(x)?.slice(0, 900)}`); };
  const theirs = async (good: (all: Line[]) => unknown): Promise<Line[]> => { let all: Line[] = []; for (let i = 0; i < 60; i++) { all = his.h.shown.talk(tom).talk.value.lines; if (good(all)) return all; await m.waitForTimeout(200); } assert.fail(`his stayed as ${JSON.stringify(all.map((l) => [l.body?.t, l.not, l.marks]))}`); };
  const release = his.h.shown.talk(tom).use();
  return { t, m, tom, his, path, press, presses, now, once, theirs, end: async () => { release(); await his.gone(); t.end(); await m.done(); } };
}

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

/* ---- where a message can be held (`can.marks`) ---- */
/** what can be ticked on the sheet, as the app's told it */
const ticked = (x: Paper | null) => (x?.parts ?? []).flatMap((p) => p.k === 'list' ? p.rows : []).filter((r) => r.tick);
const picking = (m: Person, says: string) => m.getByRole('dialog', { name: says }).waitFor();
test('a message that’s held: a reaction goes and comes off, and what’s being answered is never lost or left behind', { timeout: 110_000 }, async () => {
  const c = await held(), { m, tom, his, press, presses, once, theirs } = c;
  try {
    await his.h.say(tom, { t: 'Look at this' }); await his.h.say(tom, { t: 'Yes. Bring proper boots' }); await m.at(c.path); let x = await once((y) => one(y, 'Yes. Bring proper boots')); const a = one(x, 'Look at this')!.id, b = one(x, 'Yes. Bring proper boots')!.id;
    assert.ok(x.parts.some((p) => p.k === 'talk' && p.hold)); assert.ok(one(x, 'Look at this')!.can!.includes('mark'));
    await press(`mark:${a}`, '❤️'); x = await once((y) => one(y, 'Look at this')!.marks); assert.deepEqual(one(x, 'Look at this')!.marks, [{ r: '❤️', n: 1, mine: true, says: 'Love from you' }]); await theirs((all) => all.some((l) => l.id === a && l.marks.some((y) => y.mark.r === '❤️')));
    await press(`mark:${a}`, '<b>'); await press(`mark:${a}`, '❤️❤️'); await m.waitForTimeout(500); assert.equal(one((await c.now())!, 'Look at this')!.marks![0]!.r, '❤️'); await press(`mark:${a}`, ''); await once((y) => !one(y, 'Look at this')!.marks); await theirs((all) => all.some((l) => l.id === a && !l.marks.length));
    // (pressed before the last of what's typed has been kept: the words are whole, his has the quote, and the next says nothing of it)
    await presses(['say:typed', 'I’ve only'], ['say:typed', 'I’ve only got trainers'], [`answer:${b}`]); x = await once((y) => box(y).re); assert.deepEqual([box(x).re!.label, box(x).re!.text], ['Answering Tom', 'Yes. Bring proper boots']); await press('say', 'I’ve only got trainers');
    const got = (await theirs((all) => all.some((l) => l.body?.t === 'I’ve only got trainers'))).find((l) => l.body?.t === 'I’ve only got trainers')!; assert.equal(got.body!.re?.id, b); x = await once((y) => one(y, 'I’ve only got trainers')?.re && !box(y).re); assert.equal(one(x, 'I’ve only got trainers')!.re!.who, 'Tom');
    await press('say', 'Will they do?'); assert.equal((await theirs((all) => all.some((l) => l.body?.t === 'Will they do?'))).find((l) => l.body?.t === 'Will they do?')!.body!.re, undefined); await m.waitForTimeout(600); x = (await c.now())!; assert.deepEqual([box(x).re, box(x).text], [undefined, undefined]);
    // (answering another while the first answer's on its way: each has its own)
    await presses([`answer:${a}`]); await once((y) => box(y).re?.text === 'Look at this'); await presses(['say', 'Lovely'], [`answer:${b}`]); assert.equal((await theirs((all) => all.some((l) => l.body?.t === 'Lovely'))).find((l) => l.body?.t === 'Lovely')!.body!.re?.id, a); x = await once((y) => one(y, 'Lovely') && box(y).re?.text === 'Yes. Bring proper boots'); await m.waitForTimeout(700); x = (await c.now())!; assert.deepEqual([box(x).re?.text, box(x).text], ['Yes. Bring proper boots', undefined]);
    // (still answering when they come back, and stopped, it's only that)
    await press('say:typed', 'Or'); await m.waitForTimeout(600); await m.at('/people'); await m.at(c.path); x = await once((y) => box(y).re); assert.deepEqual([box(x).re!.text, box(x).text], ['Yes. Bring proper boots', 'Or']); await press('answer:off'); await once((y) => !box(y).re); await m.waitForTimeout(500); await m.at(c.path); x = await once((y) => box(y).text); assert.deepEqual([box(x).re, box(x).text], [undefined, 'Or']);
    assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('an answer that can’t be kept comes back whole: its words, and what it answers', { timeout: 100_000 }, async () => {
  const c = await held(), { m, tom, his, press, once } = c;
  try {
    await his.h.say(tom, { t: 'Still on for the 14th?' }); await m.at(c.path); const a = one(await once((y) => one(y, 'Still on for the 14th?')), 'Still on for the 14th?')!.id; await press('say:typed', 'Yes'); await press(`answer:${a}`); await once((y) => box(y).re); await m.waitForTimeout(600);
    // (the phone won't keep it, as when it's full)
    await m.evaluate(() => { const was = IDBObjectStore.prototype.put; globalThis.put = was; IDBObjectStore.prototype.put = function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) { if (this.name === 'out') throw new DOMException('Full', 'QuotaExceededError'); return was.call(this, v, k); }; });
    await press('say', 'Yes I am'); const x = await once((y) => box(y).text === 'Yes I am'); assert.equal(box(x).re?.text, 'Still on for the 14th?'); await m.evaluate(() => { IDBObjectStore.prototype.put = globalThis.put!; }); await m.waitForTimeout(600); assert.equal(box((await c.now())!).re?.text, 'Still on for the 14th?');
    await press('say', 'Yes I am'); await c.theirs((all) => all.some((l) => l.body?.t === 'Yes I am' && l.body.re?.id === a));
  } finally { await c.end(); }
});
test('words that couldn’t be kept never come back as an answer to something else', { timeout: 100_000 }, async () => {
  const c = await held(), { m, tom, his, presses, press, once } = c, full = (is: boolean) => m.evaluate((is) => { const was = globalThis.put ??= IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = is ? function (this: IDBObjectStore, v: unknown, k?: IDBValidKey) { if (this.name === 'out') throw new DOMException('Full', 'QuotaExceededError'); return was.call(this, v, k); } : was; }, is);
  try {
    await his.h.say(tom, { t: 'Soup or stew?' }); await his.h.say(tom, { t: 'And when?' }); await m.at(c.path); let x = await once((y) => one(y, 'And when?')); const a = one(x, 'Soup or stew?')!.id, b = one(x, 'And when?')!.id;
    // (Reply's been pressed on another before it's known that they weren't kept)
    await press(`answer:${a}`); await once((y) => box(y).re); await full(true); await presses(['say', 'Stew'], [`answer:${b}`]); x = await once((y) => box(y).text === 'Stew'); assert.equal(box(x).re?.text, 'Soup or stew?'); await m.waitForTimeout(600); assert.equal(box((await c.now())!).re?.text, 'Soup or stew?');
    await press('answer:off'); await once((y) => !box(y).re); await presses(['say', 'I’m starving'], [`answer:${b}`]); x = await once((y) => box(y).text === 'I’m starving'); assert.equal(box(x).re, undefined, 'they answered nothing');
    // (what's been typed since goes after them, and is what's being answered with)
    await presses(['say:typed', ''], ['say', 'Both'], ['say:typed', 'At six'], [`answer:${b}`]); x = await once((y) => box(y).text === 'Both\nAt six'); assert.equal(box(x).re?.text, 'And when?'); await press('answer:off'); await once((y) => !box(y).re);
    await full(false); await press('say', 'I’m starving'); assert.equal((await c.theirs((all) => all.some((l) => l.body?.t === 'I’m starving'))).find((l) => l.body?.t === 'I’m starving')!.body!.re, undefined); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('hiding what’s being answered stops answering it, held here or picked with others, and the words stay', { timeout: 100_000 }, async () => {
  const c = await held(), { m, tom, his, press, once } = c, answers = async (t: string) => { const id = one(await once((y) => one(y, t)), t)!.id; await press(`answer:${id}`); await once((y) => box(y).re?.text === t); await m.waitForTimeout(600); return id; };
  try {
    for (const t of ['Is it far?', 'Is it steep?', 'Is it wet?']) await his.h.say(tom, { t }); await m.at(c.path); await once((y) => one(y, 'Is it wet?')); await press('say:typed', 'A bit');
    const far = await answers('Is it far?'), steep = one((await c.now())!, 'Is it steep?')!.id; await press(`hide:${steep}`); await once((y) => !one(y, 'Is it steep?')); await m.waitForTimeout(600); assert.equal(box((await c.now())!).re?.text, 'Is it far?', 'another’s hidden, and it’s still being answered');
    await press(`hide:${far}`); await once((y) => !one(y, 'Is it far?') && !box(y).re); await m.waitForTimeout(600); await m.at(c.path); let x = await once((y) => box(y).text); assert.deepEqual([box(x).re, box(x).text], [undefined, 'A bit']);
    const wet = await answers('Is it wet?'); await press(`pick:${wet}`); await picking(m, '1 chosen'); await m.sheet.getByRole('button', { name: 'Delete for me' }).click(); await m.sheet.getByRole('button', { name: 'Delete it' }).click(); x = await once((y) => !one(y, 'Is it wet?') && !box(y).re); await m.waitForTimeout(900); x = (await c.now())!; assert.deepEqual([box(x).re, box(x).text], [undefined, 'A bit']);
    await m.at(c.path); x = await once((y) => box(y).text); assert.equal(box(x).re, undefined); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('hidden, taken back, planned and sent on: each does that and no more', { timeout: 110_000 }, async () => {
  const c = await held(), { m, tom, his, press, once, theirs } = c;
  try {
    await his.h.say(tom, { t: 'Lunch tomorrow at one' }); await his.h.say(tom, { t: 'Never mind' }); await m.at(c.path); let x = await once((y) => one(y, 'Never mind')); const a = one(x, 'Lunch tomorrow at one')!.id, b = one(x, 'Never mind')!.id, had = m.own.items.size;
    await press(`plan:${a}`); const say = m.getByRole('dialog').last().getByLabel('Say it'); await say.waitFor(); assert.equal(await say.inputValue(), 'Lunch tomorrow at one'); await m.getByRole('dialog').last().getByText(/13:00 to 14:30/).first().waitFor(); await m.keyboard.press('Escape'); await say.waitFor({ state: 'detached' }); assert.equal(m.own.items.size, had, 'nothing’s added by looking');
    await press(`on:${a}`); await m.getByRole('dialog', { name: 'Send on' }).waitFor(); await m.keyboard.press('Escape'); await m.getByRole('dialog').waitFor({ state: 'detached' }); await press(`details:${a}`); await m.getByRole('dialog', { name: 'Tom’s message' }).waitFor(); await m.keyboard.press('Escape'); await m.getByRole('dialog').waitFor({ state: 'detached' });
    await press(`hide:${b}`); await once((y) => !one(y, 'Never mind')); assert.ok((await theirs((all) => all.length)).some((l) => l.id === b && l.body?.t === 'Never mind'), 'he has it still');
    await press('say', 'Two then'); x = await once((y) => one(y, 'Two then')?.can?.includes('take')); const mine = one(x, 'Two then')!.id; await theirs((all) => all.some((l) => l.id === mine)); await press(`take:${mine}`); await once((y) => !one(y, 'Two then') && said(y).some((i) => i.other?.label === 'You took this back')); await theirs((all) => all.some((l) => l.id === mine && l.not === 'back'));
    // (what wasn't offered does nothing, whatever asks for it)
    await press(`take:${a}`); await press(`edit:${a}`); await m.waitForTimeout(500); assert.ok(one((await c.now())!, 'Lunch tomorrow at one')); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('changing one, or picking several, is a sheet over this page, and what’s in the box is left alone', { timeout: 110_000 }, async () => {
  const c = await held(), { m, tom, his, press, once } = c, sheet = () => m.evaluate(() => pocket.papers['/~over'] ?? null), never = () => m.evaluate((at) => { const all = pocket.papers; let was = all[at]; Object.defineProperty(all, at, { configurable: true, enumerable: true, get: () => was, set: (v) => { if (v === null) document.title = 'THE WEB PAGE'; was = v; } }); }, c.path);
  try {
    await his.h.say(tom, { t: 'Nine?' }); await m.at(c.path); await once((y) => one(y, 'Nine?')); await never(); await press('say', 'Nine it is'); const mine = one(await once((y) => one(y, 'Nine it is')?.can?.includes('edit')), 'Nine it is')!.id, nine = one((await c.now())!, 'Nine?')!.id;
    await press('say:typed', 'And'); await m.waitForTimeout(600); await press(`edit:${mine}`); const words = m.sheet.getByLabel('What it says'); await words.waitFor(); assert.equal(await words.inputValue(), 'Nine it is'); await m.waitForFunction(() => pocket.papers['/~over']?.title === 'Edit it'); assert.ok(await c.now()); await words.fill('Ten it is'); await m.sheet.getByRole('button', { name: 'Save' }).click();
    let x = await once((y) => one(y, 'Ten it is')); assert.match(one(x, 'Ten it is')!.state!, /^Edited, /); await c.theirs((all) => all.some((l) => l.body?.t === 'Ten it is')); await m.at(c.path); await never(); x = await once((y) => box(y).text); assert.equal(box(x).text, 'And');
    // (the one that was held is chosen, and each of the others is a tick the app can draw)
    await press(`pick:${mine}`); await picking(m, '1 chosen'); let rows = ticked(await sheet()); for (let i = 0; i < 40 && rows.length < 2; i++) { await m.waitForTimeout(150); rows = ticked(await sheet()); } assert.deepEqual(rows.map((r) => [r.title, r.tick!.on]), [['Ten it is', true], ['Nine?', false]]); await m.evaluate((id) => pocket.says({ t: 'press', at: '/~over', id }), rows.find((r) => r.title === 'Nine?')!.tick!.id); await picking(m, '2 chosen');
    await m.sheet.getByRole('button', { name: 'Forward' }).click(); await m.getByRole('dialog', { name: 'Forward 2 messages' }).waitFor(); await m.keyboard.press('Escape'); await picking(m, '2 chosen'); await m.sheet.getByRole('button', { name: 'Delete for me' }).click(); await m.sheet.getByRole('button', { name: 'Delete them' }).click(); await once((y) => !one(y, 'Nine?') && !one(y, 'Ten it is')); assert.ok((await c.theirs((all) => all.length)).some((l) => l.id === nine));
    // (and a link can begin nothing)
    await press('say', 'Still here'); const last = one(await once((y) => one(y, 'Still here')), 'Still here')!.id; await m.at(`${c.path}?at=${last}&do=hide`); await once((y) => one(y, 'Still here')); await m.waitForTimeout(900); assert.ok(one((await c.now())!, 'Still here')); assert.equal(await m.getByRole('dialog').count(), 0); assert.notEqual(await m.title(), 'THE WEB PAGE'); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('who’s named in it is still named once it’s changed, and picking reaches back as far as there is', { timeout: 110_000 }, async () => {
  const c = await held(), { m, tom, his, press, once } = c;
  try {
    await m.at(c.path); await m.evaluate(([id, who]) => whole.chat.say(id, { t: '@Tom bring teh map', at: [{ who, from: 0, to: 4 }] }), [tom, TOM] as const); const id = one(await once((y) => one(y, '@Tom bring teh map')?.can?.includes('edit')), '@Tom bring teh map')!.id, has = async (t: string) => (await c.theirs((all) => all.some((l) => l.body?.t === t))).find((l) => l.body?.t === t)!.body!.at; assert.deepEqual(await has('@Tom bring teh map'), [{ who: TOM, from: 0, to: 4 }]);
    const to = async (t: string) => { await press(`edit:${id}`); const words = m.sheet.getByLabel('What it says'); await words.waitFor(); await words.fill(t); await m.sheet.getByRole('button', { name: 'Save' }).click(); return has(t); }; assert.deepEqual(await to('@Tom bring the map'), [{ who: TOM, from: 0, to: 4 }]); await once((y) => one(y, '@Tom bring the map')); assert.deepEqual(await to('Oh, @Tom bring the map'), [{ who: TOM, from: 4, to: 8 }]); await once((y) => one(y, 'Oh, @Tom bring the map')); assert.equal(await to('Oh, Tam bring the map'), undefined, 'the name’s been changed, so it’s nobody’s');
    for (let i = 1; i <= 34; i++) await his.h.say(tom, { t: `Stop ${i}` }); const last = one(await once((y) => one(y, 'Stop 34')), 'Stop 34')!.id; await press(`pick:${last}`); await picking(m, '1 chosen'); assert.equal(await m.sheet.getByRole('checkbox', { name: 'Stop 2', exact: true }).count(), 0, 'there are too few for this to say anything'); await m.sheet.getByRole('button', { name: 'Earlier messages' }).click(); await m.sheet.getByRole('checkbox', { name: 'Stop 2', exact: true }).check(); await picking(m, '2 chosen'); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('a sheet that’s still on its way isn’t opened over somewhere else', { timeout: 60_000 }, async () => {
  const c = await held(), { m, tom, his, press, once } = c;
  try {
    await his.h.say(tom, { t: 'Nine?' }); await m.at(c.path); const nine = one(await once((y) => one(y, 'Nine?')), 'Nine?')!.id; let let1 = () => {}; const held1 = new Promise<void>((ok) => { let1 = ok; }), asked: string[] = []; await m.route('**/*.js', async (r) => { asked.push(r.request().url()); await held1; await r.fallback(); });
    await press(`pick:${nine}`); for (let i = 0; i < 40 && !asked.length; i++) await m.waitForTimeout(100); assert.ok(asked.length, 'it was here already, so this proves nothing'); await m.evaluate(() => whole.go('/people')); await m.waitForFunction(() => location.pathname === '/people'); let1(); await m.waitForTimeout(1500); assert.equal(await m.getByRole('dialog').count(), 0); assert.deepEqual(m.errors, []);
  } finally { await c.end(); }
});
test('an app that can’t hold a message has the page it always had, and nothing held is done there', { timeout: 60_000 }, async () => {
  const c = await held(false), { m, tom, his, press, once } = c;
  try {
    await his.h.say(tom, { t: 'Are you about?' }); await m.at(c.path); let x = await once((y) => one(y, 'Are you about?')); const a = one(x, 'Are you about?')!.id; await press(`mark:${a}`, '❤️'); await press(`hide:${a}`); await press(`answer:${a}`); await m.waitForTimeout(700); x = (await c.now())!; assert.ok(one(x, 'Are you about?')); assert.equal(box(x).re, undefined); assert.doesNotMatch(JSON.stringify(x), /"(?:hold|can|marks|re|over)":/);
  } finally { await c.end(); }
});
