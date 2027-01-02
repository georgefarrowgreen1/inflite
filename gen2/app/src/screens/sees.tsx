// "See what it sees": the day as it is, beside the day that assistant would be given now, and whether each thing in the one is in the other.
import { useEffect, useState } from 'preact/hooks';
import { sifted } from '@inflite/client';
import type { AnswerOf } from '@inflite/contract';
import { Button, Detail, Empty, Label, Rows, Stack, StandsAt, Text, Thing, Waiting } from '@inflite/ui';
import { call, failed, useRoute, type CallFailed } from '../data.ts';
import { useTitle, type ScreenProps } from '../router.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useNow } from '../parts/now.ts';
import { AREA_GLYPH, useShared } from '../parts/reach.tsx';
import { byNow, elsewhere, runOut, said, seesOnly } from '../parts/reach-said.ts';
import { movedSaid } from '../parts/coming-back.ts';
import type { Way } from '../parts/getting-in.ts';
import { Failed, Gone, MissingSources, Ready } from '../parts/state.tsx';
import { glyphOf } from '../parts/today.ts';
import { addDays, dateName, timeAt, weekdayName } from '../parts/words.ts';

type Day = AnswerOf<'day.get'>; type Its = AnswerOf<'access.sees'>;
export default function Sees({ params }: ScreenProps) {
  const all = useRoute('access.list', {}), w = all.data?.access.find((x) => x.id === params.id && x.kind === 'app'); useTitle(w && `What ${w.name} sees`);
  return <LiveOnly of={all} what="What it sees" lines={4}>{() => w?.reach ? <One key={w.id} of={w} /> : <Gone what="That assistant" href="/settings/access" back="See what can get in" why="Its access may have ended." />}</LiveOnly>;
}
const Is = ({ sees: yes }: { sees: boolean }) => <StandsAt tone={yes ? 'good' : undefined}>{yes ? 'Sees it' : 'Hidden'}</StandsAt>;
function One({ of: w }: { of: Way }) {
  const { now: at, today, zone } = useNow(), [next, turn] = useState(false), day = next ? addDays(today, 1) : today, mine = useRoute('day.get', { query: { from: day } }), { spaces } = useShared(), [held, set] = useState<{ day: string; mine: Day; its: Its } | null>(null), /* (the day as it was when it was held against theirs, without what's been locked since) */ both = held && { ...held, mine: sifted('day.get', held.mine), its: sifted('access.sees', held.its) }, [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0);
  // (its day is asked for as soon as there's one of theirs from now to hold it against, and again whenever that changes: something new here would seem to be hidden from it otherwise)
  const from = mine.data && !mine.stale ? mine.data : null, reach = JSON.stringify(w.reach);
  useEffect(() => { if (!from) return; let on = true; fail(null); call('access.sees', { params: { id: w.id }, query: { day } }).then((its) => { if (on) set({ day, mine: from, its }); }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [from, day, reach, tries]);
  const whose = (id: string) => id === 'me' ? 'Yours' : spaces.find((s) => s.id === id)?.name ?? 'Shared', now = both?.day === day ? both : null, its = w.reach && byNow(w.reach, at), off = !!movedSaid(w, location.host) || runOut(its, at) || !!(w.paused || w.barred), shut = off || !(both ? both.its.open : its?.scopes.includes('day:read'));
  // (what it's told of the day is what marks each thing in it. One that can't open the day may be let read some of what's there another way, so then nothing's marked, and each kind of thing is said instead)
  const rest = its ? elsewhere(its, !shut, off) : [], theirs = its && (its.spaces === 'all' ? 'Every space you’re in' : said(its, spaces, { now: at, zone }).whose);
  return <Detail title={`What ${w.name} sees`} lead={`${weekdayName(day)} ${dateName(day, today)}`}><Stack>
    {bad ? <Failed error={bad} what="What it sees" onRetry={() => again(tries + 1)} /> : <Ready of={mine} what="Your day" lines={4}>{() => shut ? <Text>{`${w.name} can’t open your day.${rest.some((x) => x.sees) ? ' It can still see some things by themselves, and they’re below.' : ''}`}</Text> : !now ? <Waiting lines={4} label="Asking what it sees" /> : now.mine.days.some((d) => d.moments.length) ? <Rows>{seesOnly(now.mine, now.its).map(({ of: m, sees: yes }) => <Thing key={m.id} wrap glyph={glyphOf(m)} title={m.title} detail={`${m.slot === 'timed' && m.at ? timeAt(zone, m.at) : m.slot === 'to-do' ? 'To do' : 'All day'}. ${whose(m.space)}`} end={<Is sees={yes} />} />)}</Rows> : <Empty title="Nothing’s on">{`There’s nothing here for you or for ${w.name} to see.`}</Empty>}</Ready>}
    {!shut && <><MissingSources all={mine.data?.missing} /><Button wide onClick={() => turn(!next)}>{next ? 'See today' : 'See tomorrow'}</Button></>}
    {rest.length > 0 && <div><Label>Elsewhere</Label><Rows>{rest.map((x) => <Thing key={x.of.id} glyph={AREA_GLYPH[x.of.id]} title={x.label} detail={x.sees && theirs ? theirs : 'All of it'} end={<Is sees={x.sees} />} />)}</Rows></div>}
    <Text size={2} tone="mut">{`Only you see what’s hidden. ${w.name} can tell that something’s off, but nothing about what’s in it.`}</Text>
    <Button wide href={`/settings/access/${encodeURIComponent(w.id)}`}>Change what it sees</Button></Stack></Detail>;
}
