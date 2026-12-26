// The places a route goes through, in the planner's panel: where it starts, or all of them in order, and finding another by name. All that the map can do is here.
import { useState } from 'preact/hooks';
import { Button, Field, Label, Line, RoutePlaces, Stack, Text } from '@inflite/ui';
import { PlacePick, type Found as Picked } from '../../../parts/pick.tsx'; import { longWay } from '../../../parts/words.ts';
import { may, rowsOf, type Draft, type Found, type Refused } from './draft.ts'; import { longest, metresFrom } from '../route.ts';

export interface PlacesProps {
  draft: Draft; found: Found | null; refused: Refused | null; onPick: (p: Picked) => void; onMove: (from: number, to: number) => void; onOut: (id: string) => void; onOpen: (id: string) => void; onBack: (on: boolean) => void;
}
export function Places({ draft: d, found, refused, onPick, onMove, onOut, onOpen, onBack }: PlacesProps) {
  const [finding, find] = useState(false), n = d.sort === 'loop' ? Math.min(1, d.places.length) : d.places.length, first = !n, needed = first || d.sort === 'to' && n < 2, open = needed || finding, room = d.sort === 'loop' || may(d), pick = (p: Picked) => { find(false); onPick(p); };
  const finder = <Stack gap={2}><PlacePick more label={first || d.sort === 'loop' ? 'Start from' : n < 2 ? 'Go to' : 'Go through'} onPick={pick} />{!needed && <Line><Button kind="plain" onClick={() => find(false)}>Not now</Button></Line>}</Stack>;
  const more = !room ? <Text size={2} tone="mut">That’s as many places as a route can have.</Text> : open ? finder : <Button glyph={d.sort === 'loop' ? 'pin' : 'plus'} onClick={() => find(true)}>{d.sort === 'loop' ? 'Start somewhere else' : 'Add a place'}</Button>;
  return <div><Label>{first ? 'Where do you want to start?' : d.sort === 'loop' ? 'From' : 'Through'}</Label><RoutePlaces places={rowsOf(d, found, refused)} onMove={onMove} onOut={onOut} onOpen={onOpen} add={more} back={d.sort === 'to' && n ? { on: d.back, onChange: onBack } : undefined} /></div>;
}
/** How long a loop is, as it's typed: null when that isn't how long one can be. `tried`: they've asked for one. `about`: what the first of it was worked out from. */
export function HowFar({ metres, onChange, tried, error, about }: { metres: number | null; onChange: (metres: number | null) => void; tried?: boolean; error?: string; about?: string }) {
  // (it's as they typed it until it's changed from somewhere else, as by Undo)
  const [typed, set] = useState(''), as = typed && metresFrom(typed) === metres ? typed : metres === null ? '' : String(Number((metres / longWay().metres).toFixed(1)));
  return <Field label={`How far, in ${longWay().many}`} inputMode="decimal" value={as} onInput={(v) => { set(v); onChange(metresFrom(v)); }} error={error ?? (metres === null && (as || tried) ? `A number from 1 to ${longest()}.` : undefined)} hint={about} />;
}
