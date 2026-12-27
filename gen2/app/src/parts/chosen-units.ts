// What someone reads figures in: the account's choice, on every device and in what InFlite writes; or, signed out, this device's
// own. It's told how to ask and to tell, so that it's tested without a browser (app/test/units.test.ts).
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Me } from '@inflite/client';
import { METRIC, units, unitsFrom, type Units } from './units-kept.ts';

// (called this since only Weather had them)
const KEPT = 'weather-units', TAKEN = 'weather-units-taken';
const kept = () => { try { return localStorage.getItem(KEPT); } catch { return null; } }, drop = () => { try { localStorage.removeItem(KEPT); } catch { /* storage is off, so there was none */ } };
const same = (a: Units, b: Units) => (Object.keys(METRIC) as (keyof Units)[]).every((k) => a[k] === b[k]);
/** Shows them everywhere. The same again changes nothing, but having chosen the usual ones isn't the same as never having chosen. */
const show = (u: Units) => { const was = units.peek(); if (!same(was, u) || (was === METRIC) !== (u === METRIC)) units.value = u; };
/** Signed out: they're this device's. */
export function keepHere(u: Units) { show(u); try { localStorage.setItem(KEPT, JSON.stringify(u)); } catch { /* storage is off: they last until it's closed */ } }

/** What the older Weather had here becomes this device's, once: chosen again since, or given to an account, it's not looked at any more. It's left as it was, in case the address goes back. */
export function fromOlder() {
  try {
    const theirs = localStorage.getItem('wx:settings'); if (!theirs || localStorage.getItem(TAKEN)) return; localStorage.setItem(TAKEN, '1'); if (kept()) return;
    const o = JSON.parse(theirs) as Record<string, unknown> | null; if (o?.temp || o?.wind) localStorage.setItem(KEPT, JSON.stringify(unitsFrom(JSON.stringify({ temp: o.temp, speed: o.wind, rain: o.precip, pressure: o.pressure }))));
  } catch { /* storage is off, or that's not anything */ }
}

export interface Follows { me: ReadonlySignal<Me | null>; online: ReadonlySignal<boolean>; ask(): Promise<Me>; put(u: Units): Promise<Me>; /** what InFlite says of them now */ keep(who: Me): Promise<unknown>; /** what InFlite wrote was in the units from before */ again(): void }
/** Follows the account's from here on. A choice made on this device before there was an account to keep it is given to the account once, unless it has one of its own by then. */
export function followUnits(d: Follows): () => void {
  let last = '', sending = false;
  return effect(() => {
    const who = d.me.value, here = kept(), mine = here ? unitsFrom(here) : METRIC; show(who?.units ?? (same(mine, METRIC) ? METRIC : mine));
    const now = who ? `${who.account} ${JSON.stringify(who.units ?? null)}` : ''; if (who && last.startsWith(`${who.account} `) && now !== last) d.again(); last = now;
    if (!who || !here) return; if (who.units || same(mine, METRIC)) return drop(); if (!d.online.value || sending) return; sending = true;
    // (asked first: what this device knows of the account may be from before they chose on another)
    void (async () => { const is = await d.ask(), then = is.units ? is : await d.put(mine); if (d.me.peek()?.account === then.account) await d.keep(then); })().catch(() => { /* shown here all the same, and tried again on reconnecting or the next visit */ }).finally(() => { sending = false; });
  });
}
