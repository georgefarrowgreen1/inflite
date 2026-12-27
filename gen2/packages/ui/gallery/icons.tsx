// The parts in ../src/more/icon-pick.tsx, in every state.
import { IconPicks, Label, Stack } from '../src/index.ts';
import type { Views } from './all.ts';

// (squares, as the gallery has none of the app's own files)
const plain = (fill: string) => `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Cpath fill='${fill}' d='M0 0h1v1H0z'/%3E%3C/svg%3E`;
const options = ['Porcelain', 'Daybreak', 'Petal'].map((label) => ({ value: label, label, light: plain('white'), dark: plain('black') }));
export const views: Views = {
  icons: () => <Stack gap={5}>{['Porcelain', 'Petal'].map((x) => <div key={x}><Label>{x} is chosen</Label><IconPicks label={`Icon, ${x}`} value={x} onChange={() => {}} options={options} /></div>)}</Stack>,
};
