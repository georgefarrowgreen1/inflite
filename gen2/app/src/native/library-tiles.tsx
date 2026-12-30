// The four places over Library, for an app with the glass look: each asks what its own page asks, no sooner than it would be asked again there, and none of
// them is waited for. What somebody has hidden from their day is hidden here too.
import { useEffect, useState } from 'preact/hooks';
import { changes, load, me, useRoute } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { LOOK, homeOf } from '../parts/home.ts';
import { lettersLeft } from '../parts/letters-left.ts';
import { useNow } from '../parts/now.ts';
import { NONE, shown } from '../parts/shows.ts';
import { hourNow, rainSaid } from '../parts/today.ts';
import { addDays } from '../parts/words.ts';
import { namesOf, tilesOf, type Tile } from './library-look.ts';

const HOUR = 36e5, MIN = 60e3;
type Sums = { week: typeof import('../screens/fitness/week.ts'); front: typeof import('../screens/money/front.tsx') };
/** `on`: they're to be shown, so that nothing's asked for otherwise. `two`: only Money and Mail are. */
export function useTiles(on: boolean, mails: boolean, two = false): Tile[] {
  const { now, today, zone } = useNow(), who = me.value, from = mondayOf(today), off = new Set<string>(who?.day?.off ?? []), yes = on && !!who;
  const days = useDays({ from, to: addDays(from, 7) }), day = days.data?.days.find((x) => x.date === today), weather = day && shown(day, who?.day ?? NONE, today).weather, hour = hourNow(weather, now);
  // (only looked at: asking for it outright would open Fitness for somebody who's never used it)
  const lives = useRoute('fitness.get', yes && !two ? LOOK : null, { fresh: 5 * MIN }), fit = yes && !two && homeOf(lives) === 'here' && !off.has('training');
  const week = useRoute('fitness.week', fit ? { query: { from } } : null, { fresh: 5 * MIN }).data, form = useRoute('fitness.progress', fit ? { query: { from: addDays(today, -41), to: addDays(today, 1) } } : null, { fresh: HOUR }).data;
  const cash = useRoute('money.get', yes && !off.has('money') ? {} : null, { fresh: 5 * MIN }).data, post = useRoute('mail.list', yes && mails ? { query: { box: 'inbox', sort: 'people', apart: '1' } } : null, { fresh: MIN }).data;
  // (the sums are the pages' own, and are only fetched once there's something to add up)
  const [sums, got] = useState<Partial<Sums>>({}), wantsWeek = !!week && !sums.week, wantsFront = !!cash && !sums.front;
  useEffect(() => { if (wantsWeek) void load.quietly(() => import('../screens/fitness/week.ts')).then((week) => got((was) => ({ ...was, week })), () => {}); }, [wantsWeek]);
  useEffect(() => { if (wantsFront) void load.quietly(() => import('../screens/money/front.tsx')).then((front) => got((was) => ({ ...was, front })), () => {}); }, [wantsFront]);
  if (!yes) return []; const s = week && sums.week ? sums.week.weekSums(sums.week.linesOf(week, zone, today, changes.value)) : null, m = cash && sums.front ? sums.front.monthNow(cash, today) : null, left = lettersLeft(post, now) ?? post?.unread;
  return tilesOf({
    weather: weather && hour ? { temp: hour.temp, says: rainSaid(weather.say) } : null, fitness: s && { kept: s.kept, asked: s.asked.count }, form: (form?.days ?? []).filter((d) => d.day <= today).map((d) => d.fitness),
    month: m && { currency: m.currency, in: m.x.in, out: m.x.out }, mail: !mails ? undefined : post && left !== undefined ? { unread: left, from: namesOf(post.threads) } : null,
  });
}
