// A figure in the units someone reads. Everything's worked out in °C, mm and km/h, and only the words are changed.
import type { UnitsKept } from '@inflite/contract';
import { deg } from '../views/say.ts';

export type Reads = Pick<UnitsKept, 'temp' | 'rain'>;
export const PLAIN: Reads = { temp: 'c', rain: 'mm' };
export const warmth = (c: number, o: Reads) => deg(o.temp === 'f' ? c * 1.8 + 32 : c);
export const fallen = (mm: number, o: Reads) => o.rain === 'in' ? `${Number((mm / 25.4).toFixed(2))} in` : `${mm >= 10 ? Math.round(mm) : Number(mm.toFixed(1))} mm`;
/** "a 20% chance", "an 80% chance". */
export const chanceOf = (percent: number) => { const n = Math.round(percent); return `${/^(8|11$|18$)/.test(String(n)) ? 'an' : 'a'} ${n}% chance`; };
