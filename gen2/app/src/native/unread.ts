// What the iPhone app can't be given to draw: each is one line where it would have been, and everything round it is there as ever (reader.ts). The web's own page is never what's seen for
// want of one. Each is counted by the sort of address it was at and what it was, and never by anything that was on it; it's kept here, and sent nowhere.
import { ways } from '../router.ts';
import { handOver } from './out.ts';

/** What's said in place of it. */
export const SAYS = { other: 'This part can’t be shown here yet.', long: 'This is too long to change here, so it’s only to read.', picture: 'A picture here can’t be shown.' } as const;
/** Said in place of a key that opens everything: it's copied from where it is, and never given to the app to draw. */
export const KEPT_BACK = 'It isn’t shown here, to keep it safe. Copy it, then put it in a password manager.';

const partsOf = (path: string) => path.split(/[?#]/)[0]!.split('/').filter(Boolean);
const fits = (way: string, p: string[]): boolean => { const w = partsOf(way); for (let i = 0; i < w.length; i++) { if (p[i] === undefined) return false; if (w[i]![0] === '*') return true; if (w[i]![0] !== ':' && w[i] !== p[i]) return false; } return w.length === p.length; };
/** Which sort of address it is, with nothing of what's in it: `/mail/:thread`, and never which. */
export const sortOf = (path: string): string => ways.find((w) => fits(w.at, partsOf(path)))?.at ?? 'nowhere';
const times = new Map<string, number>(); const last: Record<string, string> = {};
/** Counts what couldn't be read there. A page is read again with each change on it, so the same again isn't another. */
export function unread(path: string, what: string[], over = false): void {
  const now = `${path} ${what.join()}`, at = String(over); if (now === last[at]) return; last[at] = now; for (const x of new Set(what)) { const key = `${over ? 'sheet on ' : ''}${sortOf(path)} ${x}`; times.set(key, (times.get(key) ?? 0) + 1); }
}
/** How many times each has been, since this page opened. */
export const unreads = (): Record<string, number> => Object.fromEntries(times);

/** Plays a film or a recording from a press in the app: a film in the iPhone's own player, which goes over everything; and where that won't come, it's fetched, and the app shows what's fetched as it does any file. */
export function plays(e: HTMLMediaElement, name: string): void {
  const src = e.currentSrc || e.src, keep = () => { if (src) handOver(src, name); };
  if (e.localName === 'audio') { if (!e.paused) return e.pause(); void e.play().catch(keep); return; }
  const v = e as HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitDisplayingFullscreen?: boolean }; if (!v.webkitEnterFullscreen) return keep();
  let began = false; v.addEventListener('webkitbeginfullscreen', () => { began = true; }, { once: true }); try { v.webkitEnterFullscreen(); void v.play().catch(() => {}); } catch { return keep(); } setTimeout(() => { if (!began && !v.webkitDisplayingFullscreen) { v.pause(); keep(); } }, 1500);
}
