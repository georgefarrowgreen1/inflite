// The parts in ../src/more/ways.tsx, in every state.
import { useState } from 'preact/hooks';
import { Stack } from '../src/index.ts'; import { Drawn, Ways, type RoadOn } from '../src/more/ways.tsx';
import type { Views } from './all.ts';

const way = (id: string, name: string, turn: number | null, detail: string, more: Partial<RoadOn> = {}): RoadOn => ({ id, name, turn, detail, ...turn !== null && { before: turn ? turn < 0 ? 'Left onto' : 'Right onto' : 'Straight on,' }, ...more });
const FOUR = [way('3', 'Monte Fiamma', -.98, '14 km, 199 m up'), way('2', 'Opal Bay', -.59, '2.9 km, 15 m up'), way('0', 'Alba Marina', 0, '2.8 km, flat'), way('1', 'Orchard hills', .59, '3.8 km, 26 m up', { note: '9% at its steepest' })];
const Some = ({ all, disabled, first = all[0]!.id }: { all: RoadOn[]; disabled?: boolean; first?: string }) => { const [v, set] = useState(first); return <Stack><Ways label="Which way next" all={all} value={v} onPick={set} disabled={disabled} /></Stack>; };
const draw = (el: HTMLCanvasElement, bend: number) => { el.width = el.clientWidth * 2; el.height = el.clientHeight * 2; const c = el.getContext('2d')!; c.fillStyle = getComputedStyle(el).color; c.lineWidth = 12; c.strokeStyle = c.fillStyle; c.beginPath(); c.moveTo(0, el.height); c.quadraticCurveTo(el.width * bend, 0, el.width, el.height / 2); c.stroke(); };
export const views: Views = {
  'two roads': () => <Some all={FOUR.slice(2)} />,
  'three roads': () => <Some all={FOUR.slice(0, 3)} first="2" />,
  'four roads, one steep': () => <Some all={FOUR} first="0" />,
  'home by a time': () => <Some all={[way('0', 'Alba Marina', -.6, '2.8 km, flat', { note: 'Home in 24 min' }), way('1', 'A road with a name that goes on for longer than there’s room for', .6, '22 km, 640 m up', { note: 'Home in 1 h 20 min', tight: true, after: 'later than you said' })]} />,
  'no arrows known': () => <Some all={[way('0', 'Loop 1', null, '6.1 km, 90 m up'), way('1', 'Loop 2', null, '4 km, flat')]} />,
  'not just now': () => <Some all={FOUR.slice(2)} disabled />,
  'a picture that’s drawn': () => <Drawn label="A road that bends" of={.4} draw={draw} />,
};
