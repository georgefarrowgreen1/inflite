// Today on Fitness's front page: one answer, over the hills that are today's session. Then why, beside what's usual for them, and what it moved.
// Once it's done, it's the ride itself that's drawn, with the best of it, how it felt, and what it did for them.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, ComingRows, DayAnswer, DayDone, Label, Line, Moved, Picks, Row, Rows, Stack, Text, WhyRows, heightsOf, hillsOf, minutesSaid, type Height } from '@inflite/ui';
import type { AnswerOf, FitBrief, Fitness, Session } from '@inflite/contract';
import { online } from '../../data.ts'; import { putBack } from '../../parts/acts.tsx'; import { useDoing, useLatest, Trouble } from '../../parts/doing.tsx'; import { traces } from '../../parts/fit/read.ts'; import { usedOf } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection } from '../../parts/state.tsx'; import { distance, height, timeAt, weekdayName } from '../../parts/words.ts';
import { OlderAstra, Start } from './bits.tsx'; import type { Ask } from './change.tsx'; import { felt, giveBack, move, useAfter, waits } from './reads.ts'; import { FELT, answerOf, feltAs, gainSaid, hillsFor, movedTo, whyOf } from './season-words.ts'; import { bestOf } from './stretch.ts'; import { load, matchSaid } from './week.ts';

/** Whether today's is one to send to a bike computer: there's one to do, and it isn't lifting. */
export const canSend = (f: Fitness, s: Session | null, at: { zone: string; today: string }) => !!s && s.sport !== 'strength' && answerOf(f, s, { ...at, n: usedOf(f.numbers) }).is !== 'rest';
/** What there is to do: go hard, go easy, or rest. `s`: null when there's nothing planned. */
export function TheAnswer({ f, s, open }: { f: Fitness; s: Session | null; open: (a: Ask) => void }) {
  const { zone, today, now } = useNow(), a = answerOf(f, s, { zone, today, n: usedOf(f.numbers) }), d = useDoing(), rest = a.is === 'rest', best = s && !rest && f.today.best && Date.parse(f.today.best.to) > now ? f.today.best : null, at = best && timeAt(zone, best.from), late = !!best && Date.parse(best.from) < now - 5 * 6e4, better = !!best && at !== (s!.starts && timeAt(zone, s!.starts)) && !late;
  return <Stack gap={3}><DayAnswer is={a.is} day={weekdayName(today)} word={a.word} why={a.why} what={a.what} hills={a.hills} href={s ? `/fitness/session/${s.id}` : undefined}>
    {s && rest ? <Button onClick={() => open({ is: 'change', of: s })}>Change it</Button> : s ? <><Start of={s} kind="sun" />{s.eased ? <Button disabled={!!d.busy || !online.value} onClick={() => { void d.run(() => giveBack(s.id)); }}>Do the hard one</Button> : <Button onClick={() => open({ is: 'change', of: s })}>Change</Button>}</> : a.word === 'Race day' ? <Button kind="sun" href="/fitness/record">Record it</Button> : f.today.off?.kind === 'ill' || f.today.off?.kind === 'hurt' && f.today.off.worse ? null : <><Button href="/fitness/record">A short walk</Button><Button href="/fitness/workouts">I want to train</Button></>}</DayAnswer>
    <Trouble of={d.error} />{s && waits(s.id) && <Text size={2} tone="mut">Waiting for a connection.</Text>}{s && <OlderAstra of={s} />}
    {best && <Text size={2}>{`${best.say.replace(/\.$/, '')}.`}</Text>}
    {s && !rest && (better || s.eased) ? <Line gap={2}>{better && <Button onClick={() => { move(s, today, at!); }}>{`Put it at ${at}`}</Button>}{s.eased && <Button onClick={() => open({ is: 'change', of: s })}>Change it</Button>}</Line> : null}</Stack>;
}
/** What it goes by. Null when nothing's known of them but their training. */
export const Why = ({ f }: { f: Fitness }) => f.today.why.length ? <WhyRows label="Why" rows={whyOf(f.today.why)} /> : null;
/** Where the hard one it was has gone, once today's been made easier. */
export function WhatItMoves({ s, ahead }: { s: Session | null; ahead: Session[] }) {
  const to = s?.eased && movedTo(s, ahead); return to ? <section><Label>What it moves</Label><ComingRows label="What it moves" rows={[{ key: to.key, glyph: 'repeat', title: to.title, detail: to.detail, href: to.href }]} /></section> : null;
}

