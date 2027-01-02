// The one thing about a garage that InFlite can't settle by itself: it's been changed on two devices, and only they know which they meant.
import { useState } from 'preact/hooks';
import type { Setup } from '@inflite/astra/rules/identity.js';
import { Button, Card, Facts, Sheet, Stack, Text } from '@inflite/ui';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { dayAt, dayShort, timeAt } from '../../parts/words.ts';
import { chooseGarage, useHere, type HereGarage } from './here.ts';

const FRAMES = ['Road', 'Aero', 'Climbing', 'Time trial', 'Gravel', 'Aurora', 'Endurance'], POSITIONS = { hoods: 'On the hoods', tops: 'On the tops', drops: 'On the drops' }, plain = (v: unknown) => JSON.stringify(v ?? null);
const looksOf = (g: Setup | null) => { if (!g) return ''; const { kit, style } = g; return plain([kit.filter((_, i) => i !== 3), style]); };
/** What can be told apart in words. The colours can't be, so it's only said that they differ. */
export function factsOf(g: Setup | null, other: Setup | null): [string, string][] {
  if (!g) return [['Garage', 'As it was to begin with']]; const all: [string, string, string][] = [
    ['Bike', FRAMES[g.kit[3] ?? 0] ?? 'Road', FRAMES[other?.kit[3] ?? -1] ?? ''], ['Weight', `${g.bike} kg`, other ? `${other.bike} kg` : ''], ['Position', POSITIONS[g.position], other ? POSITIONS[other.position] : ''],
    ['Tyres', g.psi ? `${g.psi} psi` : 'As suits the road', other ? other.psi ? `${other.psi} psi` : 'As suits the road' : ''],
  ], few = all.filter(([, a, b]) => a !== b).map(([k, a]): [string, string] => [k, a]);
  const looks = looksOf(g) !== looksOf(other), kept = g.slots.filter(Boolean).length;
  return [...few.length ? few : [[all[0]![0], all[0]![1]] as [string, string]], ...(looks ? [['Kit and colours', 'Its own']] as [string, string][] : []), ...(plain(g.slots) !== plain(other?.slots) ? [['Saved bikes', kept ? String(kept) : 'None']] as [string, string][] : [])];
}
/** Nothing at all unless there's something to ask. */
export function GarageAsks() {
  const asks = useHere()?.asks, { zone, today } = useNow(), doing = useDoing(), [later, set] = useState(false); if (!asks || later) return null;
  const when = (g: HereGarage) => { if (g.at === null) return undefined; const day = dayShort(dayAt(zone, g.at), today); return `Changed ${day === 'today' ? 'today' : day} at ${timeAt(zone, g.at)}`; };
  const one = (which: 'here' | 'theirs', title: string, g: HereGarage, other: HereGarage) => <Card title={title} actions={<Button disabled={!!doing.busy} label={`Use this one: ${title}`} onClick={() => void doing.run(() => chooseGarage(which), which)}>{doing.busy === which ? 'Using it' : 'Use this one'}</Button>}><Stack gap={2}>{when(g) && <Text>{when(g)}</Text>}<Facts items={factsOf(g.setup, other.setup)} /></Stack></Card>;
  return <Sheet title="Your garage was changed on two devices" onClose={() => set(true)}><Stack gap={3}><Text>Choose the one to keep everywhere.</Text>{one('here', 'On this device', asks.here, asks.theirs)}{one('theirs', 'On another device', asks.theirs, asks.here)}<Trouble of={doing.error} /></Stack></Sheet>;
}
