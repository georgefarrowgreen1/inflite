// Photographs screens as someone in the scene (tests/e2e/scene.ts) sees them, and says what's wrong with each:
//
//   node tools/shots.mjs --port 4400 --out <folder> [--as maya|tom|ada] [--long] [--big] [--offline] [--large] [--twice] [--stay] [--new] / '/item/{dinner}' /library …
//
//   Each path is opened at 390×844, 820×1180 and 1366×860, and photographed in light and dark: item-dinner-phone-light.png…
//   An open item, the week, a chat and Fitness are photographed at 1920×1080 as well, being those that use a large screen differently
//   {dinner}   a name from the scene's ids (its whole list is in <tmp>/inflite2-scene-<port>/scene.json)
//   --long     also the whole of a page that's longer than the phone, in light
//   --big      also the narrowest phone there is, 320 across, with words twice the size
//   --offline  also with no connection, once it's been seen with one: item-dinner-offline-phone-light.png…
//   --large    every one of them at 1920×1080 too
//   --twice    at double resolution (SHOTS_SCALE=2 does the same for the tests' own)
//   --stay     leaves it running, signed in as nobody, with everyone's cookie in scene.json, until it's stopped
//   --new      makes the scene again. Otherwise it's made once for each port and day, and later runs open it with today's code in 3 seconds
//
// Give each builder a port of their own. Two of these run at a time on one machine; the rest wait their turn.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { launch } from './browser.mjs'; import { turn } from './turns.mjs';
import { device } from '../tests/e2e/people.ts'; import { ZONE, outside, scene } from '../tests/e2e/scene.ts'; import { stack } from '../tests/e2e/stack.ts';
import { dayAt } from '../app/src/parts/words.ts';

const root = resolve(import.meta.dirname, '..'), AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
export const SIZES = { phone: { width: 390, height: 844 }, middle: { width: 820, height: 1180 }, wide: { width: 1366, height: 860 }, large: { width: 1920, height: 1080 } }, THEMES = ['light', 'dark'];

/** Those that are something else on a large screen, and so are photographed there. Any other is only the same with more round it. */
const LARGE = /^\/(item|note|list|file|trip|week|fitness|people\/(chat|group))(\/|$)/;
export const sizesOf = (path, large = false) => Object.keys(SIZES).filter((s) => s !== 'large' || large || LARGE.test(path));

