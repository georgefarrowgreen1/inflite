// A chat in an iPhone app that has the rebuilt pages (can.native 14): opened at one message and read on from there, looked through, several picked, changed, with what goes with a message, and about it: all of it the app's own. With Chat's real service behind it (chat-whole.ts). Nobody in it is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Act, Paper, Part } from '../../app/src/native/paper.ts'; import { isPaper } from '../../app/test/native-good.ts'; import { MAYA, TOM, place, town, type Person, type Place } from './chat-whole.ts'; import { standIn } from './pretend.ts';

const OVER = '/~over'; let on: Place; before(async () => { on = await place(); }, { timeout: 110_000 }); after(() => on?.shut());
const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts ?? []) : [])]), part = <K extends Part['k']>(x: Paper, k: K) => x.parts.find((p): p is Extract<Part, { k: K }> => p.k === k), said = (x: Paper) => part(x, 'talk')?.items.map((i) => i.text) ?? [];
/** Maya's phone in a chat with Tom, where he's said so many things. */
async function chat(n: number) {
  const t = await town(), m: Person = await on.on(t.w, MAYA, { hand: true }), tom = await t.w.pair(MAYA, TOM), his = await t.on(TOM), path = `/people/chat/${tom}`, ids: string[] = []; await m.context().addInitScript(() => { sessionStorage.setItem('pretend.native', '14'); }); await m.context().addInitScript(standIn);
  const say = async (from: number, to: number) => { for (let i = from; i < to; i++) await his.h.say(tom, { t: `Said ${i}` }); }, first = Math.min(n, 5), lines = () => his.h.shown.talk(tom).talk.value.lines; await say(0, first); const release = his.h.shown.talk(tom).use(); for (let i = 0; i < 50 && lines().length < first; i++) await m.waitForTimeout(100); ids.push(...lines().map((l) => l.id)); await say(first, n);
  const press = (at: string, id: string, value?: string) => m.evaluate(([at, id, value]) => pretend.says({ t: 'press', at, id, ...(value === undefined ? {} : { value }) }), [at, id, value] as const), told = (at: string) => m.evaluate((x) => pretend.papers[x], at);
  const once = async (at: string, good: (x: Paper) => unknown = () => true): Promise<Paper> => { let x: Paper | null | undefined; for (let i = 0; i < 75; i++) { x = await told(at); assert.notEqual(x === null && at !== OVER, true, `${at} was given up to the web’s page`); if (x && !x.waiting && good(x)) return x; await m.waitForTimeout(200); } assert.fail(`${at} stayed as ${JSON.stringify(x)?.slice(0, 900)}`); };
  return { t, m, tom, his, path, ids, press, told, once, end: async () => { release(); await his.gone(); t.end(); await m.done(); } };
}
test('opened at one message it’s there and lit, and what’s after is read on from it, down to the newest', { timeout: 170_000 }, async () => {
  const { m, path, ids, press, once, end } = await chat(150); try {
    await m.at(`${path}?at=${ids[3]}`); let x = await once(path, (y) => part(y, 'talk')?.at); isPaper(x); assert.equal(part(x, 'talk')!.at, ids[3]); assert.ok(said(x).includes('Said 3') && !said(x).includes('Said 149'), said(x).join()); assert.ok(part(x, 'talk')!.later);
    for (let i = 0; i < 6 && part(x, 'talk')!.later; i++) { const was = said(x).at(-1); await press(path, 'later:more'); x = await once(path, (y) => said(y).at(-1) !== was); } assert.equal(said(x).at(-1), 'Said 149'); assert.equal(part(x, 'talk')!.later, undefined);
    await m.at(`${path}?at=${ids[3]}`); await once(path, (y) => part(y, 'talk')?.later); await press(path, 'newest'); await once(path, (y) => said(y).at(-1) === 'Said 149' && !part(y, 'talk')!.later); assert.equal(await m.evaluate(() => location.search), '');
  } finally { await end(); }
});
test('looking through it, picking several, changing one, and about it are the app’s own', { timeout: 170_000 }, async () => {
  const { m, path, press, once, told, end } = await chat(4); try {
    await m.at(path); let x = await once(path, (y) => said(y).length === 4 && part(y, 'field')); await press(path, 'say', 'I’ll bring the tube'); x = await once(path, (y) => said(y).includes('I’ll bring the tube')); const mine = part(x, 'talk')!.items.find((i) => i.text === 'I’ll bring the tube')!.id;
    await m.evaluate((to) => whole.go(to), `${path}?do=edit&at=${mine}`); const edit = await once(OVER, (y) => /Change/.test(y.title)); assert.equal(edit.shape, 'f'); await press(OVER, 'close'); await m.evaluate((to) => whole.go(to), `${path}?find=1`); await once(path, (y) => y.parts.some((p) => p.k === 'rows' && p.find)); await press(path, 'find', 'tube'); await once(path, (y) => JSON.stringify(y).includes('bring the tube'));
    await m.evaluate((to) => whole.go(to), `${path}?do=pick&at=${mine}`); x = await once(path, (y) => y.parts.some((p) => p.k === 'rows')); isPaper(x); await m.evaluate((to) => whole.go(to), `${path}/about?from=notice`); x = await once(`${path}/about`); isPaper(x); assert.equal(x.title, 'Tom Reyes'); assert.equal(await told(OVER), null);
    // (gone to from there, looking through it has the chat's own address, and Back's to the chat as it was)
    await m.at(path); await once(path, (y) => part(y, 'field')); await m.evaluate((to) => whole.go(to), `${path}/about`); await once(`${path}/about`); await press(`${path}/about`, 'find'); await once(path, (y) => y.parts.some((p) => p.k === 'rows' && p.find));
    assert.equal(await m.evaluate(() => pretend.stays), true, 'Back only changes what’s asked of the page that’s here'); await m.evaluate(() => pretend.says({ t: 'back' })); await once(path, (y) => part(y, 'field')); assert.equal(await m.evaluate(() => location.pathname + location.search), path);
  } finally { await end(); }
});
test('everything that can be sent is over its box, and each opens a sheet with a shape', { timeout: 170_000 }, async () => {
  const { m, path, press, once, told, end } = await chat(2), out: string[] = []; try {
    await m.at(`${path}?whole=1`); const x = await once(path, (y) => y.parts.some((p) => p.k === 'tray')), tray = x.parts.find((p) => p.k === 'tray') as unknown as { tools: Act[]; open?: boolean }; assert.equal(tray.open, true); await m.waitForFunction(() => !location.search);
    for (const [at, acts] of [[path, tray.tools.filter((a) => !/pictures|camera|once|file$/.test(a.id))], [`${path}/about`, ['plan:event', 'check', 'end', 'block', 'report'].map((id): Act => ({ id, label: id }))]] as const) { if (at !== path) { await m.evaluate((to) => whole.go(to), at); await once(at); } for (const a of acts) { if (a.off) continue; await press(at, a.id); let o: Paper | null = null; for (let i = 0; i < 20 && !(o && !o.waiting && o.parts.length); i++) { await m.waitForTimeout(150); o = await told(OVER) ?? null; } out.push(`${a.label}: ${o ? `${o.shape ?? '-'} "${o.title}" [${all(o.parts).map((q) => q.k).join(' ')}]` : 'nothing'}`); await press(OVER, 'close'); await m.waitForTimeout(500); } }
    assert.ok(out.every((l) => !/: (-|nothing)/.test(l)), `\n  ${out.join('\n  ')}`);
  } finally { await end(); }
});
test('looking for somebody from People, or for what they said, is the app’s own page', { timeout: 170_000 }, async () => {
  const { m, tom, press, once, end } = await chat(4), at = '/people', found = (x: Paper, id: string) => x.parts.flatMap((p) => p.k === 'found' && p.id === id ? p.rows : []); try {
    await m.at(at); let x = await once(at, (y) => y.acts?.some((a) => a.id === 'find')); const to = x.acts!.find((a) => a.id === 'find')!.href!; await m.evaluate((u) => whole.go(u), to); x = await once(at, (y) => part(y, 'find')); isPaper(x); assert.equal(x.title, 'Find someone'); assert.equal(part(x, 'find')!.first, true); assert.equal(x.up!.href, '/people');
    await press(at, 'find', 'tom'); x = await once(at, (y) => found(y, 'people').length); isPaper(x); assert.match(found(x, 'people')[0]!.title, /^Tom/); await press(at, 'find', 'said 3'); x = await once(at, (y) => found(y, 'chats').length); isPaper(x); assert.ok(found(x, 'chats')[0]!.href.startsWith(`/people/chat/${tom}?at=`), found(x, 'chats')[0]!.href);
    await press(at, 'find', 'zebra'); x = await once(at, (y) => y.parts.some((p) => p.k === 'none')); isPaper(x); assert.ok(JSON.stringify(x).includes('zebra'));
  } finally { await end(); }
});
