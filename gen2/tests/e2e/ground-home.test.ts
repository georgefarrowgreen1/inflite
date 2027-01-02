// What the shell does about InFlite's addresses, in a real browser with everything InFlite answers pretended: one from before, one that isn't InFlite's
// any more, one that's InFlite's now, and the line for when InFlite itself doesn't answer. What's still to come is pretended too, and so is the table
// of old addresses, so this goes on saying what the shell does once each of them is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { join, resolve } from 'node:path';
import { build, type Plugin } from 'esbuild'; import type { Browser, Page } from 'playwright';
import { facts } from '../../tools/build.mjs'; import { launch } from '../../tools/browser.mjs'; import { lookAt } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os';

type Home = { go(to: string): void; who(): string | undefined; come(): Promise<void>; keep(k: string, v: unknown): Promise<void>; kept(k: string): Promise<unknown>; seen: string[]; looked: number; hold(why: string | null): void; elsewhere(): void };
declare global { var home: Home }
const root = resolve(import.meta.dirname, '../..'), src = join(root, 'app/src'), HOME = 'https://in.example', EARLY = 'https://2.in.example', LIST = '/library?kind=note';
/** What each file to come gives, once `made` names it. */
const PRETEND: Record<string, string> = {
  'screens/contact.tsx': `export default made('contact') && (() => <Title title="Write to us" />);`, 'screens/stayed.tsx': `export default made('stayed') && (({ params }) => <Title title={'Left: ' + params.what} />);`,
  'screens/welcome.tsx': `export default ({ params }) => <Title title={'The way in: ' + params.step} />;`, 'screens/leaving.tsx': `export default made('leaving') && (() => <Title title="Your account goes on 5 January" />);`,
  'screens/library.tsx': `export default () => <Title title="Library" />;`, 'screens/note.tsx': `export default ({ params }) => <Title title={'Note ' + params.id} />;`, 'screens/item.tsx': `export const RemoveSheet = () => null; export default ({ params }) => <Title title={'Item ' + params.id} />;`,
  'screens/settings/people.tsx': `export const People = made('people') && (() => <Text>Everyone</Text>), usePeople = (on) => on && made('people') ? '4 people, 1 invited' : null;`, 'screens/settings/first.tsx': `export const First = made('people') && (() => <Text>What’s left</Text>);`,
  'parts/known.tsx': `export default made('known') && (({ unsent, children }) => { const [ours, set] = useState(false); useEffect(() => { const t = setTimeout(() => set(true), 50); return () => clearTimeout(t); }, []); if (ours && made('bad')) throw new Error('no'); return ours ? <Banner>{'InFlite isn’t answering, with ' + unsent + ' to send'}</Banner> : children; });`,
  'parts/moved-on.tsx': `export default made('moved') && (() => <Sheet title="InFlite lives there now" onClose={() => {}}><Text>Sending 2 things first</Text></Sheet>); export const MovedLine = () => made('moved') ? <Banner>One line</Banner> : null;`,
};
const TABLE = `export const oldPlace = (app, path, hash) => ({ '': path === '/roof/life/x' ? { to: '/library' } : path === '/tracker/' ? { left: 'pigeons' } : ['/hive', '/atlas'].includes(path) ? { to: '/ask' } : null, '#files': { to: '/library' }, '#x': { to: path === '/weather' ? '/weather?lat=1&lon=2' : path }, ...Object.fromEntries(['a', 'b'].map((ref) => ['#item=' + ref, { find: { part: 'notes', ref }, else: '${LIST}' }])), '#conversations=a': { left: 'hive' }, '#reset=x': { away: '/auth/#reset=x' } })[hash] ?? null;`;
const pretend: Plugin = { name: 'pretend', setup(b) {
  b.onResolve({ filter: /contract\/old\.ts$/ }, () => ({ path: 'table', namespace: 'pretend' })); b.onLoad({ filter: /.*/, namespace: 'pretend' }, () => ({ contents: TABLE, loader: 'js' }));
  b.onLoad({ filter: /app[\\/]src[\\/]left[\\/]find\.ts$/ }, ({ path }) => ({ contents: `export const begin = async () => { globalThis.home.looked++; }; export { early, found } from './names.ts';`, resolveDir: join(path, '..'), loader: 'js' }));
  // (the iPhone app's own pages ask the screens for more than is pretended here, and a browser never fetches them)
  b.onLoad({ filter: /app[\\/]src[\\/]native[\\/]pages\.ts$/ }, () => ({ contents: `export const PAGES = {};`, loader: 'js' }));
  b.onLoad({ filter: /app[\\/]src[\\/].*\.tsx$/ }, ({ path }) => { const p = PRETEND[path.slice(src.length + 1).replaceAll('\\', '/')]; return p ? { loader: 'tsx', resolveDir: join(path, '..'), contents: `import { useEffect, useState } from 'preact/hooks'; import { Banner, Sheet, Text, Title } from '@inflite/ui'; const made = (n) => globalThis.made?.includes(n) ? true : null;\n${p}` } : null; });
} };
/** `seen` is every title there's been: what was drawn before the right one. (A screen that's on its way has a name of its own.) */
const ENTRY = `import { go } from './app/src/router.ts'; import { kept, me, signedIn, state } from './app/src/data.ts'; import { holding } from './app/src/parts/hold.ts';
  globalThis.home = { go, seen: [], looked: 0, who: () => state.value === 'opening' ? undefined : me.value?.name ?? 'nobody', come: async () => { await signedIn(await (await fetch('/v2/me?in')).json()); }, keep: (k, v) => kept.set(k, v), kept: (k) => kept.get(k), hold: (why) => { holding.value = why; }, elsewhere() { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { t: 'elsewhere' } })); } };
  new MutationObserver(() => { const t = document.querySelector('h1')?.textContent; if (t && t !== home.seen.at(-1)) home.seen.push(t); }).observe(document, { subtree: true, childList: true, characterData: true }); await import('./app/src/main.tsx');`;