/* ---- looking at one page ---- */
/** Waits until nothing on a page is moving. */
const calm = (page) => page.evaluate(() => new Promise((done) => { setTimeout(done, 700); requestAnimationFrame(() => requestAnimationFrame(() => { void Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))).then(done); })); }).then(() => {}));
const loading = () => [...document.querySelectorAll('[role=status][aria-label]')].some((e) => /^(Loading|Opening)/.test(e.ariaLabel));
/** Waits until a page has what it's going to have: nothing loading, nothing newly fetched, nothing moving. */
export async function still(page) {
  await page.evaluate(() => new Promise((done) => { const end = Date.now() + 6000; let had = -1, since = Date.now(); const look = () => {
    const n = performance.getEntriesByType('resource').length, busy = !document.querySelector('h1, h2') || [...document.querySelectorAll('[role=status][aria-label]')].some((e) => /^(Loading|Opening)/.test(e.ariaLabel)); if (n !== had || busy) { had = n; since = Date.now(); }
    if (Date.now() - since > 300 || Date.now() > end) done(); else setTimeout(look, 50); }; look(); })); await calm(page);
}
/** What sticks out sideways: the page itself, a scroller inside it, or something cut off at the edge. */
const sideways = () => {
  const out = [], w = document.documentElement.clientWidth, say = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? `.${e.className.split(' ')[0]}` : ''} “${(e.textContent ?? '').trim().slice(0, 30)}”`, over = document.documentElement.scrollWidth - w; if (over > 0) out.push(`the page, by ${over}px`);
  const rolls = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth && getComputedStyle(x).overflowY !== 'scroll') return true; return false; };
  // (a picture that's cut by the box it's directly in is cropped on purpose. The box is looked at itself)
  const cropped = (e) => e.tagName === 'IMG' && /hidden|clip/.test(getComputedStyle(e.parentElement).overflowX);
  // (and so are words in a line that's shortened with “…”, wherever the rest of them would be)
  const shortened = (e) => { for (let x = e; getComputedStyle(x).display === 'inline'; x = x.parentElement) { const c = getComputedStyle(x.parentElement); if (/hidden|clip/.test(c.overflowX) && (c.textOverflow === 'ellipsis' || c.webkitLineClamp !== 'none')) return true; } return false; };
  for (const e of document.querySelectorAll('main *, #pane *, dialog[open] *, .i-dock *')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('.i-sr, svg') || !(r.right > w + 1 || r.left < -1) || !e.checkVisibility({ visibilityProperty: true }) || rolls(e) || cropped(e) || shortened(e)) continue; out.push(say(e)); if (out.length > 3) break; }
  return out;
};
/** What does once nothing's moving: a map's pins are put in their places a frame or two after the page has changed size. */
const sticking = async (page) => { let out = await page.evaluate(sideways); for (let n = 0; out.length && n < 3; n++) { await calm(page); out = await page.evaluate(sideways); } return out; };
/** Controls a thumb can't reliably hit: under 44px either way, counting what a control's label or a pseudo-element adds. A link in a sentence is let off. */
const small = () => {
  const out = [], top = document.querySelector('dialog[open]') ?? document, over = new CSSStyleSheet();
  // (what floats over a page isn't in the way once it's scrolled. A <style> would be refused by the page's own policy)
  over.replaceSync('.i-dock, .i-toast, .i-toast * { pointer-events: none !important; }'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, over];
  for (const e of top.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=menuitem]')) {
    if (e.disabled || e.closest('[inert]') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: false })) continue; const how = getComputedStyle(e); if (e.matches('a') && how.display === 'inline' && e.closest('p, li, .i-prose')) continue;
    const mine = [e, ...(e.labels ?? [])], first = mine.map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; if (first.width < 2 || first.height < 2 || first.right < 0) continue; if (first.width >= 44 && first.height >= 44) continue;
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const box = mine.map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0], cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const hits = (x, y) => { const at = document.elementFromPoint(x, y); return !!at && mine.some((m) => m === at || m.contains(at)); }, reach = (dx, dy) => { let n = 0; while (n < 22 && hits(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
    const wide = Math.max(box.width, reach(-1, 0) + reach(1, 0) + 1), tall = Math.max(box.height, reach(0, -1) + reach(0, 1) + 1); if (wide < 43.5 || tall < 43.5) out.push(`“${(e.getAttribute('aria-label') || e.textContent || e.labels?.[0]?.textContent || e.name || e.tagName).trim().slice(0, 40)}” ${Math.round(wide)}×${Math.round(tall)}`);
  }
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== over); scrollTo(0, 0); return [...new Set(out)];
};
/** The lime buttons on the screen, or in the sheet that's over it, when there's more than the one there may be. */
const limes = () => { const all = [...([...document.querySelectorAll('dialog[open]')].at(-1) ?? document).querySelectorAll('[data-kind=go]')].filter((e) => !e.closest('[inert]') && e.checkVisibility({ visibilityProperty: true })); return all.length > 1 ? all.map((e) => `“${(e.ariaLabel || e.textContent).trim().slice(0, 30)}”`) : []; };
/** How much of the screen, top to bottom, is for getting about rather than for what's there. (Library's row of apps is what's there.) */
const navigation = () => { const rows = new Set(); for (const e of document.querySelectorAll('nav, [role=tablist], .i-title, .i-back, .i-slim[data-on]')) { if (e.matches('.i-apps') || e.closest('[inert]') || !e.checkVisibility({ visibilityProperty: true })) continue; const r = e.getBoundingClientRect(); for (let y = Math.max(0, Math.floor(r.top)); y < Math.min(innerHeight, r.bottom); y++) rows.add(y); } return Math.round(rows.size / innerHeight * 100); };
const axe = async (page) => { await page.evaluate((s) => { if (!globalThis.axe) (0, eval)(s); }, AXE).catch(async () => { await page.addScriptTag({ content: AXE }); }); return page.evaluate(async () => (await globalThis.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}${v.id === 'color-contrast' ? `. ${v.nodes[0].any[0]?.message ?? ''}` : ''})`)); };