/* ---- done ---- */
type After = AnswerOf<'fitness.after'>; interface Drawn { hills: Height[]; best: { from: number; to: number } | null }
/** Its own hills: how high it went, or how hard it was where it went nowhere. Till they've come, and if there's no recording, the session's. */
function useDrawn(a: FitBrief, best: After['best'] | undefined): Drawn | null {
  const [got, set] = useState<Awaited<ReturnType<typeof traces>>>(null); useEffect(() => { let on = true; if (a.recorded) traces(a, { in: 'this' }).then((t) => { if (on && t) set(t); }, () => {}); return () => { on = false; }; }, [a.id, a.recorded]);
  return useMemo(() => {
    if (!got) return null; const e = got.each, real = (c?: ArrayLike<number> | null) => c ? Array.from(c, (v) => Number.isFinite(v) ? v : null) : [], up = real(e.ele), rose = up.reduce<[number, number]>((r, v) => v === null ? r : [Math.min(r[0], v), Math.max(r[1], v)], [Infinity, -Infinity]), pick = [rose[1] - rose[0] >= 30 ? up : [], real(e.pwr), real(e.hr)].find((c) => c.filter((v) => v !== null && v > 0).length > 60);
    if (!pick) return null; const part = best ? bestOf(e, best.kind === 'power' ? { secs: best.at } : { metres: best.at }) : null, n = pick.length; return { hills: heightsOf(pick), best: part && { from: part.from / n, to: Math.min(1, part.to / n) } };
  }, [got, best]);
}
export function TheDone({ a, s, f, said }: { a: FitBrief; s: Session | null; f: Fitness; said: string }) {
  const r = useAfter(a.id), after = r.data, drawn = useDrawn(a, after?.best), how = useLatest((v: string) => felt(a.id, Number(v))), name = s?.workout.name ?? a.title, best = after?.best, figures = [[minutesSaid(a.minutes).replace(/ min$/, a.minutes < 60 ? ' min' : ''), 'time'], a.distance && [distance(a.distance), 'distance'], a.climb && a.climb >= 20 ? [height(a.climb), 'climbed'] : a.power && [`${a.power} W`, 'average'], a.load && [load(a.load), 'load']].filter((x): x is [string, string] => !!x), gain = after && gainSaid(after);
  return <Stack gap={4}><DayDone was={best ? `${name}, done` : 'Done'} title={best?.say ?? name} hills={drawn?.hills ?? (s ? hillsFor(s, usedOf(f.numbers)) : hillsOf([{ for: 60, hard: .5 }]))} best={best && drawn?.best ? { ...drawn.best, said: best.kind === 'power' ? `${best.value} W` : minutesSaid(best.value / 60) } : null} figures={figures.map(([value, of]) => ({ value, name: of }))}><Button href={`/fitness/activities/${a.id}`}>Look at it</Button></DayDone>
    {online.value ? <Picks named label="How did it feel?" as="even" value={how.shown ?? feltAs(a.effort)} onChange={how.put} options={FELT} /> : <NeedsConnection>Saying how it felt needs a connection.</NeedsConnection>}<Trouble of={how.error} />
    {gain && <section><Label>What it did</Label><Moved by={gain.by}>{gain.say}</Moved></section>}{after?.changed && <Changed of={after.changed} />}
    {(s || said) && <Text size={2} tone="mut">{[s && `Planned as ${s.workout.name}. ${matchSaid(s.is.minutes, a.minutes)}.`, said].filter(Boolean).join(' ')}</Text>}</Stack>;
}
/** What the plan did about one, and the way to keep it as it was. */
export function Changed({ of }: { of: NonNullable<After['changed']> }) {
  const [kept, keep] = useState(false), d = useDoing(); if (kept) return null;
  return <section><Label end={of.journal ? <Button kind="plain" disabled={!!d.busy || !online.value} onClick={() => { void d.run(() => putBack(of.journal!)).then((r) => { if (r.ok) keep(true); }); }}>Keep it as it was</Button> : undefined}>What changes</Label>{of.session ? <Rows><Row wrap title={of.say} href={`/fitness/session/${of.session}`} /></Rows> : <Card title={of.say} />}<Trouble of={d.error} /></section>;
}
/** The same two, on the page of one that's not long done. */
export function WhatItDid({ id }: { id: string }) { const { data: a } = useAfter(id), gain = a && gainSaid(a); return !a ? null : <>{gain && a.gained > 0 && <section><Label>What it did</Label><Moved by={gain.by}>{gain.say}</Moved></section>}{a.changed && <Changed of={a.changed} />}</>; }
