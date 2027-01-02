// A sheet that's open as something's locked. It was made with what's just been shut in it, whatever page it's over: a bill in the Bin's, or one half written over Library. So it's under a cover of its own, which
// says what's locked and opens it, and under that it's as it was left, with all that's been typed. One that's opened while it's shut has nothing of it in, and needs none. (A page that's locked is the app's to cover.)
import { effect } from '@preact/signals';
import { render } from 'preact';
import { Button, Covered, coverIn, say, unsay } from '@inflite/ui';
import { failed } from '../data.ts';
import { openLock } from '../native.ts';
import { AREAS, areasOf, isShut, lockedSaid, locks, openAct, shutting, type Area } from './locks.ts';
import type { Does } from './made.ts';
import type { Paper } from './paper.ts';

/** Pages with nothing of Money, Mail or Chats on them: a sheet there that doesn't say what it's of is of none of them. */
const PLAIN = /^\/(settings|welcome|weather|fitness|season|astra|connections|access)(\/|$)/;
const over = new Map<HTMLDialogElement, { of: Area[]; on: HTMLElement; off: () => void }>();
const ask = (a: Area): void => { openLock(a).catch((e: unknown) => { say(failed(e).message); }); };
/** What in a sheet may be locked: what its page is of, and what it says itself (`of`, on Sheet). In doubt it's any of them. */
function areasIn(d: HTMLElement): readonly Area[] {
  const page = areasOf(location.pathname), { of } = d.dataset; if (of !== undefined) return AREAS.filter((a) => a === of || page.includes(a));
  return page.length || PLAIN.test(location.pathname) || !d.matches('.i-sheet') ? page : AREAS;
}
/** It's asked whether they'd lose what they've written: the button that says they would, which never names it. */
const losing = (d: HTMLElement): HTMLButtonElement | undefined => { const all = [...d.querySelectorAll<HTMLButtonElement>(':scope > footer button')]; return all.some((b) => b.textContent === 'Keep going') ? all.find((b) => b.dataset.kind === 'bad') : undefined; };
/** As its own button does, or as Escape would. */
export function closeOver(d: HTMLElement): void { const c = d.querySelector<HTMLElement>(':scope > header .i-round, header button[aria-label="Close"], button[aria-label="Close"]'); if (c) c.click(); else d.dispatchEvent(new Event('cancel', { cancelable: true })); }
const LEAVE = 'Leave without saving?', THERE = 'It’s still as you left it.';
/** What stands in for one that's covered, for the app to draw, and what's pressed there that only this page can do. Null: it isn't. */
export function coverOver(d: HTMLElement): { paper: Omit<Paper, 'at'>; does: Does } | null {
  const shut = over.get(d as HTMLDialogElement)?.of.filter(isShut); if (!shut?.length) return null; const gone = losing(d), says = lockedSaid(shut), open = openAct(shut[0]!);
  return { paper: { title: gone ? LEAVE : says, look: 'plain', parts: [{ id: 'locked', k: 'say', text: gone ? `${says}. ${THERE}` : THERE, quiet: true }, { id: 'do', k: 'acts', acts: [...(gone ? [{ id: 'lose', label: gone.textContent, kind: 'danger' as const }] : []), open] }] }, does: { [open.id]: () => { ask(shut[0]!); }, ...(gone ? { lose: () => { gone.click(); } } : {}) } };
}
/** The same on this page, for where it's this one that shows. */
function draw(d: HTMLDialogElement, on: HTMLElement, shut: readonly Area[]): void {
  const gone = losing(d), says = lockedSaid(shut), { id, label } = openAct(shut[0]!), again = () => { setTimeout(() => { settle(); }); };
  render(<Covered title={gone ? LEAVE : says} says={gone ? `${says}. ${THERE}` : THERE} onClose={() => { closeOver(d); again(); }} actions={<>{gone && <Button kind="bad" onClick={() => { gone.click(); again(); }}>{gone.textContent}</Button>}<Button key={id} kind="go" onClick={() => { ask(shut[0]!); }}>{label}</Button></>} />, on);
}
/** As one opens, or is shut: what's open again is uncovered, and what's gone is forgotten. */
function settle(): void {
  void locks.value; for (const [d, { of, on, off }] of over) { const shut = of.filter(isShut); if (d.isConnected && shut.length) { draw(d, on, shut); continue; } over.delete(d); render(null, on); off(); }
}
/** As something's shut, before the app's told that this page knows. */
function shuts(now: readonly Area[]): void {
  if (!now.length) return; unsay(); if (document.querySelector('.i-pop[role="menu"]')) document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]:not(.i-asked-over)')) {
    const of = areasIn(d).filter((a) => now.includes(a)), was = over.get(d); if (!of.length) continue; if (was) { was.of = AREAS.filter((a) => of.includes(a) || was.of.includes(a)); continue; }
    if (d.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); over.set(d, { of, ...coverIn(d) });
  }
  settle();
}
/** Once, before the app's told anything. */
export function coverSheets(): void { shutting.add(shuts); effect(settle); }
