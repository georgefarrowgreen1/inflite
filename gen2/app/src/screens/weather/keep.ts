// How the page is arranged and when they travel: the account's when someone's signed in, and this device's when nobody is.
import type { BodyOf } from '@inflite/contract';
import { call, me, refresh } from '../../data.ts';
import { setHere } from '../../parts/weather/device.ts';

export async function keep(x: Pick<BodyOf<'weather.choose'>, 'page' | 'commute'>): Promise<void> { if (!me.peek()) return setHere(x); await call('weather.choose', { body: x }); await refresh((n) => n === 'weather.choices'); }
