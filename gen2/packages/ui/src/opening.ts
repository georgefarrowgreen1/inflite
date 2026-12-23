// Written into the page itself by tools/build.mjs, and allowed there by its hash (services/web/src/pages.ts), as it's for when the app's own
// first files don't come. For a minute after a release some of Cloudflare's edges send the new page and answer 404 for its files. So
// something calm is shown, the files are asked for until they're there, and only then is the page opened again: a browser may remember
// for as long as it's open that a script didn't come. A stylesheet is put right where it is. What it looks like is set here by hand, as
// the stylesheet may be what's missing, and by script, as the policy lets no style attribute in.
import { forget, MOST, openAgain, opened } from './again.ts';

let veil: HTMLElement | undefined, style: HTMLLinkElement | undefined, script = false, busy = false;
const app = (off: boolean) => { const a = document.getElementById('app'); if (a) a.inert = off; };
function show(title: string, text: string, press?: () => void): void {
  // (a stylesheet can fail before there's a body to put this in)
  if (!document.body) { addEventListener('DOMContentLoaded', () => { if (busy) show(title, text, press); }, { once: true }); return; }
  const at = veil ??= document.body.appendChild(document.createElement('div')), add = (tag: string, words: string, look = '') => { const e = document.createElement(tag); e.textContent = words; e.style.cssText = look; at.appendChild(e); return e; };
  at.setAttribute('role', 'status'); at.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font:1rem/1.5 system-ui,sans-serif;background:Canvas;color:CanvasText'; at.style.colorScheme = document.documentElement.dataset.theme ?? '';
  at.replaceChildren(); app(true); add('strong', title, 'font-size:1.25rem'); add('span', text); if (press) add('button', 'Try again', 'font:inherit;min-height:44px;padding:0 20px').onclick = press;
}
const there = (u: string) => fetch(u).then((r) => r.ok, () => false);
const restyle = (old: HTMLLinkElement) => new Promise<boolean>((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = old.href; l.onload = () => ok(true); l.onerror = () => ok(false); style = l; old.replaceWith(l); });
async function mend(): Promise<void> {
  if (busy) return; busy = true; show('Opening InFlite', 'It’s taking a little longer than usual. It’ll open by itself.');
  // (longer each time the page has been opened again, so that all of them together outlast that minute)
  const n = opened(); for (let i = 1; i < 5 && n < MOST; i++) {
    await new Promise((ok) => { setTimeout(ok, (i + 3 * n) * 1000); });
    const files = [...document.querySelectorAll<HTMLElement>('link[rel=modulepreload],link[rel=stylesheet],script[src]')].map((e) => (e as HTMLScriptElement).src || (e as HTMLLinkElement).href);
    if (!(await Promise.all(files.map(there))).every(Boolean)) continue;
    if (script || !style) break; if (await restyle(style)) { if (script) break; veil?.remove(); veil = undefined; app(false); busy = false; return; }
  }
  // (with nothing answering, the page would only be changed for the browser's own that says so)
  if (await there('/') && openAgain()) location.reload(); else show('InFlite couldn’t be opened', 'Nothing’s lost. Check your connection, then try again.', () => { forget(); location.reload(); });
}
addEventListener('error', (e) => { const t = e.target; if (t instanceof HTMLScriptElement) script = true; else if (t instanceof HTMLLinkElement && t.rel === 'stylesheet') style = t; else return; void mend(); }, true);
