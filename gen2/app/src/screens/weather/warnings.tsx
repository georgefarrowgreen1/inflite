// Official warnings: each in a line, and all of it when it's asked for.
import { useState } from 'preact/hooks';
import { Banner, Button, Card, Facts, Level, Line, Sheet, Stack, Text } from '@inflite/ui';
import { LEVELS, spanOf, type Fcast } from '../../parts/sky.ts';

export function Warnings({ f, now, retry }: { f: Fcast; now: number; retry: () => void }) {
  const [open, set] = useState<number | null>(null), w = open === null ? undefined : f.warnings[open];
  return <>{f.warnings.map((x, i) => <Card key={`${x.title}${x.from}`} title={x.title} actions={<Button onClick={() => set(i)} popup="dialog" label={`Read all of it: ${x.title}`}>Read all of it</Button>}><Stack gap={2}><Line gap={2}><Level of={x.level}>{LEVELS[x.level].name}</Level><Text as="span" size={2} strong>{spanOf(x, f.zone, now)}</Text></Line><Text size={2}>{LEVELS[x.level].means}</Text></Stack></Card>)}
    {!f.covered ? <Banner>InFlite doesn’t read official warnings for this place. Its own weather service will have them.</Banner> : !f.checked && <Banner action={<Button onClick={retry}>Try again</Button>}>{f.warnings.length ? 'Some official warnings couldn’t be checked just now, so there may be others.' : 'Official warnings couldn’t be checked just now, so there may be some in force.'}</Banner>}
    {w && <Sheet title={w.title} onClose={() => set(null)}><Stack><Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" strong>{spanOf(w, f.zone, now)}</Text></Line><Text>{LEVELS[w.level].means}</Text>{w.text && <Text>{w.text}</Text>}{w.advice && <Text>{w.advice}</Text>}{(w.area ?? w.issuer) && <Facts items={[...(w.area ? [['Where', w.area] as [string, string]] : []), ...(w.issuer ? [['From', w.issuer] as [string, string]] : [])]} />}{w.url && <Button href={w.url}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button>}</Stack></Sheet>}</>;
}
