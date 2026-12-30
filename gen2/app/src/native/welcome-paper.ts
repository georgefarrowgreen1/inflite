// The first time somebody's here, for the app to draw: the steps after they're in (../screens/welcome.tsx), over the lake, one thing to a step. What's asked is what the web asks, and what Today shows, which it has in Today's own menu. Pure.
import type { DayKind, DayShows } from '@inflite/contract'; import { KINDS, NAME } from '../parts/shows.ts'; import { listOf } from '../parts/words.ts';
import type { FirstSays } from './first.ts'; import type { Page } from './page-bits.ts'; import type { Part, Scene } from './paper.ts'; import type { LateParts } from './parts-late.ts';

export const NEXT = 'next', PILL = 'shows:', WAY = 'way:', STEPS = 3;
/** What Today can be without. All-day events are always there, and pigeons are for whoever has any. */
export const OFFERED: readonly DayKind[] = KINDS.filter((k) => k !== 'whole' && k !== 'pigeons');
const GLYPHS: Partial<Record<DayKind, string>> = { weather: 'part', birthdays: 'heart', trips: 'trip', training: 'fitness', money: 'money' };
/** `chosen`: they've been by what's in their days, and the last of it is what's left. */
export interface Asked { is: FirstSays; name: string; shows: DayShows; chosen: boolean; scene: Scene; notes: Part[] }
export function welcomePaper({ is, name, shows, chosen, scene, notes }: Asked): Page {
  const say = (title: string, x: Omit<Extract<LateParts, { k: 'first' }>, 'id' | 'k' | 'steps' | 'big'>): Page => ({ title, look: 'full', scene, parts: [...notes, { id: 'first', k: 'first', big: title, steps: STEPS, ...x }] }), go = (label: string) => ({ id: NEXT, label, kind: 'go' as const }), done = (on: boolean) => on ? { done: true as const } : {};
  if (is.is === 'back') return say('Choose a way back in', { at: 0, says: 'If you lose this iPhone, any of these brings everything back, old messages too.', next: go(is.device || is.key || is.trusted ? 'Continue' : 'Do this later'),
    ways: [{ id: `${WAY}back-device`, title: 'Another device', glyph: 'computer', ...done(is.device) }, { id: `${WAY}back-key`, title: 'A recovery key', glyph: 'key', ...done(is.key) }, { id: `${WAY}back-trust`, title: 'Someone you trust', glyph: 'people', ...done(is.trusted) }] });
  if (!chosen) return say(`Hello${name ? `, ${name}` : ''}. What’s in your days?`, { at: 1, says: 'These show on Today. Leave out what you don’t want.', next: go('Next'), pills: OFFERED.map((k) => ({ id: `${PILL}${k}`, label: NAME[k], on: !shows.off.includes(k as never), ...(GLYPHS[k] ? { glyph: GLYPHS[k]! } : {}) })) });
  const cal = is.calendars; return say('Start your day', { at: 2, says: 'Turn on what’s useful. Everything can wait.', next: go(is.next), ways: [{ id: `${WAY}home`, title: is.home ? 'Home' : 'Say where home is', ...(is.home ? { detail: is.home } : {}), glyph: 'home', ...done(!!is.home) }, ...(cal ? [{ id: `${WAY}calendar`, title: cal.length ? 'Calendar' : 'Connect a calendar', ...(cal.length ? { detail: listOf(cal) } : {}), glyph: 'calendar', ...done(cal.length > 0) }] : []), { id: `${WAY}morning`, title: 'Morning summary', ...(is.morning ? { detail: `At ${is.morning}` } : {}), glyph: 'sunrise', ...done(!!is.morning) }] });
}