/** Photographs a page as it now is, at one size and in both themes, and says what's wrong: a list of sentences, empty when nothing is. */
export async function lookAt(page, size, name, out, { long = false, big = false } = {}) {
  const wrong = [], note = { taken: 2 }, cdp = await page.context().newCDPSession(page), touch = (on) => cdp.send('Emulation.setTouchEmulationEnabled', { enabled: on, maxTouchPoints: on ? 5 : undefined }); await touch(!/wide|large/.test(size)); await page.setViewportSize(SIZES[size]); await still(page); if (await page.evaluate(loading)) wrong.push(`${size}: still loading after 6 seconds`);
  for (const theme of THEMES) {
    await page.emulateMedia({ colorScheme: theme }); await calm(page); if (await page.evaluate(loading)) await still(page); /* (a map is drawn again for the other theme) */ await page.screenshot({ path: join(out, `${name}-${size}-${theme}.png`) });
    // (words that fade in as they change are faint for a moment, so what's wrong is what still is when nothing's moving)
    let found = await axe(page); if (found.length) { await calm(page); found = await axe(page); } wrong.push(...found.map((x) => `${size} ${theme}: ${x}`));
  }
  await page.emulateMedia({ colorScheme: 'light' }); wrong.push(...(await sticking(page)).map((x) => `${size}: sticks out sideways: ${x}`)); const lime = await page.evaluate(limes); if (lime.length) wrong.push(`${size}: more than one lime button: ${lime.join(', ')}`); if (size !== 'phone') { await touch(false); return { wrong, note }; }
  note.navigation = await page.evaluate(navigation); wrong.push(...(await page.evaluate(small)).map((x) => `phone: under 44px: ${x}`));
  if (long) { const tall = await page.evaluate(() => document.documentElement.scrollHeight); if (tall > SIZES.phone.height) { await page.setViewportSize({ width: 390, height: Math.min(tall, 6000) }); await calm(page); await page.screenshot({ path: join(out, `${name}-phone-long.png`) }); note.taken++; } }
  await page.setViewportSize({ width: 320, height: 640 }); await calm(page); wrong.push(...(await sticking(page)).map((x) => `320px: sticks out sideways: ${x}`));
  if (big) { const letters = (n) => page.evaluate((x) => { document.documentElement.style.fontSize = x; }, n); await letters('200%'); await calm(page); await page.screenshot({ path: join(out, `${name}-big.png`) }); note.taken++; wrong.push(...(await sticking(page)).map((x) => `320px, words twice the size: sticks out sideways: ${x}`)); await letters(''); }
  await page.setViewportSize(SIZES.phone); await touch(false); return { wrong, note };
}
/** The same at the three sizes everything has, for a test that has got a page to where it wants it: assert.deepEqual(await look(page, 'add', out), []). */
export async function look(page, name, out, o) { mkdirSync(out, { recursive: true }); const wrong = []; for (const s of ['wide', 'middle', 'phone']) wrong.push(...(await lookAt(page, s, name, out, o)).wrong); return wrong; }

