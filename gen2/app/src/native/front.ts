// What's behind each of the doors at the foot of the app's Fitness, in a few words: the routes that are kept, the next outing with others and what's wearing out. What isn't known yet is left out, and the page never waits for it.
import { useMemo } from 'preact/hooks';
import { me, useRoute } from '../data.ts';
import { ahead } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { faceOf } from '../parts/faces.ts';
import { lookShare } from '../parts/fit/gear.ts';
import { cap, count, dayShort, daysFrom, distance, listOf, weekdayName } from '../parts/words.ts';
import { lineOf } from '../screens/fitness/routes/keeping.ts';
import { useKept } from '../screens/fitness/routes/rows.tsx';
import { outingsIn } from './friends-paper.ts';
import { boxOf, type Behind } from './front-bits.ts';
import { leftSaid } from './gear-paper.ts';
import { picOf } from './wires.tsx';

export function useBehind(on: boolean, { today, now }: { today: string; now: number }): Behind {
  const kept = useKept(), gear = useRoute('gear.list', on ? {} : null, { fresh: 60e3 }).data?.gear, [week, after] = ahead(today, 0), a = useDays(week!), b = useDays(after!), who = useRoute('people.list', on ? {} : null, { fresh: 60e3 }).data?.people, own = me.value?.account;
  const next = useMemo(() => outingsIn([...a.data?.days ?? [], ...b.data?.days ?? []], today, now)[0], [a.data, b.data, today, now]), last = kept.all?.reduce((x, y) => !x || y.updated > x.updated ? y : x, kept.all[0]), shape = last && boxOf(lineOf(last));
  const bikes = gear?.filter((g) => g.kind === 'bike' && !g.retired) ?? [], pair = gear?.filter((g) => g.kind === 'shoes' && !g.retired).sort((x, y) => y.distance - x.distance)[0], worn = bikes.flatMap((g) => g.look.map((l) => ({ l, g, share: lookShare(l, g.distance) }))).sort((x, y) => y.share - x.share)[0], with_ = next?.m.with?.filter((p) => p.id !== own) ?? [], far = next ? daysFrom(today, next.day) : 0;
  return !on ? {} : { ...(kept.all ? { routes: { count: kept.all.length, ...(shape ? { shape } : {}) } } : {}),
    ...(next ? { out: { says: `${far < 2 ? cap(dayShort(next.day, today)) : weekdayName(next.day)}${with_.length ? `, with ${with_.length > 2 ? `${with_[0]!.name.split(' ')[0]} and ${with_.length - 1} more` : listOf(with_.map((p) => p.name.split(' ')[0]!))}` : ''}`, faces: with_.map((p) => { const pic = picOf(faceOf(who?.find((x) => x.id === p.id)?.account ?? undefined)); return { id: p.id, name: p.name, ...(pic ? { pic } : {}) }; }) } } : {}),
    ...(worn && worn.share >= .5 ? { bikes: `${worn.l.name}: ${leftSaid(worn.l, worn.g.distance).replace(/^[AT]/, (x) => x.toLowerCase())}` } : bikes.length ? { bikes: count(bikes.length, 'bike') } : pair ? { shoes: `${pair.name}: ${distance(pair.distance)}` } : {}) };
}
