// What the status page does once its script has come: it keeps itself up to date, says when it can't, and opens its sheets when they're pressed.
// All there is to read was there before this, so it's small, and nothing is drawn here that the page didn't come with.
import { beenOwners } from './ask.ts';
import { ago, whenAt } from '../src/words.ts';

const root = document.documentElement, by = (id: string) => document.getElementById(id), MINUTE = 60e3;
const main = () => document.querySelector<HTMLElement>('.i-stand > main')!, BANNER = '.i-stand > .i-banner', FOOT = '.i-stand > footer', partsOf = (d: Document) => [...d.querySelectorAll('.i-stand > main > *'), d.querySelector(FOOT)!];
/** Each part of the page as it came, so that only what's changed since is changed. */
let had = new Map(partsOf(document).map((x) => [x, x.outerHTML]));

/* ---- how old it is ---- */
function count() { for (const t of document.querySelectorAll<HTMLTimeElement>('time[data-ago]')) t.textContent = ago(Date.parse(t.dateTime), Date.now()); }
/** The page as it was: the marks lose their colours, and it says from when it is. */
function old(on: boolean) {
  const at = Date.parse(root.dataset.at ?? ''), said = on ? `${navigator.onLine ? 'This page can’t be reached just now.' : 'You’re offline.'} ${by('lost') ? 'It’ll be tried again.' : `This is from ${whenAt(at, Date.now())}.`}` : '';
  root.toggleAttribute('data-kept', on); const o = by('old')!, words = by('old-said')!; if (words.textContent !== said) words.textContent = said; o.hidden = !on;
}

/* ---- keeping up ---- */
const script = (d: Document) => d.querySelector('head > script')?.getAttribute('src');
/** Puts a new one of these in place of the old, with what was open in it still open and the cursor where it was. */
function swap(a: Element, b: Element) {
  const open = new Set([...a.querySelectorAll('details[open]')].map((d) => d.querySelector('summary')?.textContent)), on = document.activeElement, inside = on && a.contains(on), key = (x: Element) => x.id || x.getAttribute('href') || x.textContent;
  for (const d of b.querySelectorAll('details')) if (open.has(d.querySelector('summary')?.textContent)) d.open = true; a.replaceWith(b);
  if (inside) { const to = [...b.querySelectorAll<HTMLElement>('a, button, summary, input, [tabindex]')].find((x) => x.tagName === on.tagName && key(x) === key(on)); (to ?? main()).focus({ preventScroll: true }); }
}
// (one that came from what's kept is asked for again as soon as may be)
let going: Promise<void> | null = null, last = root.hasAttribute('data-kept') ? 0 : Date.now();
function refresh(): Promise<void> {
  return going ??= (async () => {
    try {
      const r = await fetch(location.pathname, { headers: { accept: 'text/html' }, credentials: 'same-origin', signal: AbortSignal.timeout(20e3) }), got = new DOMParser().parseFromString(await r.text(), 'text/html'), to = got.querySelector('.i-stand > main'); if (!to) throw new Error('not a page');
      const kept = got.documentElement.hasAttribute('data-kept'); if (!kept) last = Date.now();
      // (this page has been sent again since: what's new wants its new style and script, and what this one's would open is no longer there)
      if (!kept && script(got) && script(got) !== script(document) && !document.querySelector('dialog[open]')) { location.reload(); return; } if (kept && root.dataset.at! >= got.documentElement.dataset.at!) { old(true); return; }
      const title = (d: Document) => d.querySelector('.i-verdict h2')?.textContent ?? '', was = title(document), a = partsOf(document), b = partsOf(got), html = b.map((x) => x.outerHTML), next = new Map<Element, string>();
      // (as many as there were, and of the same kinds: each stands where it stood. Else all of it's new)
      if (a.length === b.length && a.every((x, i) => x.tagName === b[i]!.tagName && x.className === b[i]!.className)) a.forEach((x, i) => { const same = had.get(x) === html[i]; if (!same) swap(x, b[i]!); next.set(same ? x : b[i]!, html[i]!); });
      else { swap(main(), to); swap(document.querySelector(FOOT)!, got.querySelector(FOOT)!); b.forEach((x, i) => next.set(x, html[i]!)); }
      had = next; const banner = document.querySelector(BANNER), mine = got.querySelector(BANNER); if (banner && !mine) banner.remove(); else if (mine && !banner) document.querySelector('.i-stand')!.insertAdjacentElement('afterbegin', mine);
      document.title = got.title; root.dataset.at = got.documentElement.dataset.at; old(kept); count(); const now = title(document); if (now && now !== was) by('said')!.textContent = `${now}.`;
    } catch { old(true); } finally { going = null; }
  })();
}
/* ---- what needs more than this ---- */
/** The chart came drawn, and nearly everyone only looks at it. What moves it along is as much again as all of this, so it comes when somebody points at it, touches it or steps into it. */
for (const n of ['pointerover', 'focusin'] as const) document.addEventListener(n, (e) => {
  const x = (e.target as Element).closest?.<HTMLElement>('[data-times]:not([data-moves])'); if (!x) return; x.dataset.moves = '';
  import('./times.tsx').then((m) => m.draw(x, 'clientX' in e && (e.target as Element).closest('.i-chart-plot') ? e.clientX : undefined), () => { delete x.dataset.moves; /* it's a picture, with its figures under it, as it came */ });
});
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest?.<HTMLButtonElement>('button[id^="do-"]'); if (!b || b.disabled) return; const id = b.id;
  import('./sheets.tsx').then((m) => m.open(id, refresh), () => { const o = by('old')!; o.hidden = false; by('old-said')!.textContent = 'That couldn’t be opened. Check your connection, then load this page again.'; });
});

root.dataset.script = ''; count(); if (root.hasAttribute('data-kept')) old(true);
setInterval(() => { count(); if (document.visibilityState === 'visible' && Date.now() - last >= MINUTE - 5e3) void refresh(); }, 15e3);
document.addEventListener('visibilitychange', () => { count(); if (document.visibilityState === 'visible' && Date.now() - last > MINUTE / 2) void refresh(); });
// (a connection is often said to be back a moment before anything can be asked over it)
addEventListener('online', () => { last = 0; void refresh().then(() => { if (!last) setTimeout(() => void refresh(), 2e3); }); }); addEventListener('offline', () => old(true)); addEventListener('pageshow', (e) => { if (e.persisted) void refresh(); });
if (beenOwners() && !by('do-out')) void refresh();
if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* it's read as it is, and not kept */ }); });
