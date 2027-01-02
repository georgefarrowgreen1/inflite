// The one way a page the app draws opens an address: a web page, an email, a phone number, or somewhere on a map. The app only lets http out where a link was pressed, and a page
// that moves itself isn't that, so a link is made and pressed. Somewhere in InFlite is gone to as any press goes: the page would be loaded again by a link that isn't on it.
import { go, isPlace } from '../router.ts';

const OUT = new Set(['http:', 'https:', 'mailto:', 'tel:', 'maps:']);
/** Opens it. Anything that isn't one of those isn't opened, whoever wrote it. */
export function openOut(to: string, o: { go: (place: string) => unknown } = { go }): void {
  if (!URL.canParse(to, location.href)) return; const u = new URL(to, location.href); if (!OUT.has(u.protocol)) return;
  if (u.origin === location.origin && isPlace(u.pathname)) return void o.go(u.pathname + u.search + u.hash);
  const a = document.createElement('a'); a.href = to; a.click();
}
/** Gives the app a film, a recording or a file to keep or to look at, as it does any that's fetched here. Only what's InFlite's own, or is on this page already. */
export function handOver(src: string, name: string): void { if (!URL.canParse(src, location.href)) return; const u = new URL(src, location.href); if (u.origin !== location.origin && !/^(?:blob|data):$/.test(u.protocol)) return; const a = document.createElement('a'); a.href = src; a.download = name; a.click(); }
