// Looking ahead, for the app to draw from 14 on. It goes by what the web's own page does (../screens/money/ahead.tsx), and what's chosen here is kept and sent as it is there (../screens/money/plan-kept.ts).
import { useState } from 'preact/hooks';
import { AmountField, Button, Sheet, Stack, type Amount } from '@inflite/ui';
import { me, online, useRoute, type Read } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { dayAt } from '../parts/words.ts';
import { GoalSheet, MOST, YEARS, usePlan } from '../screens/money/ahead.tsx';
import { notesSaid, useDividends } from '../screens/money/dividends.tsx';
import { startOf, yearly } from '../screens/money/earn.ts';
import { again, choose, trouble } from '../screens/money/plan-kept.ts';
import type { Answer } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { GROWTH, aheadPaper } from './deep-ahead.ts';
import { holdsNone } from './deep-income.ts';
import { INVESTED } from './held-bits.ts';
import { Until, isHidden } from './held-page.tsx';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Ahead: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Ahead;
function Whole(p: MakerProps) { const m = useRoute('money.get', {}); return m.data ? <One {...p} m={m.data} of={m} /> : <Until {...p} of={m} what="Looking ahead" up={INVESTED} />; }
/** What's put in each month. It's a control beside the line on the web; here it's asked for by itself. */
function Adding({ was, shut }: { was: number; shut: () => void }) {
  const [v, set] = useState<Amount>(was || null), [tried, attempt] = useState(false), wrong = v === 'unclear' ? 'Write an amount, like 100.' : typeof v === 'number' && v > MOST ? 'That’s more than InFlite can keep.' : undefined, save = () => { if (wrong || v === 'unclear') return attempt(true); choose({ adding: v ?? 0 }); shut(); };
  return <Sheet of="money" title="Added each month" onClose={shut} footer={<Button kind="go" onClick={save}>Save</Button>}><Stack><AmountField label="How much do you add each month?" hint="Leave it empty if you don’t." value={v} onChange={set} currency="GBP" error={tried ? wrong : undefined} onEnter={save} autoFocus /></Stack></Sheet>;
}
function One({ at, say, m, of }: MakerProps & { m: Answer; of: Read<Answer> }) {
  const clock = useNow(), shell = useShellSaid(at), { holds, r } = useDividends(m), { plan, waits } = usePlan(m.plan), d = r.data, notes = [...shell, ...older(of, online.value, clock, 'again:money'), ...(d ? older(r, online.value, clock) : [])];
  usePaper(say, !holds ? holdsNone('Looking ahead', notes) : d ? aheadPaper({
    hidden: isHidden(), online: online.value, from: startOf(m, d, me.value?.account ?? ''), why: yearly(d.payers) ? 'prices' : d.stale || r.error ? 'unsure' : 'none', plan, theirs: d.growth, first: Number(dayAt('Europe/London', clock.now).slice(0, 4)), years: YEARS, waits, trouble: trouble.value?.message, foot: notesSaid(d, m, online.value), notes,
  }) : r.error && !r.waiting ? lost('Looking ahead', r.error, online.value, { up: INVESTED }) : undefined, {
    [AGAIN]: () => r.refresh(), 'again:money': () => of.refresh(), save: again, goal: () => sheet((shut) => <GoalSheet goal={plan.goal} onSave={(goal) => { choose({ goal }); shut(); }} onClose={shut} />), adding: () => sheet((shut) => <Adding was={plan.adding} shut={shut} />),
    reinvest: (v) => { if (v === 'in' || v === 'out') choose({ reinvest: v === 'in' }); }, theirs: () => choose({ growth: null }), growth: (v) => { const n = Math.round(Number(v) / GROWTH.step) * GROWTH.step; if (v && Number.isFinite(n) && n >= GROWTH.from && n <= GROWTH.to) choose({ growth: n }); },
  }); return null;
}
