// Weather's places, copied by core (services/core/src/carry/weather.ts), with home, units and what they like to be outside
// for. What the older one tells them of rain and warnings comes by their own press (weather.bring), and goes back with this.
import type { Actor } from '@inflite/contract';
import { copied } from '../carry.ts';
import type { Hands, Mover } from '../moving.ts';
import { asking } from '../types.ts';
import { bareOf, placesThere } from './look.ts';

export const weather: Mover = { ...copied('weather', [{ id: 'places', name: 'Places' }], { name: 'places', whole: true }), look: placesThere, bare: bareOf('weather') };

/* ---- someone who's leaving ---- */
const ask = async (h: Hands, actor: Actor, to: 'here' | 'back') => { const { body, touched } = await asking(h.env.CORE, { ...actor, via: 'connector' }, 'carry.run', { body: { area: 'weather', to, without: false } }); await h.spread(touched); return body; };
/** Has the older one tell them of rain and warnings again, if it's here that does. Whether it was. (Their places go back with that, for as long as they're away: whether or not any was) */
export const tellThere = async (h: Hands, actor: Actor): Promise<boolean> => (await ask(h, actor, 'back')).parts.some((p) => p.id === 'notices' && p.there > 0);
/** They've stayed: their places are here again, even if nobody's may move now. False: not yet. */
export async function placesHere(h: Hands, actor: Actor): Promise<boolean> { for (let n = 0; n < 5; n++) { h.signal.throwIfAborted(); const { state, next } = await ask(h, actor, 'here'); if (state === 'on' || next !== 0) return state === 'on'; } return false; }
/** And it's here that tells them of rain and warnings. */
export async function tellHere(h: Hands, actor: Actor): Promise<void> { await h.spread((await asking(h.env.CORE, actor, 'weather.bring', { body: { yes: true } })).touched); }
