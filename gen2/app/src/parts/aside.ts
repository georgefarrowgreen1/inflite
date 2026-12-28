// What a finger can take sideways: a line that's ticked or put in the Bin, and one day, week or month for the next. All of it can be done without, by a button or
// a menu that's there already. How it goes is @inflite/ui's (more/slide.ts).
import { room } from '@inflite/ui/more/motion.ts';
import { slides, type Slides } from '@inflite/ui/more/slide.ts';
import { answer } from '../data.ts';
import { load } from '../load.ts';
import { at, go } from '../router.ts';
import { mondayOf } from './days.ts';
import { addDays, dayAt } from './words.ts';

const today = () => dayAt(Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now());
/** What's either side of the day, the week or the month that's shown: the arrows there, or the days before and after. */
function beside(on: Element): Slides | null {
  const page = on.closest<HTMLElement>('.i-week-page > :not(.i-week-head)'); if (page) { const [before, after] = page.parentElement!.querySelectorAll<HTMLElement>('.i-week-turn > a'); return before && after ? { page, right: () => before.click(), left: () => after.click() } : null; }
  const w = at.peek(), main = on.closest<HTMLElement>('#main'), here = today(), day = w.list.params.date ?? w.list.query.day ?? here; if (!main || w.pane || w.list.screen !== 'day' || w.list.params.new || room() !== 'phone') return null;
  const to = (by: number) => () => { const d = addDays(day, by); go(d === here ? '/' : `/day/${d}`); }; 
  // (the week after is here already, for what's next. The one before is only asked for by going there)
  const soon = (side: 'right' | 'left') => { if (side === 'right' && day === mondayOf(day)) void answer('day.get', { query: { from: addDays(day, -7), to: day } }).catch(() => {}); };
  return { page: main, right: to(-1), left: to(1), soon };
}
/** A line to tick is ticked, or not any more, and the other way it's the day it's on that goes; one that's kept in Library goes in the Bin, and it's said, with the way back. Anything else is only a line. */
function aside(on: Element): Slides | null {
  const row = on.closest<HTMLElement>('.i-today-row, .i-checks li, #main .i-ls > .i-li'); if (!row) return null; const tick = row.querySelector<HTMLInputElement>('.i-check:not(:disabled)');
  if (tick) return row.closest('.i-ls') ? null : { row, right: { glyph: tick.checked ? 'undo' : 'check', label: tick.checked ? 'Not done' : 'Done', stays: true, onDo: () => tick.click() }, or: beside(on) };
  const id = /^\/(?:note|list|item|trip|file)\/([^/?]+)$/.exec(row.querySelector('.i-open')?.getAttribute('href') ?? '')?.[1]; if (!id || at.peek().list.screen !== 'library') return null;
  return { row, left: { glyph: 'bin', label: 'Remove', bad: true, onDo: () => load.quietly(() => import('../screens/library/sheets.tsx')).then((m) => m.binThis(id)) } };
}
export const asides = () => slides((on) => on.closest('dialog, #pane') ? null : aside(on) ?? beside(on));
