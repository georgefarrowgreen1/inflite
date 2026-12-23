// Written into the page itself by tools/build.mjs, and allowed there by its hash (services/web/src/pages.ts), as it's for when the app's own
// first files don't come. For a minute after a release some of Cloudflare's edges send the new page and answer 404 for its files. So
// something calm is shown, the files are asked for until they're there, and only then is the page opened again: a browser may remember
// for as long as it's open that a script didn't come. A stylesheet is put right where it is. What it looks like is set here by hand, as
// the stylesheet may be what's missing, and by script, as the policy lets no style attribute in. It's in the first load: keep it small.
const KEY = 'inflite:again', MOST = 3;
/** How many times this tab has been opened again by itself in the last ten minutes. With storage off it can't be counted, so that's enough. */
function times(): number { try { const [n, at] = JSON.parse(sessionStorage[KEY] ?? '[0,0]') as [number, number]; return Date.now() - at < 6e5 ? n : 0; } catch { return MOST; } }
declare global { /** Counts one more time that the page is opened again by itself, whether by this or by the app (load.ts). False when there's been enough. */ var openAgain: undefined | (() => boolean) }
globalThis.openAgain = () => { const n = times(); try { return n < MOST && !!(sessionStorage[KEY] = JSON.stringify([n + 1, Date.now()])); } catch { return false; } };

const veil = document.createElement('div'); let style: HTMLLinkElement | undefined, script = false, busy = false, tries = 0;
function show(title: string, text: string): void {
  // (beside the body, as there may not be one yet)
  document.documentElement.appendChild(veil); veil.role = 'status'; veil.innerHTML = `<b>${title}</b><br>${text}`;
  veil.style.cssText = `position:fixed;inset:0;z-index:99;padding:40vh 24px;text-align:center;font:1rem/2 system-ui;background:Canvas;color:CanvasText;color-scheme:${document.documentElement.dataset.theme ?? ''}`;
}
// (read to its end, or it might keep one of the six connections there are)
const there = (u: string) => fetch(u).then((r) => r.text().then(() => r.ok)).catch(() => false);
async function mend(): Promise<void> {
  if (busy) return; busy = true; show('Opening InFlite', 'It’ll open by itself in a moment.');
  // (longer each time the page has been opened again, so that all of them together outlast that minute)
  for (const n = times(); n < MOST && ++tries < 5;) {
    await new Promise((ok) => { setTimeout(ok, (tries + 3 * n) * 1e3); });
    if ((await Promise.all([...document.querySelectorAll<HTMLScriptElement & HTMLLinkElement>('[href^="/assets"],[src^="/assets"]')].map((e) => there(e.src || e.href)))).includes(false)) continue;
    if (script || !style) break;
    // (if it fails again it comes back here, with the tries that are left)
    busy = false; const l = style.cloneNode() as HTMLLinkElement; l.onload = () => { if (!busy) veil.remove(); }; style.replaceWith(l); return;
  }
  // (with nothing answering, the page would only be changed for the browser's own that says so)
  if (await there('/') && openAgain!()) return location.reload();
  show('InFlite couldn’t be opened', 'Try again in a moment.<br><button>Try again</button>');
  // (someone's pressed for it, so it may begin again)
  const b = veil.lastChild as HTMLElement; b.style.font = 'inherit'; b.onclick = () => { location.reload(); delete sessionStorage[KEY]; };
}
export {};
// (only these two by name: with InFlite open, the rain map puts in a stylesheet of its own, and what someone's added to their browser may put in a script.
// Neither is InFlite not opening, and there may be something in hand)
addEventListener('error', (e) => { const t = e.target as HTMLLinkElement; if (t.matches?.('[src^="/assets/app-"]')) script = true; else if (t.matches?.('[href^="/assets/ui-"]')) style = t; else return; void mend(); }, true);
