// What a warning on the rain map says.
import { Button, Facts, Level, Line, Sheet, Stack, Text } from '@inflite/ui';
import type { Warning } from '../../parts/rain-map.ts';
import { LEVELS, spanOf, type Fcast } from '../../parts/sky.ts';

/** `f`: the forecast the map's for, which has the whole of a warning when it's for the same place. */
export function WarningsHere({ all, f, now, onClose }: { all: Warning[]; f: Fcast; now: number; onClose: () => void }) {
  const one = all.length === 1; return <Sheet title={one ? all[0]!.title : 'Warnings here'} onClose={onClose}><Stack gap={6}>{all.map((w) => { const full = f.warnings.find((x) => x.id ? x.id === w.id : x.title === w.title && x.from === w.from); return <Stack key={w.id}>{!one && <Text as="h3" size={4} strong>{w.title}</Text>}
    <Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" strong>{spanOf(w, f.zone, now)}</Text></Line><Text>{LEVELS[w.level].means}</Text>{full?.text && <Text>{full.text}</Text>}{full?.advice && <Text>{full.advice}</Text>}
    {(full?.area ?? w.issuer) && <Facts items={[...(full?.area ? [['Where', full.area] as [string, string]] : []), ...(w.issuer ? [['From', w.issuer] as [string, string]] : [])]} />}{w.url && <Line><Button href={w.url} label={one ? undefined : `Open it at ${w.issuer ?? 'where it came from'}: ${w.title}`}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button></Line>}</Stack>; })}</Stack></Sheet>;
}