let b: Browser, files: Map<string, Uint8Array>, html = ''; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'ground-home-'));
before(async () => {
  const [js, css] = await Promise.all([
    build({ absWorkingDir: root, stdin: { contents: ENTRY, resolveDir: root, loader: 'ts' }, bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"' }, outdir: '/a', chunkNames: '[name]-[hash]', write: false, plugins: [pretend, facts], external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }),
    build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' })]);
  files = new Map(js.outputFiles.map((f) => [f.path, f.contents])); html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/stdin.js"></script></body></html>`;
  b = await launch();
}, { timeout: 90_000 });
after(async () => { await b?.close(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const MAYA = { account: 'acc_maya', name: 'Maya Lind', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, epoch: 1, fresh: false, created: '2026-12-01T09:00:00Z' };
interface World { made?: string[]; who?: object | null; site?: string; phone?: boolean; /** what the old thing is now; 'busy' when it can't be said */ found?: string | null; /** what never comes */ stuck?: RegExp }
async function at(path: string, w: World = {}) {
  const { made = [], who = {}, site = HOME, phone = false } = w, c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'block' }), errors: string[] = [], down = { on: false }, asked: string[] = []; let loads = 0, come = false;
  const no = (status: number, code: string, message: string) => ({ status, contentType: 'application/json', body: JSON.stringify({ error: { code, message, request: 'r' } }) }), yes = (x: unknown) => ({ contentType: 'application/json', body: JSON.stringify(x) });
  await c.route('**/*', (r) => { const u = new URL(r.request().url()), api = u.pathname.startsWith('/v2/'); if (u.origin !== site || w.stuck?.test(u.pathname) || api && down.on) return r.abort(); const f = files.get(u.pathname);
    if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) }); if (u.pathname.startsWith('/auth')) return r.fulfill({ contentType: 'text/html', body: '<h1>The older page</h1>' }); if (!api) { if (r.request().resourceType() === 'document') loads++; return r.fulfill({ contentType: 'text/html', body: html }); }
    // (once they've come in they're in: InFlite asks again who it is each time its stream opens)
    if (u.search === '?in') come = true;
    if (u.pathname === '/v2/me') return r.fulfill(who || come ? yes({ ...MAYA, ...who }) : no(401, 'signed_out', 'Sign in to go on.')); if (u.pathname === '/v2/spaces') return r.fulfill(yes({ spaces: [] })); if (u.pathname === '/v2/connections') return r.fulfill(yes({ connections: [] }));
    if (u.pathname === '/v2/left/find') { asked.push(u.search); return r.fulfill(w.found === 'busy' || w.found === undefined ? no(503, 'busy', 'Try again in a minute.') : yes({ to: w.found })); } return r.fulfill(no(503, 'busy', 'Try again in a minute.')); });
  await c.routeWebSocket('**/*', () => {}); await c.addInitScript((m) => { (globalThis as { made?: string[] }).made = m; }, made);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(site + path);
  return Object.assign(p, { errors, down, asked, loads: () => loads, ready: () => p.waitForFunction(() => !!globalThis.home && home.who() !== undefined), where: () => { const u = new URL(p.url()); return u.pathname + u.search + u.hash; } });
}
const heading = (p: Page, name: string) => p.getByRole('heading', { name, exact: true }).first().waitFor(), seen = (p: Page) => p.evaluate(() => home.seen);
/** Long enough for something that shouldn't happen to have happened. */
const wait = (p: Page, ms: number) => p.waitForTimeout(ms);

test('an old address opens what it is now, and is never seen as something else first', { timeout: 90_000 }, async () => {
  for (const [from, title, to] of [['/#files', 'Library', '/library'], ['/today/#files', 'Library', '/library'], ['/hive/#conversations=a', 'Left: hive', '/stayed/hive'], ['/tracker/', 'Left: pigeons', '/stayed/pigeons'], ['/roof/life/x', 'Library', '/library'], ['/notes/', 'Library', LIST], ['/library/', 'Library', '/library'], ['/library/?kind=note', 'Library', LIST]] as const) {
    const p = await at(from, { made: ['stayed'] }); await heading(p, title); assert.equal(p.where(), to, from); assert.deepEqual((await seen(p)).filter((x) => x !== 'Not here now'), [title], from); assert.deepEqual(p.errors, []); await p.context().close();
  }
  // (one that means nothing to the table is only a page's own name. One that's still the older InFlite's is opened there, with nothing drawn here)
  const p = await at('/mail/#nothing-known'); await p.ready(); assert.equal(p.where(), '/mail'); await p.evaluate(() => home.go('/files/#nothing-known')); await heading(p, 'Library'); assert.equal(p.where(), '/library?kind=file'); const q = await at('/chats/in/#reset=x'); await heading(q, 'The older page'); assert.equal(q.where(), '/auth/#reset=x');
  const two = await at('//library.example/ask'); await heading(two, 'Nothing here'); assert.equal(two.where(), '/library.example/ask', 'two slashes aren’t another site'); assert.deepEqual(two.errors, []); await two.evaluate(() => home.go('https://in.example//library/')); await heading(two, 'Library'); assert.equal(two.where(), '/library');
  const s = await at('/#files', { stuck: /\/old-/ }); await s.ready(); assert.equal(s.where(), '/', 'the table couldn’t be fetched'); await s.evaluate(() => home.go('/notes/#item=a')); await heading(s, 'Library'); assert.equal(s.where(), LIST); await s.evaluate(() => home.go('/roof/life/x')); await heading(s, 'Nothing here'); assert.deepEqual([...p.errors, ...q.errors, ...s.errors], []);
});
test('an address that’s never been a page of ours is opened once, not for ever', { timeout: 60_000 }, async () => {
  for (const [path, w] of [['/account', {}], ['/account/#reset=y', {}], ['/hive/#conversations=a', { stuck: /\/old-/ }]] as const) { const p = await at(path, w); await wait(p, 400); assert.equal(p.loads(), 1, path); await heading(p, 'Nothing here'); assert.deepEqual(p.errors, []); }
});
test('one thing among many opens beside its list once it’s found', { timeout: 60_000 }, async () => {
  const p = await at('/notes/#item=a', { found: '/note/itm_1' }); await heading(p, 'Note itm_1'); assert.equal(p.where(), '/note/itm_1'); assert.deepEqual(p.asked, ['?part=notes&ref=a']); assert.equal((await seen(p))[0], 'Library'); assert.equal(await p.locator('.i-pane[data-open]').count(), 1);
  await p.goBack(); await p.locator('.i-pane[data-open]').waitFor({ state: 'detached' }); assert.equal(p.where(), LIST, 'its list is what’s beneath it');
  const gone = await at('/notes/#item=a', { found: null }); await gone.getByText('What that link opened isn’t here any more.').waitFor(); assert.equal(gone.where(), LIST); const busy = await at('/notes/#item=a', { found: 'busy' }); await busy.getByText('Try again in a minute.').first().waitFor(); assert.equal(busy.where(), LIST); const off = await at('/notes/#item=a', { stuck: /left\/find/ }); await off.getByText('That link can’t be looked up without a connection. Open it again when you’re back.').waitFor(); assert.equal(off.where(), LIST); assert.deepEqual([...p.errors, ...gone.errors, ...busy.errors, ...off.errors], []);
});
test('one of ours that something put a # after keeps what it asks for', { timeout: 60_000 }, async () => {
  const p = await at('/people?show=chats#x'); await p.ready(); assert.equal(p.where(), '/people?show=chats'); await p.evaluate(() => home.go('/weather?lat=1&lon=2&label=Lewes#x')); await p.waitForFunction(() => location.pathname === '/weather'); assert.equal(p.where(), '/weather?lat=1&lon=2&label=Lewes');
  await p.evaluate(() => home.go('/weather?lat=1&lon=2&name=Lewes#x')); await p.waitForFunction(() => location.search === '?lat=1&lon=2'); assert.equal(p.where(), '/weather?lat=1&lon=2', 'the first one’s own way of saying it is the table’s to read'); assert.deepEqual(p.errors, []);
});
test('a guest isn’t told off for a link, and nothing’s asked that they’d be refused', { timeout: 60_000 }, async () => {
  const p = await at('/notes/#item=a', { who: { role: 'guest' }, found: '/note/itm_1' }); await p.getByText('What that link opened isn’t here any more.').waitFor(); assert.equal(p.where(), LIST); assert.deepEqual(p.asked, []); assert.deepEqual(p.errors, []);
});
test('someone who has to sign in first still gets to it, and someone who’s gone on isn’t brought back', { timeout: 60_000 }, async () => {
  const p = await at('/notes/#item=a', { who: null, found: '/note/itm_1' }); await heading(p, 'The way in: undefined'); assert.equal(p.where(), LIST, 'where they were going, for the way in to keep'); assert.deepEqual(p.asked, []);
  await p.evaluate(() => home.go('/signin')); await heading(p, 'The way in: signin'); await p.evaluate(() => home.come()); await wait(p, 200); assert.deepEqual(p.asked, []); await p.evaluate((x) => home.go(x), LIST); await heading(p, 'Note itm_1');
  const q = await at('/notes/#item=a', { who: null, found: '/note/itm_1' }); await heading(q, 'The way in: undefined'); await q.evaluate(() => home.go('/weather')); await q.evaluate(() => home.come()); await q.evaluate((x) => home.go(x), LIST); await heading(q, 'Library'); await wait(q, 300); assert.deepEqual(q.asked, []); assert.deepEqual([...p.errors, ...q.errors], []);
});
test('whatever was opened last is what’s shown, however long the table of old ones takes', { timeout: 60_000 }, async () => {
  const p = await at('/', { found: '/note/itm_1' }); await p.ready(); await p.evaluate(() => { home.go('/notes/#item=a'); home.go('/weather'); }); await wait(p, 300); assert.equal(p.where(), '/weather'); await p.evaluate((x) => home.go(x), LIST); await heading(p, 'Library'); await wait(p, 200); assert.deepEqual(p.asked, [], 'nor is it opened later');
  const q = await at('/', { found: '/note/itm_1' }); await q.ready(); await q.evaluate(() => { home.go('/#files'); home.go('/notes/#item=a'); home.go('/notes/#item=b'); }); await heading(q, 'Note itm_1'); assert.deepEqual(q.asked, ['?part=notes&ref=b']); await q.goBack(); await q.waitForFunction(() => location.pathname === '/library'); await q.goBack(); await q.waitForFunction(() => location.pathname === '/');
  // (from its own list, which is there already)
  await q.evaluate((x) => home.go(x), LIST); await heading(q, 'Library'); await q.evaluate(() => home.go('/notes/#item=a')); await heading(q, 'Note itm_1'); assert.deepEqual([...p.errors, ...q.errors], []);
});
test('one that’s opened while InFlite is open goes the same way, and Back goes past it', { timeout: 60_000 }, async () => {
  const p = await at('/'); await p.ready(); await p.evaluate(() => home.go('/#files')); await heading(p, 'Library'); assert.equal(p.where(), '/library'); await p.goBack(); await p.waitForFunction(() => location.pathname === '/');
  // (a bookmark for the page that's open already: a browser changes the address, and loads nothing)
  await p.evaluate(() => { location.hash = '#files'; }); await p.waitForFunction(() => location.pathname === '/library'); assert.equal(p.loads(), 1); await p.goBack(); await p.waitForFunction(() => location.pathname === '/' && !location.hash);
  await p.evaluate(() => home.go('/atlas')); await p.waitForFunction(() => location.pathname === '/ask'); assert.equal(p.loads(), 1); await p.goBack(); await p.evaluate(() => home.go('/hive')); await p.waitForFunction(() => location.pathname === '/ask'); await p.ready(); await p.evaluate(() => home.go('/auth/')); await heading(p, 'The older page'); assert.deepEqual(p.errors, []);
});
test('getting in touch, and what stayed behind, are for anyone; until they’re made there’s nothing there', { timeout: 60_000 }, async () => {
  for (const who of [null, {}]) {
    const p = await at('/contact', { who }); await p.ready(); for (const path of ['/contact', '/stayed/hive']) { await p.evaluate((x) => home.go(x), path); await heading(p, 'Nothing here'); }
    const q = await at('/contact', { who, made: ['contact', 'stayed'] }); await heading(q, 'Write to us'); assert.equal(await q.locator('nav').count(), 0); await q.ready(); await q.evaluate(() => home.go('/stayed/hive')); await heading(q, 'Left: hive'); assert.ok(await q.locator('nav').count(), 'the places are the way on'); assert.deepEqual([...p.errors, ...q.errors], []);
  }
  const p = await at('/', { made: ['contact', 'leaving'], who: { leaves: '2027-01-05T03:41:00Z' } }); await heading(p, 'Your account goes on 5 January'); await p.evaluate(() => home.go('/contact')); await heading(p, 'Write to us'); await p.evaluate(() => home.go('/welcome/stop#a.b')); await heading(p, 'The way in: stop'); await p.evaluate(() => home.go('/welcome/back#a.b')); await heading(p, 'Your account goes on 5 January'); assert.deepEqual(p.errors, []);
});
test('people are in Settings for whoever runs InFlite, and nobody else', { timeout: 60_000 }, async () => {
  const p = await at('/settings/people', { made: ['people'], who: { role: 'owner' } }); await p.getByText('Everyone', { exact: true }).waitFor(); const row = p.locator('#main .i-li', { has: p.getByRole('link', { name: 'People', exact: true }) }); assert.match((await row.textContent())!, /4 people, 1 invited/); assert.equal(await row.getAttribute('data-on'), 'true');
  assert.deepEqual((await lookAt(p, 'wide', 'people', out)).wrong, []); await p.evaluate(() => home.go('/settings/people/first')); await p.getByText('What’s left').waitFor(); await heading(p, 'The older InFlite'); assert.equal(await row.getAttribute('data-on'), 'true');
  for (const [made, who] of [[['people'], {}], [['people'], { role: 'guest' }], [[], { role: 'owner' }]] as const) { const q = await at('/settings/people', { made: [...made], who }); await q.ready(); for (const part of ['people', 'people/first']) { await q.evaluate((x) => home.go(`/settings/${x}`), part); await q.getByText('That setting isn’t here').waitFor(); } assert.equal(await q.locator('#main').getByRole('link', { name: /^People/ }).count(), 0); assert.deepEqual(q.errors, []); } assert.deepEqual(p.errors, []);
});
test('when nothing can be reached, it’s said whose fault that is once it’s known', { timeout: 60_000 }, async () => {
  for (const [made, says] of [[[], 'You’re offline. This is what InFlite knew last.'], [['known'], 'InFlite isn’t answering, with 0 to send'], [['known', 'bad'], 'You’re offline. This is what InFlite knew last.']] as const) {
    const p = await at('/library', { made: [...made] }); await p.ready(); p.down.on = true; await p.evaluate(() => fetch('/v2/me').catch(() => {})); await p.evaluate(() => { dispatchEvent(new Event('offline')); }); await p.locator('.i-banner').first().waitFor(); await wait(p, 300); assert.deepEqual(await p.locator('.i-banner').allTextContents(), [says]); assert.deepEqual(p.errors, []);
    if (made.length === 1) assert.deepEqual((await lookAt(p, 'wide', 'not-answering', out)).wrong, []); await p.evaluate(() => { dispatchEvent(new Event('online')); });
  }
});
test('the address InFlite had first says so over anything, and every other one looks for what was left on the device', { timeout: 60_000 }, async () => {
  for (const [path, who] of [['/library', {}], ['/join#abcdefgh', null]] as const) { const p = await at(path, { made: ['moved'], site: EARLY, who }); await p.getByRole('dialog', { name: 'InFlite lives there now' }).waitFor(); assert.equal(p.where(), path); await wait(p, 300); assert.equal(await p.evaluate(() => home.looked), 0); assert.deepEqual(p.errors, []); }
  const p = await at('/settings', { made: ['moved'], site: EARLY }); await p.locator('#main').getByText('One line').waitFor(); const q = await at('/library', { made: ['moved'] }); await q.waitForFunction(() => globalThis.home?.looked === 1); assert.equal(await q.getByRole('dialog').count(), 0); assert.deepEqual([...p.errors, ...q.errors], []);
});
test('an address that’s been given back opens what’s there now, but not under someone who’s in the middle of something', { timeout: 60_000 }, async () => {
  const p = await at('/library'); await p.ready(); await heading(p, 'Library'); await p.evaluate(async () => { const i = document.body.appendChild(document.createElement('input')); i.focus(); await home.keep('draft:itm_1', [1]); home.elsewhere(); }); await wait(p, 2600); assert.equal(p.loads(), 1, 'writing');
  // (what's still to be sent can't be from here any more. It stays on this device, and doesn't hold anyone in an InFlite nothing answers)
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => { (document.activeElement as HTMLElement).blur(); })]); assert.equal(p.loads(), 2); await p.ready(); assert.deepEqual(await p.evaluate(() => home.kept('draft:itm_1')), [1]);
  await p.ready(); await Promise.all([p.waitForEvent('load'), p.evaluate(() => home.elsewhere())]); assert.equal(p.loads(), 3, 'at once, when there’s nothing to wait for'); assert.deepEqual(p.errors, []);
});
test('an address that’s been given back waits for a ride that’s being recorded, whatever’s on the screen', { timeout: 60_000 }, async () => {
  // (the browser would ask them whether to leave, and a ride isn't to hang on what they answer)
  const p = await at('/library'), asked: string[] = []; p.on('dialog', (d) => { asked.push(d.type()); void d.accept(); }); await p.ready(); await heading(p, 'Library'); await p.locator('#main').click(); await p.evaluate(() => { home.hold('Your ride is being recorded.'); home.elsewhere(); }); await wait(p, 2600); assert.deepEqual([p.loads(), asked], [1, []]);
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => { home.hold(null); })]); assert.deepEqual([p.loads(), asked], [2, []], 'and goes once it’s done'); assert.deepEqual(p.errors, []);
});
