// Keeps reading whatever's asked of somebody who isn't in yet, and every page that's open to anybody, for the iPhone app's own pages of them (way-page.ts). Most have no address of their own, as signing
// in shows wherever somebody was going, so they're said at /signin, which is the one place the app takes anything from with nobody signed in. Only run.tsx uses it, and only where `deep14()` is.
import { signal } from '@preact/signals';
import { state } from '../data.ts';
import { at, back, go } from '../router.ts';
import { deep14 } from './here.ts';
import { firstly } from './first.ts';
import type { Does } from './made.ts';
import type { Paper } from './paper.ts';
import { glyph } from './reads.ts';
import { WAY_IN, sceneIn, wayIn } from './way-in.ts';
import { readWay, type WayRead } from './way-page.ts';
import { OPENLY, stepAt } from './way-sums.ts';

/** The step that's there, if one is. It goes before the first page of the way in, which it's only ever over. */
export const wayStep = signal<{ paper: Paper; does: Does } | null>(null);
/** iOS has refused to ask for a passkey twice over, at once, as if nothing had been pressed: the page itself is shown, to be pressed there (run.tsx). */
export const mustSee = signal(false);
const WAYS = 'main.i-welcome, main.i-asked', zone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
const path = (): string => at.peek().path.split(/[?#]/)[0]!, n = (): number => (history.state as { n?: number } | null)?.n ?? 0;
const read = (root: Element, own = false): WayRead => { const words = OPENLY.words.includes(path()) && !root.matches('dialog'); return readWay(root, { glyph, ...(words ? { words } : {}), ...(own ? { own } : n() > 0 && OPENLY.is(path()) ? { back } : {}) }); };

/** One that's open to anybody, at its own address, for whoever's in: it's one of their pages like any other. Nothing, for any other page. */
export const wayHere = (root: Element): WayRead | null => deep14() && OPENLY.is(path()) && !firstly.peek() && (root.matches(WAYS) || path().startsWith('/stayed/')) ? read(root, true) : null;

/** What there is to be read, by what's on the page and who's here. */
function rootOf(): Element | null {
  const over = document.querySelector<HTMLElement>('dialog.i-asked-over[open]'); if (over) return over.querySelector(WAYS) ?? over;
  const main = document.querySelector(WAYS), dialog = [...document.querySelectorAll<HTMLElement>('dialog.i-sheet[open]')].at(-1) ?? null, root = document.querySelector('#main');
  const is = stepAt({ state: state.peek(), path: path(), way: !!main, sheet: !!dialog, first: !!firstly.peek(), front: !!wayIn.peek() || !!main?.hasAttribute('data-front'), root: !!root }); return is === 'sheet' ? dialog : is === 'way' ? main : is === 'root' ? root : null;
}
/** Somebody who isn't in and opens the weather: it's a page of theirs, once they are. */
const weather = (): WayRead => ({ paper: { title: 'Weather', says: 'The weather opens here once you’ve signed in.', look: 'full', parts: [{ id: 'way', k: 'way', is: 'step', step: 'Weather', foot: [{ id: 'act:Sign in', label: 'Sign in', kind: 'go' }] }] }, does: { 'act:Sign in': () => go('/signin') } });

/** Begins. What it gives back reads it again at once, for whatever's about to be pressed, or stops. */
export function readingWay(): { now: () => void; stop: () => void } {
  let due: ReturnType<typeof setTimeout> | undefined, was = 0, since = 0, last = '';
  function look(): void {
    clearTimeout(due); due = undefined; was = performance.now(); const root = rootOf(), out = state.peek() !== 'in';
    // (between two steps there's nothing for a moment: the one before stays, and is only gone once somebody's in, or the first page is back)
    if (!root) { if (!out || wayIn.peek()) put(null); return; } const r = out && path() === '/weather' ? weather() : read(root), { paper } = r, its = paper.parts[0];
    const bare = paper.parts.length < 2 && its?.k === 'way' && !its.foot && !paper.says; if (bare && !paper.waiting && !paper.title) return; if (root.id + paper.title !== last) { last = root.id + paper.title; since = was; } if (bare && paper.waiting && wayStep.peek() && was - since < 350) { due = setTimeout(look, 360); return; }
    put({ paper: { ...paper, at: WAY_IN, scene: sceneIn(Date.now(), zone()) }, does: r.does });
  }
  function put(x: { paper: Paper; does: Does } | null): void { const old = wayStep.peek(); if (x && old && JSON.stringify(x.paper) === JSON.stringify(old.paper)) { /* (what each does may be to something that's been drawn again) */ for (const k of Object.keys(old.does)) delete old.does[k]; Object.assign(old.does, x.does); return; } if (x !== old) wayStep.value = x; }
  const soon = (): void => { due ??= setTimeout(look, Math.max(40, 90 - (performance.now() - was))); }, see = new MutationObserver(soon); see.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  const heard = ['input', 'change', 'popstate', 'transitionend'] as const; for (const x of heard) addEventListener(x, soon, true); const stops = [state.subscribe(soon), wayIn.subscribe(soon), at.subscribe(soon), firstly.subscribe(soon)]; look();
  return { now: look, stop: () => { clearTimeout(due); see.disconnect(); for (const x of heard) removeEventListener(x, soon, true); for (const f of stops) f(); wayStep.value = null; } };
}
