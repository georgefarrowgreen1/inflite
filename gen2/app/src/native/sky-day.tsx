// A day of weather, for the app to draw from 14 on. It asks for what the web's own page does (../screens/weather/day.tsx), and the days either side are turned to in place.
import { useRef, useState } from 'preact/hooks';
import { online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { asOf, hoursOn, reaches } from '../parts/sky.ts';
import { HOUR, dayAt, isDay, timeAt } from '../parts/words.ts';
import { WhoseSheet } from '../screens/weather/credits.tsx';
import { asking, useKept, useSpot } from '../screens/weather/places.tsx';
import { units } from '../screens/weather/units.tsx';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { dayPage } from './near-sky.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofForecast, onwards, sceneOf } from './scene.ts';
import { viewOf } from './weather-paper.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const SkyDay: Maker = (p) => deep14() && p.id && isDay(p.id) ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default SkyDay;
function Whole({ at, id, query, say }: MakerProps) {
  const u = units.value, { now } = useNow(), kept = useKept(), { spot } = useSpot(query, kept.all), [day, turnTo] = useState(id!), was = useRef(id); if (was.current !== id) { was.current = id; turnTo(id!); }
  const all = useRoute('weather.get', asking(spot, u)), its = useRoute('weather.get', asking(spot, u, day), { hold: true }), shell = useShellSaid(at), f = all.data && asOf(all.data, now), up = { href: '/weather', label: 'Weather' };
  // (until its own come, or when they can't, the day's hours are what the next two days' have of it)
  const own = its.data?.hours[0] && f && dayAt(f.zone, its.data.hours[0].at) === day ? its.data.hours : undefined, some = f ? hoursOn(f, day) : [], left = !!f && !own && !reaches(f, day), last = some[some.length - 1];
  const known = f && sceneOf(ofForecast(f, now), viewOf(f.ground), now), scene = known ? { ...known, hours: onwards(f!, now, own) } : undefined;
  const made = f && dayPage({ f, now, u, day, spot: spot ?? null, ...(own ? { its: own } : {}), waiting: left && !its.error, ...(left && its.error ? { none: online.value ? 'The rest of this day’s hours couldn’t be read just now.' : last ? `The hours after ${timeAt(f.zone, Date.parse(last.at) + HOUR)} aren’t on this phone yet.` : 'The hours of this day aren’t on this phone yet.' } : {}), ...(scene ? { scene } : {}), notes: shell });
  const turn = (by: string) => () => { const to = made?.turns[by]; if (to) turnTo(to); };
  usePaper(say, made ? made.page : all.error && !all.waiting ? all.error.code === 'cannot' ? { title: 'The weather', look: 'plain', up, parts: [{ id: 'none', k: 'deepSay', title: 'Where do you want the weather for?', text: 'Once there’s a place, the days ahead are here.' }, { id: 'find', k: 'acts', acts: [{ id: 'place', label: 'Choose a place', kind: 'go', href: '/weather' }] }] } : lost('This day', all.error, online.value, { up }) : undefined, {
    [AGAIN]: () => { void all.refresh(); void its.refresh(); }, before: turn('before'), after: turn('after'), whose: () => f && sheet((shut) => <WhoseSheet f={f} now={now} onClose={shut} />),
  }); return null;
}
