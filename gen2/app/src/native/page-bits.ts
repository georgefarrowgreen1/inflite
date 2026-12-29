// What Today, Your week, Weather and the pages of Fitness say alike (parts/state.tsx has the same words for the web's). Pure.
import type { Hour } from '../parts/sky.ts';
import { glyphFor } from '../parts/sky.ts';
import { dayAt, daysFrom, degrees, timeAt } from '../parts/words.ts';
import type { Act, Paper, Part, Scene } from './paper.ts';

export type Page = Omit<Paper, 'at'>;
/** What's pressed for "Try again". */
export const AGAIN = 'again';
/** The whole page over the valley, or without one where there's no forecast to draw it by. */
export const over = (scene: Scene | undefined): Pick<Paper, 'look' | 'scene'> => scene ? { look: 'full', scene } : { look: 'plain' };
/** What was asked for couldn't be read, and there's nothing from before. `what` begins a sentence: "Your day". */
export function lost(what: string, error: { code: string; message: string }, online: boolean, o: Pick<Paper, 'up'> & { scene?: Scene } = {}): Page {
  const out = error.code === 'offline', away = out && !online, { scene, ...rest } = o;
  return error.code === 'not_found' ? { title: `${what} isn’t here`, says: 'It may have been removed, or it isn’t shared with you any more.', ...over(scene), parts: [], ...rest }
    : { title: away ? 'You’re offline' : `${what} couldn’t be opened`, says: away ? `${what} hasn’t been opened on this device before. Connect once and it’ll be here after that.` : out ? 'InFlite isn’t answering, and this hasn’t been opened on this device before. It’ll be here once InFlite’s back.' : error.message, ...over(scene), parts: [{ id: 'try', k: 'acts', acts: [{ id: AGAIN, label: 'Try again' }] }], ...rest };
}
export const acts = (id: string, all: (Act | undefined | false)[]): Part[] => { const some = all.filter((a) => !!a); return some.length ? [{ id, k: 'acts', acts: some }] : []; };
/** Hours as the app has them: `at` goes on past 24 for the day after, so that they stay in order. */
export const hoursOf = (hours: Hour[], zone: string, today: string): Extract<Part, { k: 'hours' }>['items'] => hours.map((h) => ({ at: daysFrom(today, dayAt(zone, h.at)) * 24 + Number(timeAt(zone, h.at).slice(0, 2)), time: h.time, glyph: glyphFor(h.sky), says: h.label, temp: degrees(h.temp), ...(h.rain && h.chance ? { rain: `${Math.round(h.chance)}%` } : {}) }));
