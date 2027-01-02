// Fitness in Settings: maps, recording, how you feel, your goals, and the way to your numbers.
import { useEffect, useState } from 'preact/hooks';
import type { BodyOf, Fitness as Its, Goal } from '@inflite/contract';
import { Button, Card, Choice, Empty, Label, Progress, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { call, failed, load, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx'; import { GoalSheet } from '../../parts/fit/goal-sheet.tsx'; import { goalSaid, goalWent } from '../../parts/fit/goals.ts';
import { homeOf } from '../../parts/home.ts'; import { useLooked } from '../../parts/looked.ts'; import { inApp } from '../../parts/in-app.ts'; import { useNow } from '../../parts/now.ts'; import { NeedsConnection, Ready } from '../../parts/state.tsx'; import { longWay } from '../../parts/words.ts';
import type { Section, Told } from '../settings.tsx';

const again = () => refresh((n) => n === 'fitness.get');
/** For its row in Settings, which only looks. Somebody whose Fitness is still in the older InFlite has theirs there, so no row, and nor has somebody who's never opened it. */
export const useFitness = (on: boolean): Told => { const home = homeOf(useLooked(on, 60e3)); return home === 'here' ? 'Your numbers, goals, maps and recording' : home ? null : undefined; };

export const Fitness: Section | null = () => {
  const r = useRoute('fitness.get', {}, { fresh: 60e3 }); if (homeOf(r) === 'older') return <Empty title="Your Fitness is still in the older InFlite" action={<Button href="/fitness">Go to Fitness</Button>}>Its settings are there too. Once it’s been brought across, they’re here.</Empty>;
  return <Ready of={r} what="Your Fitness settings" lines={6}>{(f) => <All f={f} />}</Ready>;
};
/** Keeps what's chosen. (The version is what it was last heard to be: where it's moved on since, it's asked for and tried once more.) */
export async function keepFit(was: number, settings: BodyOf<'fitness.set'>['settings']): Promise<void> { try { await call('fitness.set', { body: { version: was, settings } }); } catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; const now = await call('fitness.get'); await call('fitness.set', { body: { version: now.version, settings } }); } await again(); }
/** Whose maps they are. Each has to be said somewhere, and OpenStreetMap on the map as well. */
const SOURCES: [name: string, what: string, at: string][] = [['© OpenStreetMap contributors', 'The roads, and what’s on the map. ODbL', 'https://www.openstreetmap.org/copyright'], ['Department for Transport', 'How busy the roads are. Open Government Licence v3.0', 'https://roadtraffic.dft.gov.uk/'], ['Mapzen terrain tiles', 'How high the ground is, from the Environment Agency, Copernicus and others', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'], ['OpenFreeMap', 'Sends the map', 'https://openfreemap.org/'], ['© OpenMapTiles', 'Its layers. CC BY 4.0', 'https://www.openmaptiles.org/']];
export const MapSources = ({ onClose }: { onClose: () => void }) => <Sheet of="" title="Where maps and routes come from" onClose={onClose}><Rows>{SOURCES.map(([name, what, at]) => <Row key={name} wrap title={name} detail={what} href={at} />)}</Rows></Sheet>;
function Sources() {
  const [open, set] = useState(false); return <><Button onClick={() => set(true)}>Where maps and routes come from</Button>{open && <MapSources onClose={() => set(false)} />}</>;
}
function All({ f }: { f: Its }) {
  // (the version is what it was last heard to be, so that two switches one after the other are both kept)
  const save = (settings: BodyOf<'fitness.set'>['settings']) => keepFit(f.version, settings);
  const maps = useLatest((maps: 'now' | 'ask') => save({ maps })), ask = useLatest((ask: boolean) => save({ ask })), off = !online.value, n = f.numbers, numbers = [n.ftp && `FTP ${Math.round(n.ftp.value)} W`, n.max && `highest heart rate ${Math.round(n.max.value)}`, n.weight && `${n.weight.value} kg`].filter(Boolean).join(', ');
  return <Stack gap={5}><Rows><Row wrap title="Your numbers" detail={numbers || 'What you can hold, your heart and your weight. Everything else is worked out from them.'} href="/fitness/numbers" /><Row wrap title="Where it comes from" detail="What sends it, and whose word goes for your sleep" href="/fitness/sources" /><Row wrap title="Bikes and shoes" detail="How far each has been, and what wants seeing to" href="/fitness/gear" /><Row title="Units" detail={longWay().many.replace(/^./, (c) => c.toUpperCase())} href="/settings/look" /></Rows>
    <Goals all={f.goals} />
    <div><Label>Maps</Label><Stack gap={2}><Choice label="Maps" value={maps.shown ?? f.settings.maps} onChange={(v) => { if (off) say('Changing this needs a connection.'); else maps.put(v); }} options={[{ value: 'now', label: 'Show the map straight away' }, { value: 'ask', label: 'When I ask' }]} /><Text size={2} tone="mut">Maps come from OpenFreeMap, which sees roughly where you’re looking. Routes are planned by InFlite, and nobody else is told.</Text><Sources /><Trouble of={maps.error} /></Stack></div>
    <div><Label>How you feel</Label><Stack gap={2}><Rows><Row wrap title="Ask how I feel" detail="On a morning with no sleep from a watch, Fitness asks how you slept and how your legs are, and your plan goes by it." end={<Switch label="Ask how I feel" on={ask.shown ?? f.settings.ask} disabled={off} onChange={ask.put} />} /></Rows><Trouble of={ask.error} /></Stack></div>
    <Recording /><NeedsConnection>Changing your goals, maps and what’s asked needs a connection.</NeedsConnection></Stack>;
}

/* ---- recording ---- */
/** The recorder's own switch and words, fetched as this page opens: Settings hasn't the recorder with it. */
export function useAloud() {
  const [its, set] = useState<typeof import('../../parts/ride/before.tsx') | null>(null), can = inApp() || 'speechSynthesis' in globalThis || 'vibrate' in navigator; useEffect(() => { let on = true; void load.quietly(() => import('../../parts/ride/before.tsx')).then((m) => { if (on) set(m); }, () => {}); return () => { on = false; }; }, []);
  return { its, can };
}
function Recording() {
  const { its, can } = useAloud();
  return <div><Label>Recording</Label><Stack gap={2}><Rows>{can && its && <Row wrap title="Say it aloud" detail={its.ALOUD} end={<its.Aloud />} />}<Row wrap title="Record" detail="A ride, a run or a walk, with your sensors" href="/fitness/record" /></Rows>{can && its && <Text size={2} tone="mut">This is only for this device.</Text>}</Stack></div>;
}

/* ---- goals ---- */
export const MOST = 20;
function Goals({ all }: { all: Goal[] }) {
  const { today } = useNow(), [open, set] = useState<Goal | 'new' | null>(null), off = !online.value;
  return <div><Label end={all.length > 0 && all.length < MOST && <Button kind="plain" glyph="plus" disabled={off} onClick={() => set('new')}>Add a goal</Button>}>{all.length > 1 ? 'Goals' : 'Goal'}</Label>
    {all.length ? <Stack gap={2}>{all.map((g) => <Card key={g.id} title={goalSaid(g, today)} actions={<Button label={`Change: ${goalSaid(g, today)}`} disabled={off} onClick={() => set(g)}>Change</Button>}><Progress label={goalWent(g, today)} said={`${Math.round(g.share * 100)}%`} value={g.share} /></Card>)}</Stack>
      : <Stack gap={3}><Text tone="mut">So far a week, so many times a month, or a figure by a day. InFlite says how it’s going, and when you’d be there.</Text><Button wide disabled={off} onClick={() => set('new')}>Set a goal</Button></Stack>}
    {open && <GoalSheet was={open === 'new' ? undefined : open} onClose={() => set(null)} />}</div>;
}
