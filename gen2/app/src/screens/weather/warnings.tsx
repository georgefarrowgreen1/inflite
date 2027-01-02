// Official warnings: each in a line, and all of it when it's asked for, or when a notice about it was opened (?warning=).
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Facts, Level, Line, Sheet, Stack, Text, Waiting } from '@inflite/ui';
import type { Read } from '../../data.ts';
import { LEVELS, spanOf, spotHref, type Fcast, type Spot } from '../../parts/sky.ts';
import { uncheckedSaid, whatOf } from './telling.ts';

type Warning = Fcast['warnings'][number]; const keyOf = (w: Warning) => w.id ?? `${w.title}${w.from}`;
/** `about`: the one a notice was about, by its id, until `shut`. */
export function Warnings({ f, of, spot, now, about, shut }: { f: Fcast; of: Read<Fcast>; spot: Spot | null; now: number; about?: string; shut: () => void }) {
  const [open, set] = useState<string | null>(null), retry = () => { void of.refresh(); }, w = f.warnings.find((x) => open !== null ? keyOf(x) === open : about !== undefined && x.id === about), close = () => { if (open !== null) set(null); else shut(); };
  return <>{f.warnings.map((x) => <Card key={keyOf(x)} title={x.title} whole onOpen={() => set(keyOf(x))}><Stack gap={2}><Line gap={2}><Level of={x.level}>{LEVELS[x.level].name}</Level><Text as="span" size={2} strong>{spanOf(x, f.zone, now)}</Text></Line><Text size={2}>{LEVELS[x.level].means}</Text></Stack></Card>)}
    {!f.covered ? <Text size={2} tone="mut">InFlite doesn’t read official warnings for this place. Its own weather service will have them.</Text> : !f.checked && <Line gap={2}><Text as="span" size={2} tone="mut">{uncheckedSaid(f.unread, !!f.warnings.length)}</Text><Button kind="plain" label="Try again to check official warnings" onClick={retry}>Try again</Button></Line>}
    {w ? <OneWarning w={w} f={f} spot={spot} now={now} onClose={close} />
      : about && open === null && <NotHere key={about} id={about} f={f} of={of} onClose={shut} />}</>;
}
/** All of one. The iPhone app opens it by itself (../../native/weather.tsx). */
export const OneWarning = ({ w, f, spot, now, onClose }: { w: Warning; f: Fcast; spot: Spot | null; now: number; onClose: () => void }) => <Sheet title={w.title} onClose={onClose}><Stack><Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" strong>{spanOf(w, f.zone, now)}</Text></Line><Text>{LEVELS[w.level].means}</Text>{w.text && <Text>{w.text}</Text>}{w.advice && <Text>{w.advice}</Text>}{(w.area ?? w.issuer) && <Facts items={[...(w.area ? [['Where', w.area] as [string, string]] : []), ...(w.issuer ? [['From', w.issuer] as [string, string]] : [])]} />}<Line gap={2}><Button glyph="pin" href={spotHref(spot ?? {}, 'map')}>See it on the map</Button>{w.url && <Button href={w.url}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button>}</Line></Stack></Sheet>;
/** A notice was about one that isn't here. That's looked at again first: what's kept may be from before it, and nobody's told that it's over unless it's known. */
function NotHere({ id, f, of, onClose }: { id: string; f: Fcast; of: Read<Fcast>; onClose: () => void }) {
  const [since] = useState(() => Date.now()); useEffect(() => { void of.refresh(); }, []);
  const it = whatOf(f, id, { stale: of.stale || of.at < since, asking: !of.error });
  return it === 'wait' ? <Sheet title="Official warning" onClose={onClose}><Waiting lines={2} label="Looking for the warning" /></Sheet> : it === 'unsure'
    ? <Sheet title="That warning couldn’t be checked" onClose={onClose} footer={<Button kind="go" onClick={() => { void of.refresh(); }}>Try again</Button>}><Text>It may still be in force, so go by what you were told until it can be.</Text></Sheet>
    : <Sheet title="That warning is over" onClose={onClose}><Text>{f.warnings.length ? 'It’s no longer in force. What is in force now is at the top of the page.' : 'It’s no longer in force, and there are no others here.'}</Text></Sheet>;
}
