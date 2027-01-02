// The addresses that are another page by another name, for the app from 14 on: nothing's drawn for them, and it goes straight to the page they are. The web's router sees to the same for itself (../router.ts). Pure.
import { isDay } from '../parts/words.ts';

/** `add`: what's to be added, in a sheet over it ('' for whatever they say). */
export interface Instead { href: string; add?: string }
export function insteadOf(path: string): Instead | null {
  const p = path.replace(/\/+$/, '').split('/'), [, first, second, third] = p; /* (one that can't be read is today, as it is on the web) */ if (first === 'day' && p.length <= 3 && !isDay(second ?? '')) return { href: '/' };
  if (first === 'new' && p.length <= 3) return { href: '/', add: second ?? '' };
  if (first === 'weather' && second && !(second === 'map' && p.length === 3) && !(second === 'day' && p.length === 4 && isDay(third ?? ''))) return { href: '/weather' };
  return null;
}
