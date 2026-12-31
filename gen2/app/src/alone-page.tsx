// Weather by itself, at weather.inflite.ai: the same screens as in InFlite, with their own frame round them and nothing of the rest. Anyone can use it, signed
// in or not. Only that build has this (alone.ts).
import { useEffect } from 'preact/hooks';
import { FrameAlone, useNarrow } from '@inflite/ui';
import { HOME, NAME } from './alone.ts';
import { me, state } from './data.ts';
import { useFaces } from './parts/faces.ts';
import { near, warmth } from './parts/sky.ts';
import { at, closePane, upPane } from './router.ts';
import { toKept, useKept } from './screens/weather/places.tsx';
import { units } from './screens/weather/units.tsx';
import { AskOlder, Notices, Show, getReady } from './shell.tsx';

export default function AlonePage() {
  const w = at.value, now = state.value, kept = useKept(), narrow = useNarrow(), u = units.value, q = w.list.query, map = w.pane?.params.map === 'yes';
  useEffect(() => { if (now === 'in') getReady(); }, [now]); useFaces(now === 'in' && !!me.value);
  if (now === 'shut') return <Show of={{ screen: 'connect', params: {}, query: {}, title: NAME }} />;
  if (w.bare) return <><Show of={w.list} /><AskOlder /></>;
  const spot = q.lat && q.lon ? { lat: +q.lat, lon: +q.lon } : null, on = (p: typeof kept.all[number]) => w.list.screen === 'weather' && !map && (q.item ? false : q.place ? q.place === p.id : spot ? near(p, spot) : !!p.home);
  return <><FrameAlone name={NAME} home={`${HOME}/`} parts={[{ label: 'Rain map', glyph: 'rain', href: '/weather/map', on: map }]} keptAs="Your places" kept={kept.all.map((p) => ({ label: p.label, glyph: p.home ? 'home' : 'pin', href: toKept(p), end: p.now ? warmth(p.now.temp, u) : undefined, on: on(p) }))}
    pane={w.pane && <Show key={w.path.split('?')[0]} of={w.pane} pane />} onClosePane={narrow ? upPane : closePane} paneTitle={w.pane?.title}><Notices /><Show key={w.list.screen} of={w.list} /></FrameAlone><AskOlder /></>;
}
