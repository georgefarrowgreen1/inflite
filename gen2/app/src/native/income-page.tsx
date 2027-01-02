// Dividends, for the app to draw from 14 on: coming, paid, and each tax year, at the addresses the web has them. It asks for what that page does (../screens/money/income.tsx), as often, and saves the same spreadsheet.
import { useState } from 'preact/hooks';
import { me, online, useRoute, type Read } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { dayAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { notesSaid, useDividends } from '../screens/money/dividends.tsx';
import { taxed, type Dividends } from '../screens/money/earn.ts';
import { saveYear, whichOf } from '../screens/money/income.tsx';
import type { Answer } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { SIDES, holdsNone, incomePaper, sideAt, yearOf, type Side } from './deep-income.ts';
import { FIRST, INVESTED, MORE } from './held-bits.ts';
import { Until, isHidden } from './held-page.tsx';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Income: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Income;
function Whole(p: MakerProps) { const m = useRoute('money.get', {}); return m.data ? <One {...p} m={m.data} of={m} /> : <Until {...p} of={m} what="Your dividends" up={INVESTED} />; }
const show = (to: string) => go(to, { replace: true, still: true });
function One({ at, say, m, of }: MakerProps & { m: Answer; of: Read<Answer> }) {
  const clock = useNow(), today = dayAt('Europe/London', clock.now), shell = useShellSaid(at), { holds, r } = useDividends(m), { part, year } = whichOf(at.replace(/^\/money\/income\/?/, '')), [upTo, more] = useState(FIRST), [every, all] = useState(false), d = r.data, notes = [...shell, ...older(of, online.value, clock, 'again:money'), ...(d ? older(r, online.value, clock) : [])];
  const which = d && part === 'tax' ? yearOf({ r: d, year, today }) : null, past = !!which && which.start !== which.now, then = useRoute('money.income', past ? { query: { year: which.start } } : null, { fresh: 3600e3 }), allowance = then.data ? then.data.year.allowance : then.error && !then.waiting ? online.value ? 'lost' as const : 'away' as const : undefined;
  usePaper(say, !holds ? holdsNone('Dividends', notes) : d ? incomePaper({ hidden: isHidden(), side: part, year, m, r: d, unsure: !!d.stale || !!r.error, me: me.value?.account ?? '', today, upTo, every, allowance, foot: notesSaid(d, m, online.value), notes }) : r.error && !r.waiting ? lost('Your dividends', r.error, online.value, { up: INVESTED }) : undefined, {
    [AGAIN]: () => { void r.refresh(); void then.refresh(); }, 'again:money': () => of.refresh(), side: (v) => { if (SIDES.some((s) => s.id === v) && v !== part) show(sideAt(v as Side)); }, more: () => more(upTo + MORE), newer: () => more(FIRST), every: () => all(true), save: () => { if (which && d) saveYear(m, taxed(d as Dividends, which.start)); },
    ...Object.fromEntries((which?.years ?? []).map((y) => [`year:${y}`, () => show(sideAt('tax', y === which!.now ? undefined : y))])),
  }); return null;
}
