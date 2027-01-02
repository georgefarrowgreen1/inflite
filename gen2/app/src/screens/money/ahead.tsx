// Looking ahead: where dividends could get to in twenty years, from what's held now. Every assumption is a control beside the line it
// draws, there's no goal until someone sets one, and it's said to be arithmetic. The sums are this device's own, so they need no connection.
import { useEffect, useState } from 'preact/hooks';
import { AmountField, Beside, Button, Card, Choice, Empty, Figure, Figures, Label, Meter, ReadChart, Row, Rows, Sheet, Stack, Stepper, Text, type Amount } from '@inflite/ui';
import { me, online } from '../../data.ts';
import { useNow } from '../../parts/now.ts'; import { Trouble } from '../../parts/doing.tsx'; import { dayAt } from '../../parts/words.ts';
import { Unsure, WithDividends } from './dividends.tsx';
import { growing, percent, pounds, project, reachSaid, roughly, startOf, yearly, type Dividends, type Plan } from './earn.ts';
import { again, choose, got, trouble, waiting } from './plan-kept.ts'; import { axis, type Answer, type MoneyScreen } from './sums.ts';

export default function Ahead({ m }: MoneyScreen) { return <WithDividends m={m}>{(r, unsure) => <Sums m={m} r={r} unsure={unsure} />}</WithDividends>; }

/* ---- what they've chosen ---- */
/** What's saved, with what's been chosen here since (./plan-kept.ts). `waits`: some of it isn't saved yet. */
export function usePlan(saved: Plan): { plan: Plan; waits: boolean } {
  useEffect(() => { got.value = null; }, [JSON.stringify(saved)]); return { plan: { ...saved, ...got.value, ...waiting.value }, waits: !!waiting.value };
}

