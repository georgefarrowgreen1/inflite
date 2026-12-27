// Day, Week and Month: one place, looked at three ways. The same menu for each, and the one that was used last, which is what Day opens on
// when it's come back to. Choosing Day from any of the three is always today.
import { effect } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';
import type { MenuItem } from '@inflite/ui';
import { kept, me } from '../data.ts';
import { at, go } from '../router.ts';

export type Way = 'day' | 'week' | 'month';
/** For the Title of each: sections={viewsOf('week', day, today)}. `day` is the one that's being looked at, which the others open at. The Bin's in the menu, never the row. */
export const viewsOf = (on: Way, day: string, today: string): MenuItem[] => { const to = (w: 'week' | 'month') => `/${w}${day === today ? '' : `/${day}`}`, away = on === 'day' && day !== today;
  return [{ label: away ? 'Today' : 'Day', glyph: 'day', href: '/', on: on === 'day' && !away }, { label: 'Week', glyph: 'list', href: to('week'), on: on === 'week' }, { label: 'Month', glyph: 'library', href: to('month'), on: on === 'month' }, { label: 'Bin', glyph: 'bin', href: '/bin?kind=event', aside: true }]; };
/** Which of them an address is in, whatever's open beside it. */
export const wayOf = (under: string): Way | null => /^\/(week|month)(?=[/?]|$)/.exec(under)?.[1] as Way | undefined ?? (/^\/(day(?=[/?]|$)|\?|$)/.test(under) ? 'day' : null);

const NAME = 'day.view'; let whose: string | undefined, last: Way | undefined, here: Way | null = null, from: Way | null = null, n = -1, back = false, same = false;
const keep = (w: Way) => { const who = me.peek()?.account; if (last === w && whose === who) return; whose = who; last = w; void kept.set(NAME, w).catch(() => {}); };
effect(() => {
  const under = at.value.under, now = wayOf(under), was = n; n = (history.state as { n?: number } | null)?.n ?? 0; if (now !== here) { from = here; here = now; back = n < was; same = false; } else if (n === was && under === '/') same = true;
  // (a day opened from a week is still looking at weeks, today too, whose address is put right once it's there. Choosing Day isn't)
  if (now === 'week' || now === 'month' || now === 'day' && under === '/' && !same && (from === 'week' || from === 'month')) keep(now);
});
/** For Day: true while it's on its way to whichever was used last, or finding out. Going Back is always to what was there. */
export function useLastWay(): boolean {
  const [ask] = useState(() => at.peek().path === '/' && from !== 'week' && from !== 'month' && !back), who = me.value?.account, [to, found] = useState(() => whose === who ? last : undefined);
  useLayoutEffect(() => {
    if (!ask) return; if (to === undefined) { let on = true; void kept.get<Way>(NAME).catch(() => undefined).then((w) => { if (!on) return; whose = who; last = w ?? 'day'; found(last); }); return () => { on = false; }; }
    if (to !== 'day' && at.peek().path === '/') go(`/${to}`, { replace: true }); return;
  }, [to]);
  return ask && to !== 'day';
}
