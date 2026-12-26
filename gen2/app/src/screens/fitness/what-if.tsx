// What if, at /fitness/season/what-if: a race, a week lost or a day more, tried on the year before anything's changed. What it would be is over what it is.
import { useMemo, useState } from 'preact/hooks';
import { Button, Field, Line, Picks, Season as Picture, SeasonWait, Select, Stack, Title, Waiting, WouldBe, say } from '@inflite/ui';
import type { Matters, Race, Season } from '@inflite/contract';
import { newId, online } from '../../data.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection, Older } from '../../parts/state.tsx'; import { addDays, isDay } from '../../parts/words.ts'; import { go, type ScreenProps } from '../../router.ts';
import { KINDS } from './plan-draft.ts'; import { setRace, told } from './race-reads.ts'; import { MATTERS } from './race-sheets.tsx'; import { breakId, setBreak, setDays, useSeason, useTry, type Ask } from './reads.ts'; import { alongIn, flagsIn, heightsIn, monthsIn, nowIn, weeksIn, wouldBe, wrongDays } from './season-words.ts'; import { mondayOf } from './week.ts';

const DO = [{ value: 'race', label: 'Add a race' }, { value: 'break', label: 'Lose a week' }, { value: 'day', label: 'One more day' }] as const, BACK = { label: 'Back to your season', href: '/fitness/season' };
export default function WhatIf({ query }: ScreenProps) {
  const r = useSeason(), s = r.data?.season;
  return <Stack gap={4}><Title title="What if?" back={BACK} />{s ? <><Older of={r} /><Trying was={s} first={DO.find((d) => d.value === query.do)?.value ?? 'race'} /></> : r.error && !r.waiting ? <Failed error={r.error} what="Your season" onRetry={() => { void r.refresh(); }} /> : <><SeasonWait of="if" label="Loading your season" /><Waiting lines={3} /></>}</Stack>;
}
/** A day there's room round: eight weeks after the last of what's coming, or twelve from now. A Saturday, or a Sunday for a run. */
function likelyDay(s: Season): string { const last = s.races.filter((r) => r.days >= 0).at(-1)?.day, day = addDays(mondayOf(last ? addDays(last, 56) : addDays(s.today, 84)), 5); return day <= s.to ? day : addDays(mondayOf(addDays(s.today, 42)), 5); }
function Trying({ was, first }: { was: Season; first: typeof DO[number]['value'] }) {
  const { today } = useNow(), [is, be] = useState<typeof DO[number]['value']>(first), [name, call] = useState(''), [kind, sort] = useState<Race['kind']>('sportive'), [day, on] = useState(() => likelyDay(was)), [matters, much] = useState<Matters>('main'), [from, start] = useState(() => addDays(mondayOf(today), 14)), [to, end] = useState(() => addDays(mondayOf(today), 20)), [ids] = useState(() => ({ race: `rac_${newId('key')}`, stretch: breakId() })), d = useDoing();
  const wrong = is === 'race' ? !isDay(day) ? { day: 'Choose its day.' } : day < today ? { day: 'Choose a day that’s still to come.' } : day > was.to ? { day: 'Choose a day in the next ten months.' } : {} : is === 'break' ? wrongDays(from, to, today) : {}, bad = wrong as { day?: string; from?: string; to?: string }, called = name.trim() || 'A new race';
  const ask: Ask | null = Object.keys(wrong).length ? null : is === 'race' ? { do: 'race', name: called, kind, day, matters } : is === 'break' ? { do: 'break', kind: 'away', from, to, share: 0 } : { do: 'day' }, { of, ready, error } = useTry(ask), now = of?.season ?? was, field = (f: string) => bad[f as 'day'] ?? (error?.field === f ? error.message : d.error?.field === f ? d.error.message : undefined);
  const view = useMemo(() => ({ weeks: weeksIn(now), was: heightsIn(was), months: monthsIn(now), flags: flagsIn(now) }), [now, was]), lost = is === 'break' && !!of?.season.breaks.some((b) => b.id === 'new');
  const real = async () => {
    if (!of || !ready) return; const did = await d.run(async () => {
      if (is === 'race') { const { race, journal } = await setRace(ids.race, null, { name: called, kind, day, matters }); told(`Your season’s changed. “${race.name}” is in it`, journal); } else if (is === 'break') await setBreak({ kind: 'away', from, to, share: 0 }, null, 'Your season’s changed', ids.stretch); else if (of.days) await setDays(of.days); else say('That’s how it is already');
    }); if (did.ok) go('/fitness/season');
  };
  const missed = lost ? [{ at: alongIn(now, to), name: from === to ? 'A day lost' : 'Time lost', asked: true }] : [];
  return <Stack gap={3}><Picks label="What if" value={is} onChange={(v) => { d.clear(); be(v); }} options={[...DO]} />
    <Picture light="day" title={of ? now.title : 'Your season'} detail={of ? now.say : was.say} label={`${now.title}. ${now.say}`} weeks={view.weeks} was={view.was} wasSaid="Your season as it is now" now={nowIn(now)} months={view.months} flags={[...view.flags, ...missed]} />
    {is === 'race' ? <><Field label="What’s it called?" value={name} onInput={call} maxLength={80} error={field('name')} /><Select label="What sort is it?" value={kind} onChange={sort} options={KINDS.map(({ value, label }) => ({ value, label }))} /><Field label="Day" type="date" value={day} onInput={on} error={field('day')} /><Picks named label="How much does it matter?" as="even" value={matters} onChange={much} options={MATTERS} /></> : is === 'break' && <><Field label="From" type="date" value={from} onInput={start} error={field('from')} /><Field label="Until" type="date" value={to} onInput={end} error={field('to')} /></>}
    {of && <WouldBe figures={wouldBe(was, now)} says={of.says} />}<Trouble of={error ?? d.error} but={['day', 'from', 'to', 'name']} /><NeedsConnection>Trying things needs a connection.</NeedsConnection>
    <Button wide kind="sun" disabled={!ready || !!d.busy || !online.value} onClick={() => { void real(); }}>{d.busy ? 'Changing it' : 'Make it real'}</Button><Line><Button href="/fitness/season">Leave it</Button></Line></Stack>;
}