/* ---- the sums ---- */
export const YEARS = 20; const axisOf = (n: number) => axis(n, 'GBP');
function Sums({ m, r, unsure }: { m: Answer; r: Dividends; unsure: boolean }) {
  const { now } = useNow(), { plan, waits } = usePlan(m.plan), error = trouble.value, put = choose, [asking, ask] = useState(false), from = startOf(m, r, me.value?.account ?? ''), growth = growing(plan, r.growth), first = Number(dayAt('Europe/London', now).slice(0, 4));
  if (!from) return yearly(r.payers) ? <Empty title="Prices aren’t answering just now">Looking ahead starts from what you hold is worth. This is here again once they do.</Empty> : unsure ? <Unsure /> : <Empty title="Nothing of yours pays dividends yet" action={<Button href="/money/income">Go to Dividends</Button>}>When something you hold does, you can see here where it could get to.</Empty>;
  const { income, reach, taken } = project({ ...from, growth, adding: plan.adding, reinvest: plan.reinvest, goal: (plan.goal ?? 0) * 12 }), month = (y: number) => Math.round(y / 12), here = month(from.year), goal = plan.goal, said = (t: number) => `About ${roughly(month(income[t]!))} a month`, last = said(YEARS).toLowerCase(), [when, until] = goal ? reachSaid(goal, reach) : ['', ''];
  return <><Beside side={<div><Label>What this assumes</Label><Stack>
      <AmountField label="Added each month" currency="GBP" value={plan.adding || null} onChange={(v: Amount) => { if (v !== 'unclear' && (v ?? 0) !== plan.adding) put({ adding: Math.min(v ?? 0, MOST) }); }} placeholder="Nothing" />
      <Choice label="What happens to the dividends" value={plan.reinvest ? 'in' : 'out'} onChange={(v) => put({ reinvest: v === 'in' })} options={[{ value: 'in', label: 'Dividends put back in' }, { value: 'out', label: 'Taken out' }]} />
      <Rows><Row wrap title="Growth a year" detail={r.growth === null ? 'Of prices and dividends alike. How yours have grown isn’t known.' : `Of prices and dividends alike. Yours have ${r.growth ? `${r.growth < 0 ? 'fallen' : 'grown'} ${percent(Math.abs(r.growth))} a year` : 'stayed level'}.`} end={<Stepper label="Growth a year" value={growth} onChange={(n) => put({ growth: n })} step={.5} min={-5} max={10} unit="%" />} /></Rows>
      {plan.growth !== null && r.growth !== null && plan.growth !== r.growth && <Button onClick={() => put({ growth: null })}>{`Use ${percent(r.growth)}, as yours have`}</Button>}
      {waits && !online.value && <Text size={2} tone="mut" live>Your goal can be saved when you’re online. Until then, what you choose is kept on this device.</Text>}{error && <><Trouble of={error} /><Button onClick={again}>Try again</Button></>}</Stack></div>}>{goal ? <><div role="status"><Figures><Figure main value={when}>{until}</Figure></Figures></div><Card><Stack gap={2}><Meter label="Your goal" said={`${roughly(here)} of ${pounds(goal)} a month`} parts={[{ share: here / goal, name: 'Now' }]} /><Button kind="plain" onClick={() => ask(true)}>Change your goal</Button></Stack></Card></>
    : <><Figures><Figure main value={`About ${roughly(here)}`}>a month now, if they pay what they did last year</Figure></Figures><Goal onSet={(n) => put({ goal: n })} /></>}
    <Stack gap={3}><Card><ReadChart kind="line" zero label="Dividends a month, for twenty years" first={YEARS} ahead={1} format={axisOf} points={income.map((y, t) => ({ at: t ? `${first + t}` : 'Now', value: month(y), said: said(t), tick: t % 5 ? undefined : t ? `${first + t}` : 'Now' }))} marks={goal && reach && reach <= YEARS ? [{ at: reach, label: `${pounds(goal)} a month` }] : undefined} summary={`${said(0)} now, and on these sums ${last} in ${first + YEARS}.`} table={{ head: ['Year', 'Dividends a month'] }} /></Card>
      <div role="status">{!goal && <Text strong>{`On these sums, ${last} in ${YEARS} years.`}</Text>}{!plan.reinvest && <Text>{`Taken out, they come to ${roughly(taken)} over the ${YEARS} years.`}</Text>}</div>
      <Text size={2} tone="mut">It’s arithmetic, not a forecast: prices and dividends fall as well as rise.</Text></Stack></Beside>
    {asking && goal !== null && <GoalSheet goal={goal} onSave={(n) => { put({ goal: n }); ask(false); }} onClose={() => ask(false)} />}</>;
}
/** The most a plan can hold, in pence: a billion pounds a month. */
export const MOST = 1e11;
const wrongGoal = (v: Amount) => v === null || v === 0 ? 'Write an amount, like 100.' : v !== 'unclear' && v > MOST ? 'That’s more than InFlite can keep.' : undefined;
/** Asked with nothing suggested: a number of ours would look like advice. */
function Goal({ onSet }: { onSet: (n: number) => void }) {
  const [v, set] = useState<Amount>(null), [tried, attempt] = useState(false), save = () => { if (typeof v === 'number' && !wrongGoal(v)) onSet(v); else attempt(true); };
  return <Card><Stack><AmountField label="What would you like dividends to come to?" hint="A month." value={v} onChange={set} currency="GBP" error={tried ? wrongGoal(v) : undefined} onEnter={save} /><Button kind="go" onClick={save}>Set a goal</Button></Stack></Card>;
}
/** `goal`: null where there's none yet. */
export function GoalSheet({ goal, onSave, onClose }: { goal: number | null; onSave: (n: number | null) => void; onClose: () => void }) {
  const [v, set] = useState<Amount>(goal), [tried, attempt] = useState(false), save = () => { if (typeof v === 'number' && !wrongGoal(v)) onSave(v); else attempt(true); };
  return <Sheet of="money" title="Your goal" onClose={onClose} footer={<>{goal !== null && <Button glyph="bin" onClick={() => onSave(null)}>Remove it</Button>}<Button kind="go" onClick={save}>Save</Button></>}><Stack><AmountField label="What would you like dividends to come to?" hint="A month." value={v} onChange={set} currency="GBP" error={tried ? wrongGoal(v) : undefined} onEnter={save} autoFocus /></Stack></Sheet>;
}
