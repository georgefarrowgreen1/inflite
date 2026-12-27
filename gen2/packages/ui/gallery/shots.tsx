// The parts in ../src/more/shots.tsx, in every state.
import { useState } from 'preact/hooks';
import { Label, Stack } from '../src/index.ts'; import { Shots } from '../src/more/shots.tsx';
import type { Views } from './all.ts';

const PIC = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 192"><path d="M30 120 24 80 50 50 78 62 70 100Z" fill="none" stroke="orange" stroke-width="2" stroke-linejoin="round"/></svg>')}`;
const names = ['Edge', 'Centre', 'List', 'Corners', 'Words'];
const Some = ({ at, clear, src }: { at: string; clear?: boolean; src?: string }) => { const [on, set] = useState(at); return <Shots label="Which picture" value={on} onChange={set} clear={clear} options={names.map((n) => ({ value: n, label: n, src }))} />; };
export const views: Views = { shots: () => <Stack><Label>Over a photo</Label><Some at="Edge" clear src={PIC} /><Label>By themselves</Label><Some at="List" src={PIC} /></Stack>, 'shots-waiting': () => <Some at="Centre" clear /> };
