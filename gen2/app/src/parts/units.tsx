// What temperature, wind, rain, distance and pressure are said in, everywhere in InFlite.
import { Grid, Label, Select, Stack, Text } from '@inflite/ui';
import { me } from '../data.ts';
import { keepHere } from './chosen-units.ts';
import { Trouble, useLatest } from './doing.tsx';
import { units, type Units as Reads } from './words.ts';
import { changeYou } from './you.tsx';

type Of<K extends keyof Reads> = { value: Reads[K]; label: string }[];
// (short, and as each is written after a figure: two of these fit across a phone)
const TEMPS: Of<'temp'> = [{ value: 'c', label: 'Celsius' }, { value: 'f', label: 'Fahrenheit' }], SPEEDS: Of<'speed'> = [{ value: 'kmh', label: 'km/h' }, { value: 'mph', label: 'mph' }, { value: 'ms', label: 'm/s' }, { value: 'kn', label: 'Knots' }];
const RAINS: Of<'rain'> = [{ value: 'mm', label: 'Millimetres' }, { value: 'in', label: 'Inches' }], LONGS: Of<'distance'> = [{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }];
const PRESSES: Of<'pressure'> = [{ value: 'hpa', label: 'hPa (mbar)' }, { value: 'inhg', label: 'inHg' }, { value: 'mmhg', label: 'mmHg' }];
/** All of them, for a page that lays them out itself. (The iPhone app's: ../native/look.tsx) */
export const UNITS: { id: keyof Reads; label: string; options: { value: string; label: string }[] }[] = [{ id: 'temp', label: 'Temperature', options: TEMPS }, { id: 'speed', label: 'Wind', options: SPEEDS }, { id: 'rain', label: 'Rain', options: RAINS }, { id: 'distance', label: 'Distance', options: LONGS }, { id: 'pressure', label: 'Pressure', options: PRESSES }];
export const UNITS_SAID = 'Everywhere in InFlite, on all your devices. With miles, heights are in feet.';
/** In Look, and in Weather's own sheet, which has its own heading (`label={null}`). Signed out, they're kept on this device. */
export function Units({ label = 'Units' }: { label?: string | null }) {
  const who = me.value, put = useLatest((units: Reads) => changeYou({ units })), u = put.shown ?? units.value, set = (x: Partial<Reads>) => { const next = { ...u, ...x }; if (who) put.put(next); else keepHere(next); };
  return <div>{label && <Label>{label}</Label>}<Stack gap={3}><Grid min="small"><Select label="Temperature" value={u.temp} onChange={(temp) => set({ temp })} options={TEMPS} /><Select label="Wind" value={u.speed} onChange={(speed) => set({ speed })} options={SPEEDS} />
    <Select label="Rain" value={u.rain} onChange={(rain) => set({ rain })} options={RAINS} /><Select label="Distance" value={u.distance} onChange={(distance) => set({ distance })} options={LONGS} /><Select label="Pressure" value={u.pressure} onChange={(pressure) => set({ pressure })} options={PRESSES} /></Grid>
    <Text size={2} tone="mut">{who ? 'Everywhere in InFlite, on all your devices.' : 'Kept on this device. Sign in, and they’re the same everywhere in InFlite.'} With miles, heights are in feet.</Text><Trouble of={put.error} /></Stack></div>;
}
