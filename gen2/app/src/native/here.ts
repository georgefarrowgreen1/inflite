// The valley where they live, for any page the app draws: today's own forecast, which is on this device already, and none at all when they've hidden the weather.
import { me } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { NONE, shown } from '../parts/shows.ts';
import { addDays } from '../parts/words.ts';
import type { Scene, View } from './paper.ts';
import { ofDay, sceneOf } from './scene.ts';

/** (the week is what Today asks for as well, so it's one question between them) */
export function useScene(view: View, more?: Pick<Scene, 'climb'>): Scene | undefined {
  const { now, today } = useNow(), from = mondayOf(today), r = useDays({ from, to: addDays(from, 7) }), d = r.data?.days.find((x) => x.date === today), who = me.value;
  return sceneOf(d && ofDay(shown(d, who?.day ?? NONE, today), r.at || now, who?.home?.lat), view, now, more);
}
