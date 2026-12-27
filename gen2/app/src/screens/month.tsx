// A month of the day, at /month, /month/2026-12 and /month/2026-12-21. With room, what's on is in each day. On a phone it's a month to pick from, with
// the day that's been picked under it: that day is in the address, so that Back goes to the one before.
import { Banner, Button, Label, MonthGrid, Stack, Title, Waiting, WeekPage, useNarrow } from '@inflite/ui';
import { AddButton } from '../parts/add.tsx';
import { firstOf, monthBy, monthTitle, weeksOf } from '../parts/days.ts';
import { Moments, useDays } from '../parts/days.tsx';
import { isOpen } from '../parts/item.tsx';
import { Me } from '../parts/me.tsx';
import { useNow } from '../parts/now.ts';
import { Failed, MissingSources, Older } from '../parts/state.tsx';
import { viewsOf } from '../parts/views.ts';
import { hrefOfDay, lacking, monthAsked, monthOf } from '../parts/week.ts';
import { AddThere, Turning, useStay } from '../parts/weeks.tsx';
import { addDays, dayName, weekdayName } from '../parts/words.ts';
import { useTitle, type ScreenProps } from '../router.ts';

const HEADS = Array.from({ length: 7 }, (_, i) => weekdayName(addDays('2026-12-21', i)));
export default function Month({ params }: ScreenProps) {
  const { today, now, zone } = useNow(), narrow = useNarrow(), stay = useStay(), { month, day, chosen } = monthAsked(params.date ?? '', today), here = month === firstOf(today), all = weeksOf(month).flat(), r = useDays({ from: all[0]!, to: addDays(all.at(-1)!, 1) });
  const name = monthTitle(month, today), missing = lacking(r.data?.missing ?? []), lost = !r.data && !!r.error && !r.waiting, to = (m: string) => m === firstOf(today) ? '/month' : `/month/${m.slice(0, 7)}`, it = r.data?.days.find((d) => d.date === day); useTitle(here ? 'Month' : name);
  const weeks = monthOf(month, r.data?.days ?? [], { now, today, zone, isOpen }, narrow || chosen ? day : undefined, (d) => d === today ? '/month' : `/month/${d}`);
  return <WeekPage onPress={stay} head={<><Title title="Month" sections={viewsOf('month', day, today)} end={<><AddButton over={{ day }} /><Me /></>} />
    <Turning what="month" title={name} before={to(monthBy(month, -1))} after={to(monthBy(month, 1))} today={here && (day === today || !narrow) ? undefined : '/month'} /></>}>
    {lost ? <Failed error={r.error!} what="This month" onRetry={() => { void r.refresh(); }} /> : <>
      {r.data && r.error && r.error.code !== 'offline' && <Older of={r} />}{r.data && <MissingSources all={missing} />}{!narrow && r.data && !missing.length && !r.data.days.some((d) => d.moments.length) && <Banner action={<AddThere day={day} />}>Nothing on this month</Banner>}
      <MonthGrid label={name} heads={HEADS} weeks={weeks} waiting={r.data ? undefined : `Opening ${name}`} />
      {narrow && <Stack gap={2}><Label end={<Button kind="plain" href={hrefOfDay(day)}>Open the day</Button>}>{dayName(day, today)}</Label>{!r.data ? <Waiting lines={2} /> : it?.moments.length ? <Moments of={it} plain /> : <Banner action={<AddThere day={day} />}>Nothing planned</Banner>}</Stack>}</>}</WeekPage>;
}
