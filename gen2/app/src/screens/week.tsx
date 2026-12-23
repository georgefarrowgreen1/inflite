// A week of the day, at /week and /week/2026-12-21: seven columns by the hour, or on a phone seven days one under another.
import { useState } from 'preact/hooks';
import { Banner, Title, WeekGrid, WeekPage } from '@inflite/ui';
import { AddButton, AddSheet } from '../parts/add.tsx';
import { mondayOf, weekName } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { isOpen } from '../parts/item.tsx';
import { Me } from '../parts/me.tsx';
import { useNow } from '../parts/now.ts';
import { Failed, MissingSources, Older } from '../parts/state.tsx';
import { viewsOf } from '../parts/views.ts';
import { isEmpty, lacking, timeOf, weekOf } from '../parts/week.ts';
import { AddThere, Turning, useStay } from '../parts/weeks.tsx';
import { addDays, dateName, isDay } from '../parts/words.ts';
import { useTitle, type ScreenProps } from '../router.ts';

export default function Week({ params }: ScreenProps) {
  const { today, now, zone } = useNow(), asked = params.date ?? '', day = isDay(asked) ? asked : today, from = mondayOf(day), here = from === mondayOf(today), r = useDays({ from, to: addDays(from, 7) }), [add, set] = useState<{ day: string; from: string } | null>(null), stay = useStay();
  const week = weekOf(from, r.data?.days ?? [], { now, today, zone, isOpen }), name = weekName(from, today), missing = lacking(r.data?.missing ?? []), lost = !r.data && !!r.error && !r.waiting, to = (d: string) => mondayOf(d) === mondayOf(today) ? '/week' : `/week/${d}`; useTitle(here ? 'Week' : `Week of ${dateName(from, today)}`);
  return <WeekPage onPress={stay} head={<><Title title="Week" sections={viewsOf('week', here ? today : day, today)} end={<><AddButton over={{ day: here ? today : day }} /><Me /></>} />
    <Turning what="week" title={name} before={to(addDays(day, -7))} after={to(addDays(day, 7))} today={here ? undefined : '/week'} /></>}>
    {lost ? <Failed error={r.error!} what="This week" onRetry={() => { void r.refresh(); }} /> : <>
      {r.data && r.error && r.error.code !== 'offline' && <Older of={r} />}{r.data && <MissingSources all={missing} />}{r.data && isEmpty(week) && !missing.length && <Banner action={<AddThere day={here ? today : from} />}>Nothing on this week</Banner>}
      <WeekGrid label={name} {...week} waiting={r.data ? undefined : `Opening ${name}`} onPick={(i, quarter) => set({ day: week.days[i]!.date, from: timeOf(week.hours, quarter) })} /></>}
    {add && <AddSheet kind="event" over={add} onClose={() => set(null)} />}</WeekPage>;
}
