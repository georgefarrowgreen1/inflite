// Asks for the day something's being put in, and has the sheet read again once it's here (./near-add.ts says what's made of it). The same question the sheet itself asks to know what it runs into, so it's nearly always on the phone.
import { answer } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { nowHere } from '../parts/now.ts';
import { addDays, dayAt, dayName } from '../parts/words.ts';
import { putsOf, thereOf, withDay } from './near-add.ts';
import { inMonth, inWeek, type Cell } from './near-month.ts';
import { knowing } from './near-over.ts';
import type { NearAdd } from './parts-near.ts';
import { deep14 } from './here.ts';
import { shutting } from './locks.ts';
import type { Does } from './made.ts';
import { formOf, ordered } from './near-order.ts';
import type { Paper } from './paper.ts';

/** One day at a time, and not for long: what's on changes. */
let kept: { key: string; at: number; there: NearAdd['there'] | null | undefined } | undefined; shutting.add(() => { kept = undefined; });
function inDay(sheet: Omit<Paper, 'at'>, over: Element): Omit<Paper, 'at'> {
  const puts = putsOf(sheet); if (!puts) return sheet; const { zone, now } = nowHere(), { day } = puts, own = over.querySelector('[data-own]')?.getAttribute('data-own'), key = `${day} ${own ?? ''} ${zone}`;
  if (kept?.key !== key || Date.now() - kept.at > 60e3) {
    const mine: NonNullable<typeof kept> = { key, at: Date.now(), there: kept?.key === key ? kept.there : undefined }, from = mondayOf(day); kept = mine;
    void answer('day.get', { query: { from, to: addDays(from, 7) } }).then(({ data }) => { const d = data.days.find((x) => x.date === day); mine.there = d ? thereOf(d.moments, day, zone, own) : null; }, () => { mine.there ??= null; }).then(() => { if (kept === mine) dispatchEvent(new Event('mapped')); });
  }
  return withDay(sheet, dayName(day, dayAt(zone, now)), kept.there);
}
/** Where each day of it goes, which is pressed on the page itself. */
function days(sheet: Omit<Paper, 'at'>, over: Element): { sheet: Omit<Paper, 'at'>; does: Does } {
  const grid = [...over.querySelectorAll('table.i-day-month tbody tr')].map((w) => [...w.querySelectorAll('a')]); if (grid.length) return {
    sheet: inMonth(sheet, grid.map((w, i) => w.map((a, j): Cell => ({ id: `${i}:${j}`, n: a.querySelector('b')?.textContent ?? '', said: a.getAttribute('aria-label') ?? '', many: a.querySelectorAll('u').length, ...(a.hasAttribute('aria-current') ? { today: true as const } : {}), ...(a.hasAttribute('data-on') ? { on: true as const } : {}), ...(a.hasAttribute('data-out') ? { out: true as const } : {}) })))),
    does: { days: (v) => { const [i, j] = (v ?? '').split(':').map(Number); grid[i!]?.[j!]?.click(); } } };
  const week = over.querySelector<HTMLElement>('[data-week]')?.dataset.week?.split(' ').map((x) => { const [day = '', n] = x.split(':'); return { day, n: Number(n) }; }); if (!week) return { sheet, does: {} }; const { zone, now } = nowHere();
  return { sheet: inWeek(sheet, week, dayAt(zone, now)), does: { days: (v) => { const at = week.findIndex((w) => w.day === v), rows = [...over.querySelectorAll<HTMLElement>('[data-week] ~ * a[href]')]; if (at >= 0 && rows.length === 7) rows[at]!.click(); } } };
}
knowing((sheet, over) => {
  if (!deep14()) return { sheet }; const order = over.querySelector<HTMLElement>('[data-order]'), its = order ? ordered(sheet) : sheet;
  const does: Does = order && its !== sheet ? Object.fromEntries(its.parts.flatMap((p) => p.k === 'nearOrder' ? [[p.press, (to?: string) => { order.dataset.to = to ?? ''; order.dispatchEvent(new Event('input', { bubbles: true })); }]] : [])) : {};
  const day = days(inDay(its, over), over); return { sheet: formOf(day.sheet), does: { ...does, ...day.does } };
});
