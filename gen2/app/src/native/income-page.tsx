// Dividends, for the app to draw from 14 on: coming, paid, and each tax year, at the addresses the web has them. It asks for what that page does (../screens/money/income.tsx), as often, and saves the same spreadsheet.
import { useState } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { dayAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { notesSaid, useDividends } from '../screens/money/dividends.tsx';
import { taxed, type Dividends } from '../screens/money/earn.ts';
import { saveYear, whichOf } from '../screens/money/income.tsx';
import { older } from './bits.ts';
import { SIDES, holdsNone, incomePaper, sideAt, yearOf, type Side } from './deep-income.ts';
import { FIRST, MORE } from './held-bits.ts';
import { INVESTED } from './money-alike.ts';
import { inMoney, useMoneyPaper, type Inner } from './money-bits.ts';
import { lost } from './page-bits.ts';

const show = (to: string) => go(to, { replace: true, still: true });
export default inMoney({ what: 'Dividends', up: INVESTED }, ({ at, say, m, of, notes: said }: Inner) => {
  const clock = useNow(), today = dayAt('Europe/London', clock.now), { holds, r } = useDividends(m), { part, year } = whichOf(at.replace(/^\/money\/income\/?/, '')), [upTo, more] = useState(FIRST), [every, all] = useState(false), d = r.data, notes = [...said, ...(d ? older(r, online.value, clock, 'again:pays') : [])];
  const which = d && part === 'tax' ? yearOf({ r: d, year, today }) : null, past = !!which && which.start !== which.now, then = useRoute('money.income', past ? { query: { year: which.start } } : null, { fresh: 3600e3 }), allowance = then.data ? then.data.year.allowance : then.error && !then.waiting ? online.value ? 'lost' as const : 'away' as const : undefined;
  const again = () => { void r.refresh(); void then.refresh(); }; useMoneyPaper({ say, of: d || !holds ? of : { refresh: again } }, !holds ? holdsNone('Dividends', notes) : d ? incomePaper({ side: part, year, m, r: d, unsure: !!d.stale || !!r.error, me: me.value?.account ?? '', today, upTo, every, allowance, foot: notesSaid(d, m, online.value), notes }) : r.error && !r.waiting ? lost('Dividends', r.error, online.value, { up: INVESTED }) : undefined, {
    'again:pays': again, side: (v) => { if (SIDES.some((s) => s.id === v) && v !== part) show(sideAt(v as Side)); }, more: () => more(upTo + MORE), newer: () => more(FIRST), every: () => { all(!every); more(FIRST); }, save: () => { if (which && d) saveYear(m, taxed(d as Dividends, which.start)); },
    ...Object.fromEntries((which?.years ?? []).map((y) => [`year:${y}`, () => show(sideAt('tax', y === which!.now ? undefined : y))])),
  }); return null;
});