/* ---- the scene, kept for each port ---- */
const people = ['maya', 'tom', 'ada'];
async function ready({ port, fresh, say }) {
  const dir = join(tmpdir(), `inflite2-scene-${port}`), file = join(dir, 'scene.json'), code = ['tests/e2e/scene.ts', 'tests/e2e/people.ts'].map((f) => statSync(join(root, f)).mtimeMs), read = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
  const url = `http://localhost:${port}`, up = await fetch(url, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false); let kept = read();
  if (up) { if (!kept) throw new Error(`Something else is using port ${port}. Give another with --port.`); say(`Using what’s running on port ${port}, with the code it was started with.`); return { url, kept, stop: async () => {} }; }
  if (fresh || kept?.today !== dayAt(ZONE, Date.now()) || String(kept.code) !== String(code)) { rmSync(dir, { recursive: true, force: true }); kept = null; }
  const s = await stack({ port, state: join(dir, 'state'), app: undefined, entry: 'tests/e2e/hands.ts', outside });
  if (!kept) {
    const b = await launch(); try {
      const c = await scene(s, b); kept = { url, today: c.today, code, ids: c.ids, address: c.address, people: {} };
      // (its key opens in another browser with a recovery key, as it would for anyone)
      for (const p of people) kept.people[p] = { name: c[p].name, account: c[p].account, cookie: c[p].cookie, recovery: await c[p].device.page.evaluate(async () => { const r = await hands.session.newRecovery(); await r.save(); return r.code; }) };
      writeFileSync(file, JSON.stringify(kept, null, 2));
    } catch (e) { await s.stop(); rmSync(dir, { recursive: true, force: true }); throw e; } finally { await b.close(); }
  }
  return { url, kept, stop: () => s.stop() };
}
/** Someone from a kept scene in a new browser, with their account key open. */
async function signedIn(b, { url, kept }, who, twice) {
  const p = kept.people[who], [name, ...value] = p.cookie.split('='), d = await device(b, { url }, { ...(twice ? { deviceScaleFactor: 2 } : {}), storageState: { cookies: [{ name, value: value.join('='), domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax', expires: -1 }], origins: [] } });
  await d.page.evaluate((code) => hands.session.openWith(code), p.recovery); return d;
}

/** What `see` finds of a page that has lost its connection. Only this page has: the others beside it haven't. */
async function alone(page, see) {
  const cdp = await page.context().newCDPSession(page), to = (offline) => cdp.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await cdp.send('Network.enable'); await to(true);
  try { await page.waitForFunction(() => !globalThis.hands.data.online.value); return await see(); } finally { await to(false); await cdp.detach(); }
}

/* ---- all of them ---- */
export const nameOf = (path) => path.replace(/[{}]/g, '').replace(/^\/|\/$/g, '').replace(/[^\w]+/g, '-').replace(/-$/, '') || 'day';
export async function shots({ port, out, as = 'maya', paths, long = false, big = false, offline = false, large = false, stay = false, fresh = false, twice = false, say = console.log }) {
  if (!people.includes(as)) throw new Error('--as is maya, tom or ada.'); out = resolve(out); mkdirSync(out, { recursive: true }); const t = Date.now(), secs = () => `${((Date.now() - t) / 1000).toFixed(0)} s`;
  const back = await turn({ waiting: () => say('Waiting for a turn: two others are taking photographs.') }); let s, b, bad = 0, taken = 0;
  try {
    s = await ready({ port, fresh, say }); say(`The scene is ready (${secs()}).`); b = await launch(); const d = await signedIn(b, s, as, twice), tabs = Object.fromEntries(await Promise.all([...new Set(paths.flatMap((p) => sizesOf(p, large)))].map(async (n, i) => [n, i ? await d.tab('/about') : d.page])));
    for (const path of paths) {
      const to = path.replace(/\{(\w+)\}/g, (_, k) => s.kept.ids[k] ?? (() => { throw new Error(`The scene has no “${k}”. It has ${Object.keys(s.kept.ids).join(', ')}.`); })()), wrong = [], note = {};
      await Promise.all(sizesOf(path, large).map(async (size) => {
        const page = tabs[size], err = (e) => wrong.push(`${size}: page error: ${e.message}`), con = (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) wrong.push(`${size}: console error: ${m.text().slice(0, 300)}`); }, res = (r) => { if (r.status() >= 400) wrong.push(`${size}: ${r.status()} from ${new URL(r.url()).pathname}`); };
        page.on('pageerror', err); page.on('console', con); page.on('response', res);
        try { await page.setViewportSize(SIZES[size]); await page.goto(s.url + to); await page.waitForFunction(() => globalThis.hands?.data.state.value !== 'opening'); const r = await lookAt(page, size, nameOf(path), out, { long, big }); wrong.push(...r.wrong); Object.assign(note, r.note); taken += r.note.taken;
          if (offline) { const o = await alone(page, () => lookAt(page, size, `${nameOf(path)}-offline`, out)); wrong.push(...o.wrong.map((x) => `with no connection, ${x}`)); taken += o.note.taken; } }
        catch (e) { wrong.push(`${size}: couldn’t be photographed: ${e.message.split('\n')[0]}`); } finally { page.off('pageerror', err); page.off('console', con); page.off('response', res); }
      }));
      const all = [...new Set(wrong)]; bad += all.length; say(`\n${path}  navigation is ${note.navigation ?? '?'}% of a phone${all.length ? `\n  ${all.join('\n  ')}` : ', and nothing’s wrong'}`);
    }
    say(`\n${taken} photographs in ${out} (${secs()}).`);
  } catch (e) { await s?.stop(); throw e; } finally { await b?.close(); back(); }
  if (stay) { say(`Still running at ${s.url} until you stop this. Everyone’s cookie is in ${join(tmpdir(), `inflite2-scene-${port}`, 'scene.json')}.`); await new Promise((r) => { process.once('SIGINT', r); process.once('SIGTERM', r); }); }
  await s.stop(); return bad;
}
if (import.meta.main) {
  const a = process.argv.slice(2), take = (n) => { const i = a.indexOf(`--${n}`); return i < 0 ? undefined : a.splice(i, 2)[1]; }, flag = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 && !!a.splice(i, 1); };
  const port = Number(take('port')), out = take('out'), as = take('as'), long = flag('long'), big = flag('big'), offline = flag('offline'), large = flag('large'), twice = flag('twice'), stay = flag('stay'), fresh = flag('new'), paths = a.filter((x) => x.startsWith('/'));
  if (!Number.isInteger(port) || port < 1024 || port > 65534 || !out || (!paths.length && !stay) || paths.length !== a.length) { console.error('node tools/shots.mjs --port N --out folder [--as maya|tom|ada] [--long] [--big] [--offline] [--large] [--twice] [--stay] [--new] /path …'); process.exit(2); }
  try { process.exitCode = await shots({ port, out, as, paths, long, big, offline, large, stay, fresh, twice }) ? 1 : 0; } catch (e) { console.error(e.message); process.exitCode = 2; }
}
