// One session, beside the plan: what it is and when, why it's there today, and everything it asks of whoever's doing it.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Button, Changed, Detail, Figure, Figures, Label, Line, Mix, RoundButton, Row, Rows, Stack, StepList, Text, Waiting, minutesSaid } from '@inflite/ui';
import { zoneOf } from '@inflite/ui/more/written.ts';
import { flatten, timed } from '@inflite/fit';
import type { Session as Planned } from '@inflite/contract';
import { changes, load } from '../../data.ts'; import type { ScreenProps } from '../../router.ts';
import { drawnOf, levelsFor, readOf, usedOf, zonesFor } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, Gone, Older } from '../../parts/state.tsx';
import { addDays, cap, dayName, timeAt } from '../../parts/words.ts';
import { Large, OlderAstra, Start } from './bits.tsx'; import { Asked, menuOf, type Ask } from './change.tsx'; import { move, useFitness, usePlan, useSession, useSources, waits } from './reads.ts';
import { eating, kilojoules, mondayOf, placed, sendSaid, spotsOf, strengthAfter, zoneMinutes } from './week.ts';

const STATES = { done: 'Done', reduced: 'Done, and cut short', skipped: 'Skipped', missed: 'Not done', planned: '' } as const;
const Session: ComponentType<ScreenProps> = ({ params }) => {
  const id = params.id!, of = useSession(id), f = useFitness(), { zone, today, now } = useNow(), sources = useSources(), [ask, open] = useState<Ask | null>(null), d = of.data, gone = <Gone what="That session" href="/fitness/plan" back="Go to your plan" />;
  // (taken out here, or found to have gone)
  if (d && changes.value.get(id)?.item === null || of.error?.code === 'not_found' && !(d && changes.value.has(id))) return gone; if (!d) return of.error && !of.waiting ? <Failed error={of.error} what="This session" onRetry={() => { void of.refresh(); }} /> : <Stack gap={4}><Waiting lines={2} label="Opening the session" /><Waiting lines={6} label="Loading its steps" /></Stack>;
  // (moved on this device a moment ago, it's where its item says)
  const s = placed(d.session, changes.value, zone) ?? d.session, n = usedOf(f.data?.numbers), ahead = s.state === 'planned' && s.day >= today, missed = !ahead && (s.state === 'missed' || s.state === 'planned'), bare = s.sport === 'strength', drawn = drawnOf(s.workout, n);
  const kj = s.sport === 'ride' && n.ftp ? kilojoules(flatten(timed(s.workout, n)), n.ftp) : 0, all = drawn.reduce((t, x) => t + x.minutes, 0), zones = bare ? [] : [...zoneMinutes(drawn, (x) => zoneOf(x, zonesFor(s.sport)))], free = drawn.reduce((t, x) => t + (x.open ? x.minutes : 0), 0), food = ahead ? eating(s.is, s.sport) : null, best = ahead && s.day === today ? d.best : null, at = best && Date.parse(best.from) > now ? timeAt(zone, best.from) : null;
  const lead = [cap(dayName(s.day, today)), s.starts && timeAt(zone, s.starts)].filter(Boolean).join(', '), state = missed ? STATES.missed : STATES[s.state];
  return <><Older of={of} /><Detail title={s.workout.name} lead={<>{lead}{state && `. ${state}.`}{ahead && s.light && '. Your plan may still change it.'}{waits(id) && ' Waiting for a connection.'}</>} main={ahead ? <><Start of={s} />{!bare && <RoundButton glyph="computer" label={sendSaid(sources.data?.connections ?? [])} popup="dialog" onClick={() => open({ is: 'send', of: s })} />}</> : s.activity ? <Button href={`/fitness/activities/${s.activity}`}>Look at what you did</Button> : undefined} more={ahead || missed ? menuOf(s, open, today, { whole: true, held: s.held, eased: !!s.eased, missed }) : undefined}>
    <Stack gap={5}><Figures><Figure main value={minutesSaid(s.is.minutes)}>time</Figure>{s.is.load > 0 && <Figure value={s.is.load}>load</Figure>}{!bare && s.is.intensity > 0 && <Figure value={s.is.intensity.toFixed(2)}>intensity</Figure>}{kj > 0 && <Figure value={`${kj.toLocaleString('en-GB')} kJ`}>of work</Figure>}</Figures>
      <Large of={s} n={n} />{ahead && <OlderAstra of={s} />}
      {s.eased && <Changed>{s.eased.say}</Changed>}{(s.why || best) && <section><Label>{s.day === today ? 'Why today' : 'Why'}</Label><Stack gap={2}>{s.why && <Text>{s.why}</Text>}{best && <Text>{`${best.say.replace(/\.$/, '')}.`}</Text>}{at && at !== (s.starts && timeAt(zone, s.starts)) && <Line><Button onClick={() => { move(s, today, at); }}>{`Put it at ${at}`}</Button></Line>}</Stack></section>}
      {s.workout.about && <Text tone="mut">{s.workout.about}</Text>}
      {readOf(s.workout, n).map((p, i, list) => <section key={p.title + i}><Label end={<Text size={2} tone="mut" as="span">{p.detail}</Text>}>{list.length === 1 ? 'Step by step' : p.title}</Label><StepList steps={p.steps} /></section>)}
      {s.sport === 'ride' && f.data && !n.ftp && <Text size={2} tone="mut">These are shares of what you could hold for an hour. Say what that is in <a href="/fitness/numbers">your numbers</a>, and they’re in watts.</Text>}
      {zones.length > 0 && all > 0 && <section><Label>Time in each zone</Label><Mix label="Time in each zone" rows={zones.map(([z, m]) => ({ name: `${z}, ${levelsFor(s.sport)[z as 1] ?? ''}`, share: m / all, said: minutesSaid(Math.max(1, Math.round(m))), level: z as 1 }))} rest={free > 0 ? { name: 'As you like', share: free / all, said: minutesSaid(Math.round(free)) } : undefined} /></section>}
      {food && <section><Label>Eating and drinking</Label><Stack gap={2}><Text>{food.say}</Text>{food.when.length > 0 && <Text size={2} tone="mut">{`At ${food.when.map((w) => w.at).join(', ')}.`}</Text>}</Stack></section>}
      {ahead && f.data && <Afterwards s={s} aim={f.data.settings.aim} />}<UsedBy id={id} /></Stack></Detail><Asked ask={ask} onClose={() => open(null)} /></>;
};
export default Session;

/** Heavy strength after a hard one, when it's that sort of week. */
function Afterwards({ s, aim }: { s: Planned; aim: Parameters<typeof strengthAfter>[3] }) {
  const { zone } = useNow(), from = mondayOf(s.day), week = usePlan(from, addDays(from, 7)); if (!week.data || !strengthAfter(s, spotsOf(week.data.sessions, changes.value, zone), week.data.weeks.find((w) => w.from === from)?.phase ?? null, aim)) return null;
  return <section><Label>Afterwards</Label><Rows><Row wrap title="Heavy strength, 20 minutes" detail="Squats, Romanian deadlifts and step-ups: heavy, few, and never to failure. On a hard day, so that your easy days stay easy." href="/fitness/workouts/strength-heavy" /></Rows></section>;
}
/** The route it's to be done on, when it's done outside (2.4-35's: routes/used.tsx). */
function UsedBy({ id }: { id: string }) {
  const [Used, set] = useState<ComponentType<{ by: string }> | null>(null); useEffect(() => { let on = true; void load.quietly(() => import('./routes/used.tsx')).then((m) => { if (on && m.Used) set(() => m.Used); }, () => {}); return () => { on = false; }; }, []);
  return Used && <Used by={id} />;
}
