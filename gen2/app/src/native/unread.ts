// What the iPhone app can't be given to draw: each is one line where it would have been, and everything round it is there as ever (reader.ts). The web's own page is never what's seen for
// want of one. Each is counted by the sort of address it was at and what it was, and never by anything that was on it; it's kept here, and sent nowhere.
import { handOver } from './out.ts';
import type { Part } from './paper.ts';
import { count } from './stand-in.ts';

/** What's said in place of it. */
export const SAYS = { other: 'This part can’t be shown here yet.', long: 'This is too long to change here, so it’s only to read.', picture: 'A picture here can’t be shown.' } as const;
/** What's said in place of a key that opens everything, as it stands: it's copied from where it is, and never given to the app to draw. */
const KEPT_BACK = { no: 'It isn’t shown here, to keep it safe. Copy it, then put it in a password manager.', yes: 'It’s copied. Put it in a password manager before you go on.', cannot: 'It couldn’t be copied here. To do this, open inflite.ai in a browser.' } as const;
/** Whether it's been copied, as its own button says it has, or that it wouldn't be (@inflite/ui more/b1.tsx). */
const copied = (e: Element): keyof typeof KEPT_BACK => e.querySelector('button')?.textContent?.trim() === 'Copied' ? 'yes' : /selected/.test(e.querySelector('[aria-live]')?.textContent ?? '') ? 'cannot' : 'no';
export const keptBack = (e: Element): string => KEPT_BACK[copied(e)];
/** What's there without whatever says they've kept it, or puts it to use, until it's been copied: nobody here has seen it, and one that's in use and that nobody has is how somebody's locked out. */
export function unkept(root: Element, parts: Part[]): Part[] {
  const e = root.querySelector('[data-secret]'); if (!e || copied(e) === 'yes') return parts;
  const out = (all: Part[]): Part[] => all.flatMap((p): Part[] => { if (p.k === 'acts') { const acts = p.acts.filter((a) => a.kind !== 'go'); return acts.length ? [{ ...p, acts }] : []; } if (p.k === 'list') { const rows = p.rows.filter((r) => !r.tick); return rows.length ? [{ ...p, rows }] : []; } return p.k === 'fold' || p.k === 'card' ? [{ ...p, parts: out(p.parts) }] : [p]; }); return out(parts);
}

const last: Record<string, string> = {};
/** Counts what couldn't be read there. A page is read again with each change on it, so the same again isn't another. */
export function unread(path: string, what: string[], over = false): void {
  const now = `${path} ${what.join()}`, at = String(over); if (now === last[at]) return; last[at] = now; for (const x of new Set(what)) count(path, x, over);
}

/** Plays a film or a recording from a press in the app: a film in the iPhone's own player, which goes over everything; and where that won't come, it's fetched, and the app shows what's fetched as it does any file. */
export function plays(e: HTMLMediaElement, name: string): void {
  const src = e.currentSrc || e.src, keep = () => { if (src) handOver(src, name); };
  if (e.localName === 'audio') { if (!e.paused) return e.pause(); void e.play().catch(keep); return; }
  const v = e as HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitDisplayingFullscreen?: boolean }; if (!v.webkitEnterFullscreen) return keep();
  let began = false; v.addEventListener('webkitbeginfullscreen', () => { began = true; }, { once: true }); try { v.webkitEnterFullscreen(); void v.play().catch(() => {}); } catch { return keep(); } setTimeout(() => { if (!began && !v.webkitDisplayingFullscreen) { v.pause(); keep(); } }, 1500);
}
