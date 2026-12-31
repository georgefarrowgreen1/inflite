// The app built from the ground up (`can.native` 4): every page it has a design of its own for, said by the real web page for a real household, is one the app
// will take, says nothing it shouldn't, and only ever leads somewhere there is.
import { after, before, beforeEach, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright'; import type { Act, Paper, Part, Row } from '../../app/src/native/paper.ts';
import { isPaper } from '../../app/test/native-good.ts'; import { isOld } from '../../app/src/router.ts';
import { launch } from '../../tools/browser.mjs'; import { PHONE } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { standIn } from './pretend.ts';
import type {} from './hands.ts';

const OUT = process.env.PAPERS; let s: Stack, b: Browser, c: Scene, p: Page;
before(async () => {
  if (OUT) mkdirSync(OUT, { recursive: true }); s = await stack({ entry: 'tests/e2e/hands.ts', outside: (u) => outside(u), vars: { live: { MOVES: '' } } }); b = await launch(); c = await scene(s, b, { open: ['maya'], context: { ...PHONE } }); p = c.maya.device.page;
  await c.maya.device.context.addInitScript(() => { sessionStorage.setItem('pretend.native', sessionStorage.getItem('pretend.native') ?? '4'); }); await c.maya.device.context.addInitScript(standIn);
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
// (each as if from somewhere of its own: more pages are opened here in a minute than anyone would)
let visits = 0; beforeEach(async () => { await c.maya.device.context.setExtraHTTPHeaders({ 'cf-connecting-ip': `203.0.113.${++visits}` }); });

const all = (ps: Part[]): Part[] => ps.flatMap((x) => [x, ...('parts' in x ? all(x.parts ?? []) : [])]);
async function paper(path: string, is: (x: Paper) => boolean = () => true): Promise<Paper> {
  await p.goto(path); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); let was = '', now = '';
  for (let i = 0; i < 100; i++) { now = await p.evaluate((at) => JSON.stringify(pretend.papers[at] ?? null), path); const x = JSON.parse(now) as Paper | null; if (x && !x.waiting && now === was && is(x)) return x; was = now; await p.waitForTimeout(150); }
  throw new Error(`nothing for ${path}: ${now.slice(0, 500)}`);
}
/** Everywhere on it that leads somewhere in InFlite. */
const leads = (x: unknown): string[] => !x || typeof x !== 'object' ? [] : Array.isArray(x) ? x.flatMap(leads) : Object.entries(x).flatMap(([k, v]) => k === 'href' && typeof v === 'string' ? [v] : leads(v));
const twice = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);
function good(at: string, x: Paper, read = false): void {
  if (OUT) writeFileSync(`${OUT}/${at.replace(/\W+/g, '-') || 'today'}.json`, JSON.stringify(x, null, 1)); const json = JSON.stringify(x);
  isPaper(x, read); assert.doesNotMatch(json, /undefined|\[object|NaN|Invalid Date/); assert.ok(Buffer.byteLength(json) < 256_000); assert.deepEqual(twice(all(x.parts).map((y) => y.id)), [], 'the same id twice');
  for (const to of new Set(leads(x))) if (to.startsWith('/')) assert.ok(!isOld(to), `${at} leads to ${to}`); assert.deepEqual(c.maya.device.errors.splice(0), []);
}
const kinds = (x: Paper) => new Set(all(x.parts).map((y) => y.k)), acts = (x: Paper): Act[] => [...x.acts ?? [], ...all(x.parts).flatMap((q) => 'acts' in q ? q.acts ?? [] : [])], rows = (x: Paper): Row[] => all(x.parts).flatMap((q) => q.k === 'list' ? q.rows : []);

test('today, any other day, the week and the month are one place, further away and nearer', { timeout: 90_000 }, async () => {
  const today = await paper('/'); good('/', today); assert.equal(today.look, 'full'); assert.match(today.up!.href, /^\/week/); const day = await paper(`/day/${c.today}`).catch(() => null); if (day) good('/day', day);
  const week = await paper('/week'); good('/week', week); assert.equal(week.look, 'plain'); assert.match(week.up!.href, /^\/month/); assert.ok(kinds(week).has('days')); const month = await paper('/month'); good('/month', month); assert.ok(kinds(month).has('month'));
  for (const x of [week, month]) for (const id of ['before', 'after']) { const to = acts(x).find((a) => a.id === id)?.href; assert.ok(to, `${x.at}: ${id}`); good(to, await paper(to)); }
});
test('a page about one thing begins with that thing', { timeout: 110_000 }, async () => {
  for (const [at, kind] of [[`/item/${c.ids.dental}`, 'event'], [`/item/${c.ids.supper}`, null], [`/item/${c.ids.callNan}`, 'event'], [`/item/${c.ids.passport}`, null], [`/people/${c.ids.tomPerson}`, 'person'], [`/trip/${c.ids.lisbon}`, 'trip']] as const) { const x = await paper(at); good(at, x); assert.ok(x.title.trim()); if (kind) assert.equal(x.hero?.sort, kind, `${at}: ${JSON.stringify(x).slice(0, 300)}`); }
});
test('the places in the menu, and what’s kept in them', { timeout: 110_000 }, async () => {
  for (const at of ['/people', '/fitness', '/library', '/money', '/mail', '/settings', '/weather', '/ask', '/fitness/routes', '/fitness/season', `/fitness/routes/${c.ids.route}`]) good(at, await paper(at));
  for (const at of [`/note/${c.ids.note}`, `/list/${c.ids.shopping}`]) good(at, await paper(at), true);
  // (Fitness is a place of its own now, so there's nowhere up from it)
  assert.equal((await paper('/fitness')).up, undefined);
});
test('an app that can draw it has the weather a day at a time, and another day pressed is all about that day', { timeout: 60_000 }, async () => {
  const older = await paper('/weather'); assert.ok(!kinds(older).has('sky')); await p.evaluate(() => { sessionStorage.setItem('pretend.native', '5'); });
  try {
    const skyOf = (x: Paper) => x.parts.find((q) => q.k === 'sky'), x = await paper('/weather', (y) => Boolean(skyOf(y))); good('/weather', x); const was = skyOf(x)!, next = was.days[1]!;
    assert.equal(was.on, was.days[0]!.day); assert.ok(was.days.length > 4); assert.ok(kinds(x).has('dials'));
    await p.evaluate((date) => { pretend.says({ t: 'press', at: '/weather', id: 'day', value: date }); }, next.day);
    await p.waitForFunction((date) => pretend.papers['/weather']?.parts.some((q) => q.k === 'sky' && q.on === date), next.day); const now = await p.evaluate(() => pretend.papers['/weather']!); good('/weather/next', now);
    const its = skyOf(now)!; /* (not its title: two days can be as warm as each other) */ assert.ok(its.at! >= 24, 'it opens at an hour of that day'); assert.notDeepEqual(all(now.parts).filter((q) => q.k === 'dials'), all(x.parts).filter((q) => q.k === 'dials')); assert.equal(await p.evaluate(() => location.pathname), '/weather');
  } finally { await p.evaluate(() => { sessionStorage.setItem('pretend.native', '4'); }); }
});
test('an app that can draw it has Fitness begin with one answer for today, and every door opens', { timeout: 60_000 }, async () => {
  await p.evaluate(() => { sessionStorage.setItem('pretend.native', '9'); });
  try {
    const x = await paper('/fitness', (y) => y.parts[0]?.k === 'land'); good('/fitness', x); assert.ok(kinds(x).has('doors')); assert.ok(!kinds(x).has('hills')); const land = x.parts[0] as Extract<Part, { k: 'land' }>; assert.ok(land.title.trim() && land.about.includes(land.title));
    const doors = x.parts.find((q) => q.k === 'doors') as Extract<Part, { k: 'doors' }>; assert.ok(doors.items.length >= 5); for (const d of doors.items.filter((q) => q.href !== '/astra')) { const its = await paper(d.href); assert.doesNotMatch(its.title, /nothing here/i, d.href); }
  } finally { await p.evaluate(() => { sessionStorage.setItem('pretend.native', '4'); }); }
});
test('a heart nobody’s set up says how to, and isn’t a page that isn’t there', { timeout: 40_000 }, async () => { const x = await paper('/fitness/heart'); good('/fitness/heart', x); assert.doesNotMatch(x.title, /nothing here/i); });
test('a letter in plain words keeps its lines', { timeout: 60_000 }, async () => {
  const mail = await paper('/mail', (x) => rows(x).length > 0), to = rows(mail).map((r) => r.href).filter((h): h is string => !!h?.startsWith('/mail/msg_')); assert.ok(to.length, JSON.stringify(mail).slice(0, 600)); let lines = 0;
  for (const at of to.slice(0, 4)) { const x = await paper(at.split('?')[0]!); good(at, x); assert.deepEqual(x.acts?.map((a) => a.label), ['Archive', 'Bin', 'More'], at); assert.ok(rows(x).some((r) => r.face && r.detail?.includes('@') && r.acts?.length), `who it’s from: ${JSON.stringify(x.parts).slice(0, 400)}`); if (/See you[^"]*\\n/.test(JSON.stringify(x.parts))) lines++; } assert.ok(lines > 0, 'none of them has a second line');
});
