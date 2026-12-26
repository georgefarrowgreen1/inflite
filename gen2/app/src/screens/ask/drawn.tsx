// A step of a plan, drawn from what ./drawn.ts makes of it. It comes with Ask, and what draws a map comes after it, as anywhere (parts/map/map.tsx).
import { useMemo } from 'preact/hooks';
import { Changing, DateTile, Drawn, Glyph, Line, Meter, RouteLine, Shape, Stack, Text, WeekBars, type GlyphName } from '@inflite/ui';
import { drawnOf as shapeOf, hardSaid, levelsFor } from '../../parts/fit/workout.ts';
import { MapView } from '../../parts/map/map.tsx';
import { drawn } from '../fitness/route.ts';
import type { Drew, Picture, Spot } from './drawn.ts';

const MARK: Record<Extract<Picture, { is: 'went' }>['as'], GlyphName> = { completed: 'check', reduced: 'part', skipped: 'close' };
/** `gone` and `clash` are said under it, whatever's drawn. */
export const StepDrawn = ({ of: { of, say, words }, gone, clash }: { of: Drew; /** its time has gone */ gone?: boolean; /** it runs into something */ clash?: boolean }) =>
  <Stack gap={2}><Drawn title={of.title} detail={of.detail} lead={of.tile && <DateTile {...of.tile} />} picture={of.picture && hasPicture(of.picture) ? <Pictured of={of.picture} /> : undefined} figures={of.figures} words={words} />
    {of.says?.map((x) => <Text size={2} key={x}>{x}</Text>)}{say && <Text size={2} tone="mut">{say}</Text>}{gone && <Text size={2} tone="bad">The time for this has gone.</Text>}{clash && <Text size={2} tone="bad">Clashes.</Text>}</Stack>;
/** (what's lifted isn't harder or easier than an hour's best, so it has no shape: its steps are written out) */
const hasPicture = (p: Picture) => p.is !== 'shape' || p.workout.sport !== 'strength';
function Pictured({ of: p }: { of: Picture }) {
  if (p.is === 'way') return <Way line={p.line} title={p.title} />;
  if (p.is === 'shape') { const { workout: w, ftp } = p, n = ftp ? { ftp } : {}; return <Shape label={`The shape of ${w.name}`} steps={shapeOf(w, n)} levels={levelsFor(w.sport)} format={(x) => hardSaid(w.sport, x, n)} />; }
  if (p.is === 'change') return <Stack gap={3}>{p.week && <WeekBars {...p.week} />}{p.rows.map((r) => <div key={r.name}>{r.name && <Text size={2} tone="mut">{r.name}</Text>}<Changing was={r.was} to={r.to} label={r.label} /></div>)}</Stack>;
  if (p.is === 'moved') return <Line gap={3}><When {...p.from} /><Glyph name="next" label="to" /><When {...p.to} to /></Line>;
  return <Stack gap={3}><Line gap={2}><Glyph name={MARK[p.as]} /><Text as="span" strong>{p.said}</Text></Line>{p.effort !== null && <Meter label="Effort" said={`${p.effort} out of 10`} parts={[{ share: p.effort / 10, name: 'Effort' }]} />}</Stack>;
}
const When = ({ tile, time, to }: Spot & { to?: boolean }) => <Stack gap={1}><DateTile {...tile} /><Text size={2} tone={to ? undefined : 'mut'} strong={to} num>{time}</Text></Stack>;
function Way({ line, title }: { line: [number, number][]; title: string }) {
  const box = useMemo(() => drawn(line), [line]), label = `Where ${title} goes`; return box && <MapView label={label} lines={[{ id: 'way', line }]} view={{ is: 'fit' }} use="still" size="card" instead={<RouteLine {...box} label={label} />} />;
}
