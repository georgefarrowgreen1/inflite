// Playwright's steps that wait for ever, given a limit that says which it was. Everything that looks for something on a page has one
// already. These don't, so when a browser or a page stops answering, a test used up all its time and said nothing of where it was.
// tools/browser.mjs puts them on every browser the checks use.
import { readFileSync, readdirSync } from 'node:fs';

const LIMIT = Number(process.env.STEP_LIMIT) || 30_000, SURE = Math.min(LIMIT, 10_000), say = (/** @type {string} */ x) => console.log(`step: ${x}`);
const PAGE = ['evaluate', 'evaluateHandle', 'emulateMedia', 'setViewportSize', 'addScriptTag', 'close'], CONTEXT = ['setOffline', 'newCDPSession', 'newPage', 'close'], CDP = ['send', 'detach'], LOCATOR = ['count', 'evaluateAll', 'allTextContents', 'allInnerTexts'];
/** What a page is asked may take as long as it likes, so long as the page itself still answers. */
const ASKS = new Set(['evaluate', 'evaluateHandle', 'evaluateAll']);

/** What each page's own process is doing: how much of the last second it was running, and what it's waiting for. Linux only: nothing elsewhere. */
async function processes() {
  const now = () => { try { return new Map(readdirSync('/proc').filter((x) => /^\d+$/.test(x)).flatMap((pid) => { try { if (!readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer')) return []; const s = readFileSync(`/proc/${pid}/stat`, 'utf8'), f = s.slice(s.lastIndexOf(')') + 2).split(' '); let on = ''; try { on = readFileSync(`/proc/${pid}/wchan`, 'utf8'); } catch { /* not told */ } return [[pid, { state: f[0], ran: Number(f[11]) + Number(f[12]), on }]]; } catch { return []; } })); } catch { return new Map(); } };
  const was = now(); await new Promise((ok) => setTimeout(ok, 1000)); return [...now()].map(([pid, x]) => `${pid} ${x.state} ${was.has(pid) ? x.ran - was.get(pid).ran : '?'}% ${x.on}`).join(', ');
}
/** Whether `p` comes to anything within `ms`. A refusal is an answer too. */
const comes = (/** @type {Promise<unknown>} */ p, ms = SURE) => { /** @type {any} */ let t; return Promise.race([p.then(() => true, () => true), new Promise((ok) => { t = setTimeout(ok, ms, false); })]).finally(() => clearTimeout(t)); };

/** A page's own `evaluate`, with no limit. @type {any} */
let asking;
/** Where each page has been, and when. @type {WeakMap<object, { at: number; url: string }[]>} */
const been = new WeakMap();
/** What each page was told didn't come, and when: a page that opens itself again does it because one of its files didn't. @type {WeakMap<object, { at: number; what: string }[]>} */
const missed = new WeakMap();
/** A page that went somewhere while it was being asked says nothing of why. So whoever reads that failure is told where it had been, and how it came to be where it is: 'reload' is the page opened again, by itself or by a test, and `again` how many of those were InFlite's own doing (packages/ui/src/opening.ts). */
async function went(/** @type {any} */ page, /** @type {any} */ e) {
  if (!/context was destroyed/.test(e?.message ?? '') || !been.has(page)) return; const from = Date.now(); let is = 'it doesn’t answer', done = false;
  const how = () => asking.call(page, () => { let again; try { again = sessionStorage['inflite:again']; } catch { /* storage is off */ } const n = /** @type {any} */ (performance.getEntriesByType('navigation')[0]); return JSON.stringify({ type: n?.type, ms: Math.round(performance.now()), again, state: history.state, controlled: !!navigator.serviceWorker?.controller, says: document.body?.innerText.replace(/\s+/g, ' ').slice(0, 200) }); });
  // (where it's going isn't there yet when it's first said that it went)
  while (!done && Date.now() - from < 3000 && !page.isClosed()) { await new Promise((ok) => setTimeout(ok, 200)); await comes(how().then((/** @type {string} */ x) => { is = x; done = true; }), 3000); }
  const now = Date.now(), all = (been.get(page) ?? []).slice(-4).map((x) => `${x.url} ${now - x.at} ms ago`).join(', then '); const lost = (missed.get(page) ?? []).filter((x) => now - x.at < 10e3).slice(-6).map((x) => `${x.what} ${now - x.at} ms ago`).join('; '); e.message += ` It went to ${all}. Now: ${is}${lost ? `. What didn’t come: ${lost}` : ''}`; e.stack = `${e.message}\n${String(e.stack).split('\n').slice(1).join('\n')}`; say(e.message);
}
/** Gives those of a kind of thing's methods a limit. `pageOf`: the page it's about, if it's about one. */
function limit(/** @type {any} */ one, /** @type {string} */ kind, /** @type {string[]} */ names, /** @type {(x: any) => any} */ pageOf) {
  const all = Object.getPrototypeOf(one); if (Object.hasOwn(all, 'limited')) return; Object.defineProperty(all, 'limited', { value: true }); if (kind === 'page') asking = all.evaluate;
  for (const n of names) {
    const real = all[n]; if (typeof real !== 'function') continue;
    all[n] = function (/** @type {any[]} */ ...a) {
      const p = real.apply(this, a), it = this; if (typeof p?.then !== 'function') return p; const from = Date.now(), first = typeof a[0] === 'function' || typeof a[0] === 'string' ? String(a[0]) : JSON.stringify(a[0]) ?? ''; /** @type {any} */ let t;
      const late = new Promise((_, no) => {
        t = setTimeout(async () => {
          const page = pageOf(it), what = `${kind}.${n}(${first.replace(/\s+/g, ' ').slice(0, 160)})${page ? ` on ${page.url()}` : ''}`; if (page?.isClosed()) return;
          const answers = page && n !== 'close' ? await comes(asking.call(page, () => 1)) : undefined, says = `${what} isn’t back after ${Math.round((Date.now() - from) / 1000)} s${answers === undefined ? '' : answers ? ', and the page answers' : ', and the page doesn’t answer'}`; say(`${says}. Pages’ processes: ${await processes()}`);
          if (!(answers && ASKS.has(n))) no(new Error(says));
        }, LIMIT); t.unref?.();
      });
      return Promise.race([p, late]).catch(async (e) => { const page = pageOf(it); if (page) await went(page, e); throw e; }).finally(() => clearTimeout(t));
    };
  }
}
/** Every page and context of a browser, whoever makes them. */
export function limited(/** @type {import('playwright').Browser} */ b) {
  const make = b.newContext.bind(b);
  b.newContext = async (o) => {
    const c = await make(o); limit(c, 'context', CONTEXT, () => null);
    c.on('page', (p) => { /** @type {{ at: number; url: string }[]} */ const trail = []; been.set(p, trail); p.on('framenavigated', (f) => { if (f === p.mainFrame()) trail.push({ at: Date.now(), url: f.url() }); }); /** @type {{ at: number; what: string }[]} */ const lost = []; missed.set(p, lost); const miss = (/** @type {string} */ what) => { lost.push({ at: Date.now(), what: what.slice(0, 200) }); if (lost.length > 50) lost.shift(); };
    p.on('requestfailed', (r) => miss(`${r.url().replace(/^https?:\/\/[^/]+/, '')} (${r.failure()?.errorText})`)); p.on('console', (m) => { if (m.type() === 'error' && !/Permissions-Policy/.test(m.text())) miss(m.text()); }); limit(p, 'page', PAGE, (x) => x); limit(p.locator('html'), 'locator', LOCATOR, (x) => x.page()); }); const cdp = c.newCDPSession.bind(c); c.newCDPSession = async (p) => { const s = await cdp(p); limit(s, 'cdp', CDP, () => null); return s; }; return c;
  };
  return b;
}
