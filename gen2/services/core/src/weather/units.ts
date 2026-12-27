// A figure in the units someone reads. Everything's worked out in °C, mm, km/h, metres and hPa, and only the words are changed.
import type { UnitsKept } from '@inflite/contract';
import { deg } from '../views/say.ts';

export type Reads = Pick<UnitsKept, 'temp' | 'rain'> & Partial<UnitsKept>;
export const PLAIN: Reads = { temp: 'c', rain: 'mm' };
export const warmth = (c: number, o: Pick<UnitsKept, 'temp'>) => deg(o.temp === 'f' ? c * 1.8 + 32 : c);
export const fallen = (mm: number, o: Reads) => o.rain === 'in' ? `${Number((mm / 25.4).toFixed(2))} in` : `${mm >= 10 ? Math.round(mm) : Number(mm.toFixed(1))} mm`;
/** "1.4 m", or "4.6 ft" with miles: a wave's height. */
export const wavesOf = (metres: number, o: Partial<UnitsKept>) => o.distance === 'mi' ? `${Number((metres / .3048).toFixed(1))} ft` : `${Number(metres.toFixed(1))} m`;
/** "6 hPa", "0.18 inHg", "5 mmHg" */
export const pressed = (hpa: number, o?: Partial<UnitsKept> | null) => o?.pressure === 'inhg' ? `${(hpa * .02953).toFixed(2)} inHg` : o?.pressure === 'mmhg' ? `${Math.round(hpa * .750062)} mmHg` : `${hpa} hPa`;
/** "a 20% chance", "an 80% chance". */
export const chanceOf = (percent: number) => { const n = Math.round(percent); return `${/^(8|11$|18$)/.test(String(n)) ? 'an' : 'a'} ${n}% chance`; };
