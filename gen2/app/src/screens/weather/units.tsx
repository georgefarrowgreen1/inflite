// What Weather says temperature, wind and rain in: this device's own choice.
import { signal } from '@preact/signals';
import { Select, Sheet, Stack, Text } from '@inflite/ui';
import { RAINS, SPEEDS, TEMPS, unitsFrom, type Units } from '../../parts/sky.ts';

const KEPT = 'weather-units';
export const units = signal<Units>(unitsFrom((() => { try { return localStorage.getItem(KEPT); } catch { return null; } })()));
function setUnits(u: Partial<Units>) { units.value = { ...units.peek(), ...u }; try { localStorage.setItem(KEPT, JSON.stringify(units.peek())); } catch { /* storage is off: they last until it's closed */ } }
export const UnitsSheet = ({ onClose }: { onClose: () => void }) => { const u = units.value; return <Sheet title="Units" onClose={onClose}><Stack><Select label="Temperature" value={u.temp} onChange={(temp) => setUnits({ temp })} options={[...TEMPS]} /><Select label="Wind" value={u.speed} onChange={(v) => setUnits({ speed: v })} options={[...SPEEDS]} /><Select label="Rain" value={u.rain} onChange={(rain) => setUnits({ rain })} options={[...RAINS]} /><Text size={2} tone="mut">These are kept on this device, for Weather only.</Text></Stack></Sheet>; };
