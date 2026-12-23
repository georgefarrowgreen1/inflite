// Looking ahead: where dividends could get to in twenty years, from what's held now. Every assumption is a control beside the line it
// draws, there's no goal until someone sets one, and it's said to be arithmetic. The sums are this device's own, so they need no connection.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AmountField, Beside, Button, Card, Choice, Empty, Figure, Figures, Label, Meter, ReadChart, Row, Rows, Sheet, Stack, Stepper, Text, type Amount } from '@inflite/ui';
import { call, failed, kept, me, online, refresh, type CallFailed } from '../../data.ts';
import { useNow } from '../../parts/now.ts'; import { Trouble } from '../../parts/doing.tsx'; import { dayAt } from '../../parts/words.ts';
import { Unsure, WithDividends } from './dividends.tsx';
import { growing, percent, pounds, project, reachSaid, roughly, startOf, yearly, type Dividends, type Plan } from './earn.ts';
import { axis, type Answer, type MoneyScreen } from './sums.ts';

export default function Ahead({ m }: MoneyScreen) { return <WithDividends m={m}>{(r, unsure) => <Sums m={m} r={r} unsure={unsure} />}</WithDividends>; }

/* ---- what they've chosen ---- */
const KEPT = 'money.plan';
/** Stops the last one trying, once this is opened again: what it hadn't sent is kept, and is the new one's to send. */
let relieve = () => {};
/** What's chosen shows at once and is kept on this device until InFlite has it: a moment after the last change, or when there's a connection again. */
function usePlan(saved: Plan): { plan: Plan; /** chosen here, and not saved yet */ waits: boolean; error: CallFailed | null; put: (p: Partial<Plan>) => void; again: () => void } {
  const [mine, show] = useState<Partial<Plan> | null>(null), [got, take] = useState<Plan | null>(null), [error, fail] = useState<CallFailed | null>(null), whose = useRef(me.peek()?.account).current, next = useRef<Partial<Plan> | null>(null), timer = useRef(0), going = useRef(false), here = useRef(true), connected = online.value;
  const send = async () => {
    clearTimeout(timer.current); timer.current = 0; const now = next.current; if (!now || going.current || !online.peek() || me.peek()?.account !== whose) return; going.current = true; let wait = 0;
    try { const is = await call('money.plan', { body: now }); if (next.current === now) { next.current = null; void kept.set(KEPT, undefined).catch(() => {}); if (here.current) show(null); } if (here.current) take(is); refresh((n) => n === 'money.get'); }
    catch (e) { const f = failed(e); if (['slow_down', 'busy'].includes(f.code)) wait = (f.retry ?? 10) * 1000; else if (f.code !== 'offline' && here.current) fail(f); }
    going.current = false; if (next.current && (wait || next.current !== now)) later(wait);
  };
  const later = (ms: number) => { clearTimeout(timer.current); timer.current = Number(setTimeout(() => { void send(); }, ms)); };
  const put = (p: Partial<Plan>) => { next.current = { ...next.current, ...p }; show(next.current); fail(null); void kept.set(KEPT, next.current).catch(() => {}); later(700); };
  // (one that was chosen with no connection, and never got there. Left with some still to go, it goes once there's a connection)
  useEffect(() => {
    relieve(); here.current = true; let stop = () => {}; relieve = () => { stop(); clearTimeout(timer.current); next.current = null; };
    void kept.get<Partial<Plan>>(KEPT).then((p) => { if (p && here.current) put({ ...p, ...next.current }); }, () => {}); return () => { here.current = false; if (next.current) stop = online.subscribe((on) => { if (on) void send(); }); };
  }, []);
  useEffect(() => { if (connected && next.current) later(0); }, [connected]); useEffect(() => take(null), [JSON.stringify(saved)]);
  return { plan: { ...saved, ...got, ...mine }, waits: !!mine, error, put, again: () => { fail(null); void send(); } };
}

/* ---- the sums ---- */
const YEARS = 20, axisOf = (n: number) => axis(n, 'GBP');
function Sums({ m, r, unsure }: { m: Answer; r: Dividends; unsure: boolean }) {
  const { now } = useNow(), { plan, waits, error, put, again } = usePlan(m.plan), [asking, ask] = useState(false), from = startOf(m, r, me.value?.account ?? ''), growth = growing(plan, r.growth), first = Number(dayAt('Europe/London', now).slice(0, 4));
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
const MOST = 1e11;
const wrongGoal = (v: Amount) => v === null || v === 0 ? 'Write an amount, like 100.' : v !== 'unclear' && v > MOST ? 'That’s more than InFlite can keep.' : undefined;
/** Asked with nothing suggested: a number of ours would look like advice. */
function Goal({ onSet }: { onSet: (n: number) => void }) {
  const [v, set] = useState<Amount>(null), [tried, attempt] = useState(false), save = () => { if (typeof v === 'number' && !wrongGoal(v)) onSet(v); else attempt(true); };
  return <Card><Stack><AmountField label="What would you like dividends to come to?" hint="A month." value={v} onChange={set} currency="GBP" error={tried ? wrongGoal(v) : undefined} onEnter={save} /><Button kind="go" onClick={save}>Set a goal</Button></Stack></Card>;
}
function GoalSheet({ goal, onSave, onClose }: { goal: number; onSave: (n: number | null) => void; onClose: () => void }) {
  const [v, set] = useState<Amount>(goal), [tried, attempt] = useState(false), save = () => { if (typeof v === 'number' && !wrongGoal(v)) onSave(v); else attempt(true); };
  return <Sheet title="Your goal" onClose={onClose} footer={<><Button glyph="bin" onClick={() => onSave(null)}>Remove it</Button><Button kind="go" onClick={save}>Save</Button></>}><Stack><AmountField label="What would you like dividends to come to?" hint="A month." value={v} onChange={set} currency="GBP" error={tried ? wrongGoal(v) : undefined} onEnter={save} autoFocus /></Stack></Sheet>;
}
