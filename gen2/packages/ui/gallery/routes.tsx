// The parts in ../src/more/routes.tsx, in every state.
import { useState } from 'preact/hooks';
import { Banner, Button, Label, RoutePlaces, Stack, StartSlider, Text, WindStrip, type RoutePlace, type WindPart } from '../src/index.ts';
import type { Views } from './all.ts';

const four: RoutePlace[] = [{ id: 'a', name: 'Richmond', detail: 'Where it starts' }, { id: 'b', name: 'Box Hill', detail: '31 km in' }, { id: 'c', name: 'On the map near Dorking', detail: '36 km in, 240 m from the nearest road' }, { id: 'd', name: 'Leatherhead', detail: '42 km in' }];
/** All of it works: what's moved is where it was put, and what's taken out is gone. */
function Places({ first = four, more = true, disabled, open }: { first?: RoutePlace[]; more?: boolean; disabled?: boolean; open?: boolean }) {
  const [all, set] = useState(first), [back, ride] = useState(true), [said, say] = useState('');
  return <Stack><RoutePlaces places={all} disabled={disabled} onOpen={open ? (id) => say(`Opened ${all.find((p) => p.id === id)!.name}`) : undefined} onMove={(from, to) => { const n = [...all]; n.splice(to, 0, ...n.splice(from, 1)); set(n); }} onOut={(id) => set(all.filter((p) => p.id !== id))} add={more && !disabled ? <Button glyph="plus" onClick={() => set([...all, { id: String(Date.now()), name: 'Epsom' }])}>Add a place</Button> : undefined} back={more ? { on: back, onChange: ride } : undefined} />{open && <Text live>{said}</Text>}</Stack>;
}
const parts = (...all: [WindPart['is'], number, number, number][]): WindPart[] => { let at = 0; return all.map(([is, km, turn, speed]) => { const from = at; at += km * 1000; return { from, to: at, is, turn, speed }; }); };
const some = parts(['against', 9, 178, 22], ['against', 9, 160, 24], ['across', 8, 95, 20], ['behind', 14, 12, 18], ['across', 3, 270, 14], ['behind', 5, 340, 16]), SAID = 'Against you for the first 18 km, across you for 8 km, then mostly behind you.';
function Start({ mark = true, disabled }: { mark?: boolean; disabled?: boolean }) { const [at, set] = useState('09:00'); return <StartSlider label="Leave at" value={at} first="07:41" last="15:53" onChange={set} disabled={disabled} mark={mark ? { at: '09:30', label: 'The ride’s time' } : undefined} />; }

export const views: Views = {
  places: () => <Places open />, 'places-start': () => <Places first={four.slice(0, 1)} more={false} />, 'places-none': () => <Places first={[]} />, 'places-to-see': () => <Places disabled />,
  'places-wrong': () => <Places first={four.map((p, i) => i === 2 ? { ...p, name: 'On the map', wrong: 'There’s no road or trail near there. Move it closer to one.' } : p)} />,
  'places-long': () => <Places first={[{ id: 'a', name: 'The car park behind the Fox and Hounds at Westhumble', detail: 'Where it starts' }, { id: 'b', name: 'Llanfairpwllgwyngyllgogerychwyrndrobwll', detail: '131 km in' }, ...four.slice(2)]} />,
  'places-many': () => <Places first={Array.from({ length: 24 }, (_, i) => ({ id: String(i), name: i ? `Village ${i}` : 'Home', detail: i ? `${i * 4} km in` : 'Where it starts' }))} />,
  wind: () => <Stack><Label>The wind along it</Label><WindStrip parts={some} summary={SAID} /><Text>{SAID}</Text></Stack>, 'wind-one': () => <WindStrip parts={parts(['across', 20, 80, 38])} summary="Across you all the way." />,
  'wind-many': () => <WindStrip parts={parts(...Array.from({ length: 40 }, (_, i): [WindPart['is'], number, number, number] => [(['against', 'across', 'behind', 'across'] as const)[i % 4]!, 1 + i % 3, i % 4 * 90 + 180, 10 + i % 30]))} summary="It changes at every bend." />,
  start: () => <Start />, 'start-plain': () => <Start mark={false} />, 'start-not-now': () => <Stack><Start disabled /><Banner>The weather needs a connection.</Banner></Stack>,
};
