// An official warning, for the app to draw from 14 on: what the web opens over the weather (../screens/weather/warnings.tsx), as a page of its own.
import { useEffect, useState } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { asOf } from '../parts/sky.ts';
import { HOUR, addDays, lengthName, timeAt } from '../parts/words.ts';
import { asking, useKept, useSpot } from '../screens/weather/places.tsx';
import { whatOf } from '../screens/weather/telling.ts';
import { units } from '../screens/weather/units.tsx';
import type { MakerProps } from './made.ts';
import { barOf, keyOf, notHere, warnPage } from './near-sky.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Row } from './paper.ts';
import { usePaper, useShellSaid } from './wires.tsx';

const to2 = (n: number) => Math.round(n * 100) / 100;
export function Warned({ at, query, say }: MakerProps) {
  const id = query.warning!, { now } = useNow(), u = units.value, { warning: _, ...rest } = query, kept = useKept(), { spot } = useSpot(rest, kept.all), of = useRoute('weather.get', asking(spot, u), { every: 10 * 60e3, hold: true }), f = of.data && asOf(of.data, now), shell = useShellSaid(at), [since] = useState(() => Date.now());
  const w = of.data?.warnings.find((x) => keyOf(x) === id), map = useRoute('weather.warnings', w && f ? { query: { lat: to2(f.lat), lon: to2(f.lon) } } : null, { keep: false, hold: true }), on = w && map.data?.warnings.find((x) => x.id && w.id ? x.id === w.id : x.title === w.title && x.from === w.from);
  // (it's looked at again first: what's kept may be from before it, and nobody's told that it's over unless it's known)
  useEffect(() => { void of.refresh(); }, [id]);
  // what of their own is on while it's in force, where it's their home that it's for
  const days = w && f ? barOf(f, w, now, u).days : [], from = days[0], to = days.at(-1), home = spot === null && !!me.value, mine = useRoute('day.get', home && from && to ? { query: { from, to: addDays(to, 1) } } : null), ends = w ? w.to ? Date.parse(w.to) : Infinity : 0;
  const rows: Row[] = w && f ? (mine.data?.days ?? []).flatMap((d) => d.moments).filter((m) => m.slot === 'timed' && m.at && !m.past && Date.parse(m.at) < ends && Date.parse(m.until ?? m.at) + (m.until ? 0 : HOUR) > Math.max(now, Date.parse(w.from))).slice(0, 4).map((m) => ({ id: `mine:${m.id}`, title: m.title, glyph: glyphOf(m), detail: `On while it’s in force, from ${timeAt(f.zone, m.at!)}${m.until ? ` for ${lengthName((Date.parse(m.until) - Date.parse(m.at!)) / 60e3)}` : ''}`, href: hrefOf(m) })) : [];
  usePaper(say, f ? w ? warnPage({ f, w, now, u, spot: spot ?? null, mine: rows, notes: shell, ...(on ? { on } : {}) }) : notHere(asIs(whatOf(f, id, { stale: of.stale || of.at < since, asking: !of.error })), f.warnings.length > 0, spot ?? null, shell) : of.error && !of.waiting ? lost('That warning', of.error, online.value, { up: { href: '/weather', label: 'Weather' } }) : undefined, { [AGAIN]: () => { void of.refresh(); } });
  return null;
}
const asIs = (it: ReturnType<typeof whatOf>) => it === 'here' ? 'wait' : it;
