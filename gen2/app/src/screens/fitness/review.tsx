// Each effort of a session that's been done, beside what was asked: at /fitness/activities/:id/review.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, Detail, Empty, Label, Row, Rows, Scale, Stack, Text, Waiting, say } from '@inflite/ui';
import type { FitActivity } from '@inflite/contract';
import { call, online, useRoute } from '../../data.ts'; import { useTitle, type ScreenProps } from '../../router.ts';
import { putBack } from '../../parts/acts.tsx'; import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx'; import { FELT_ENDS } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection } from '../../parts/state.tsx'; import { addDays, dayName } from '../../parts/words.ts';
import { Missing, felt, removedHere, withOwn } from './activity.tsx'; import { again, ownOf, useOne, useSettings } from './asked.ts'; import { cameSaid, effortsOf, hrefTo, moveOf } from './done.ts'; import { Measured, useThrough } from './through.tsx';

export default function Review({ params }: ScreenProps) {
  const id = params.id!, r = useOne(id), own = ownOf(id), mine = own?.item ?? null; useTitle(r.data ? `Each effort, ${mine?.title ?? r.data.title}` : 'Each effort');
  if (removedHere(own, id, r.data) || r.error?.code === 'not_found') return <Missing />; if (r.data) return <Each key={id} of={withOwn(r.data, mine)} />;
  return r.error && !r.waiting ? <Failed error={r.error} what="This" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={6} label="Opening each effort" />;
}
function Each({ of: a }: { of: FitActivity }) {
  const { zone, today } = useNow(), t = useThrough(a), e = useMemo(() => effortsOf(a.session?.review, a.sport), [a]), [on, set] = useState<number | null>(null), back = <Button href={hrefTo(a.id)}>The whole of it</Button>, lead = cameSaid({ ...a, from: [], device: undefined }, today, zone);
  // (it opens on the one that most wants looking at)
  const first = e?.rows[e.first], pick = (i: number, show = true) => { set(i); const at = e?.rows.find((x) => x.index === i)?.at; t.pick(at ?? null, show); }; useEffect(() => { if (t.lanes && first && on === null) pick(first.index, false); }, [t.lanes]);
  if (!a.session || !e) return <Detail title={a.title} lead={lead} main={back}><Empty title="There’s nothing to compare it with">{a.session ? 'There’s no recording of this, only its figures.' : 'It wasn’t one of your planned sessions.'}</Empty></Detail>; if (!e.rows.length) return <Detail title={a.session.name} lead={lead} main={back}><Text>{e.none}</Text></Detail>;
  return <Detail title={a.session.name} lead={lead} main={back} from={e.how}><Stack gap={5}><Stack gap={1}><Text size={5} strong>{e.said}</Text>{e.unread && <Text size={2} tone="mut">{e.unread}</Text>}</Stack><Measured of={t} />
    <div><Label>Each effort</Label><Rows>{e.rows.map((x) => <Row key={x.index} wrap title={x.title} detail={[x.length, x.asked && `asked for ${x.asked}`, x.state.charAt(0).toLowerCase() + x.state.slice(1)].filter(Boolean).join(', ')} end={x.was && <Text as="span" num strong={x.off}>{x.was}</Text>} on={x.index === on} onOpen={x.at ? () => pick(x.index) : undefined} />)}</Rows></div><Feel of={a} /></Stack></Detail>;
}
/** How it felt, and what that means for the next hard one. */
function Feel({ of: a }: { of: FitActivity }) {
  const { today } = useNow(), feel = useLatest(async (n: number) => { await felt(a, n); await again(); }), effort = feel.shown ?? (a.effort || a.session?.went?.effort || null), fresh = a.day >= addDays(today, -1), plan = useRoute('plan.get', fresh && effort ? { query: { from: a.day, to: addDays(a.day, 14) } } : null), days = useSettings().data?.settings.days, doing = useDoing(), [left, leave] = useState(false);
  const move = effort && plan.data && days && !left ? moveOf(a, effort, plan.data, days, today) : null;
  const go = async () => { if (!move) return; const r = await doing.run(() => call('session.change', { params: { id: move.session.id }, body: { version: move.session.version, day: move.to } })); if (r.ok) { say(`${move.session.workout.name} is on ${dayName(move.to, today)} now`, () => { void putBack(r.got.journal).then(again); }); void again(); void plan.refresh(); } };
  return <Stack gap={3}>{online.value ? <Scale label="How did it feel?" value={effort} onChange={feel.put} ends={FELT_ENDS} /> : <NeedsConnection>Saying how it felt needs a connection.</NeedsConnection>}<Trouble of={feel.error ?? doing.error} />
    {move && <Card title={move.said} actions={<><Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void go(); }}>Move it</Button><Button onClick={() => leave(true)}>Leave it</Button></>}>That was hard, and it’s planned for {dayName(move.session.day, today).toLowerCase() === 'tomorrow' ? 'tomorrow' : dayName(move.session.day, today)}. A day or two easier first will do more good.</Card>}</Stack>;
}
