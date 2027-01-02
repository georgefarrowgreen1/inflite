// What every page inside Money says alike, both halves of it: it's on its way, it couldn't be read, it's locked, or its amounts are hidden. Small, and shared (./money-in.tsx, ./money-sheets.tsx).
import { signal } from '@preact/signals';
import { h } from 'preact';
import { me, online, useRoute, type Read } from '../data.ts';
import { useNow } from '../parts/now.ts';
import type { Answer } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { isShut } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { UP } from './money-inner.ts';
import { AGAIN, lost, type Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';
import { hushed } from './shelf-hush.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

/** They've asked to see them, for as long as the app's open. */
const shown = signal(false);
export const hides = (): boolean => !!me.value?.day?.off?.includes('money') && !shown.value;
const SHOW: Act = { id: 'amounts', label: 'Show the amounts' };
/** A page with no amount on it, and the way to see them. */
export const hiding = (page: Page): Page => ({ ...hushed(page), parts: [...hushed(page.parts), { id: 'amounts', k: 'acts', acts: [SHOW] } satisfies Part] });
export const showing: Does = { amounts: () => { shown.value = true; } };
/** Says a page of Money's: with its amounts hidden where they're to be. Nothing of it is kept on the phone. */
export function useMoneyPaper(say: MakerProps['say'], page: Page | null | undefined, does: Does): void { usePaper(say, page && hides() ? hiding(page) : page, { ...does, ...showing }); }

export interface Inner extends MakerProps { m: Answer; of: Read<Answer>; guest: boolean; /** what the shell has to say, and how old this is */ notes: Part[] }
function Lost({ say, of, what }: { say: MakerProps['say']; of: Read<Answer>; what: string }) { usePaper(say, lost(what, of.error!, online.value, { up: UP }), { [AGAIN]: () => of.refresh() }); return null; }
function Here({ Page, ...p }: Omit<Inner, 'notes' | 'guest'> & { Page: (p: Inner) => null }) { const clock = useNow(), notes = [...useShellSaid(p.at), ...older(p.of, online.value, clock)]; return h(Page, { ...p, notes, guest: me.value?.role === 'guest' }); }
/** A maker for a page of it. Locked, nothing at all is said of it. */
export const inMoney = (what: string, Page: (p: Inner) => null): Maker => (p) => { const of = useRoute('money.get', {}); return isShut('money') ? h(Not, { say: p.say, wait: true }) : of.data && me.value ? h(Here, { ...p, m: of.data, of, Page }) : of.error && !of.waiting ? h(Lost, { say: p.say, of, what }) : h(Not, { say: p.say, wait: true }); };
