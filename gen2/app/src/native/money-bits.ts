// What every page inside Money says alike: it's on its way, it couldn't be read, it's locked, or its amounts are hidden (./money-hid.ts). ./money-alike.ts is the part of it that asks for nothing. All of Money's makers go by this one.
import { h } from 'preact';
import { me, online, useRoute, type Read } from '../data.ts';
import { useNow } from '../parts/now.ts';
import type { Answer } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { deep14 } from './here.ts';
import { isShut } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { UP } from './money-alike.ts';
import { hidden } from './money-hid.ts';
import { AGAIN, lost, type Page } from './page-bits.ts';
import type { Part } from './paper.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

/** Says a page of Money's. Nothing of it is kept on the phone. What “Try again” does is Money's own unless the page has something more to ask for. */
export function useMoneyPaper({ say, of }: Pick<Inner, 'say'> & { of: { refresh: () => unknown } }, page: Page | null | undefined, does: Does = {}): void { usePaper(say, ...hidden(page, { [AGAIN]: () => of.refresh(), ...does })); }

export interface Inner extends MakerProps { m: Answer; of: Read<Answer>; guest: boolean; /** what the shell has to say, and how old this is */ notes: Part[] }
interface Called { /** what it is, as a sentence about it begins */ what: string; up?: { href: string; label: string } }
function Lost({ say, of, what, up = UP }: { say: MakerProps['say']; of: Read<Answer> } & Called) { usePaper(say, lost(what, of.error!, online.value, { up }), { [AGAIN]: () => of.refresh() }); return null; }
function Here({ Page, ...p }: Omit<Inner, 'notes' | 'guest'> & { Page: (p: Inner) => null }) { const clock = useNow(), notes = [...useShellSaid(p.at), ...older(p.of, online.value, clock)]; return h(Page, { ...p, notes, guest: me.value?.role === 'guest' }); }
/** A maker for a page of it, in an app from 14 on. Locked, nothing at all is said of it. */
export const inMoney = (called: Called, Page: (p: Inner) => null): Maker => (p) => { const of = useRoute('money.get', {}); return !deep14() ? h(Not, { say: p.say, wait: false }) : isShut('money') ? h(Not, { say: p.say, wait: true }) : of.data && me.value ? h(Here, { ...p, m: of.data, of, Page }) : of.error && !of.waiting ? h(Lost, { say: p.say, of, ...called }) : h(Not, { say: p.say, wait: true }); };
