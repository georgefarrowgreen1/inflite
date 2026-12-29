// How InFlite's own pages look inside the iPhone app: “InFlite in glass” (ios/Native/NATIVE.md, section 0), so that one of these and one the app draws are
// the same hand's. All of it is one stylesheet, packages/ui/src/glass.css, that nothing but the app ever asks for, and that changes nothing until the page
// says `data-in="glass"`. A browser, an older app, and an app whose own pages are turned off in Settings never see any of it.
import { signal } from '@preact/signals';
import { load } from '../load.ts';

/** Where it is: tools/build.mjs puts its address here. */
declare const GLASS_FILE: string | undefined;
const KEPT = 'inflite:glass', root = () => document.documentElement;
/** Whether it's on, so that this page is see-through. */
export const worn = signal(false);
/** Whether it was on when InFlite was last open here, for the moment before the app's said which it is. */
export const wasGlass = (): boolean => { try { return localStorage.getItem(KEPT) === '1'; } catch { return false; } };
const keep = (on: boolean) => { try { if (on) localStorage.setItem(KEPT, '1'); else localStorage.removeItem(KEPT); } catch { /* storage is off */ } };

let sheet: HTMLLinkElement | null = null, wanted = false;
const show = () => { const on = wanted && !!sheet?.sheet; if (on) root().dataset.in = 'glass'; else delete root().dataset.in; worn.value = on; };
/** Puts it on, once it's all here, or takes it off. `online`: one that didn't come is asked for again when that changes. */
export function wear(on: boolean, online = true): void {
  wanted = on; keep(on); if (on) void load.later(() => import('./tiles.ts')).then((t) => t.tell(), () => {}); if (on && !sheet && online && typeof GLASS_FILE === 'string') {
    const link = sheet = document.createElement('link'); link.rel = 'stylesheet'; link.href = GLASS_FILE; link.onload = show; link.onerror = () => { link.remove(); if (sheet === link) sheet = null; }; document.head.appendChild(link);
  }
  show();
}
