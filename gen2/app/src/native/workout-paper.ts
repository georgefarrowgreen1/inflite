// One workout, for the app to draw (../screens/fitness/workouts.tsx): its shape, what it comes to, and what to do, step by step. Pure.
import type { Fitness } from '@inflite/contract';
import { flatten, timed } from '@inflite/fit';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { drawnOf, hardSaid, readOf, usedOf, type Kept } from '../parts/fit/workout.ts';
import { count } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import { blocksOf } from './fit-bits.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part } from './paper.ts';
import type { PlanParts, StepRow } from './parts-plan.ts';

type Read = ReturnType<typeof readOf>[number]['steps'][number];
export interface Shown { w: Kept; numbers: Fitness['numbers'] | undefined; /** where it's begun, if it's on for today already */ its: { start: string; session: string; astra: string } | null; /** what else is on for today, that it'd take the place of */ instead: string | null; astra: boolean; online: boolean; busy: boolean; error?: string; /** what's said where the number it goes by isn't known */ lacks?: string; notes: Part[] }
/** (a list on the web may be given more than words; readOf only ever gives it words) */
const words = (x: unknown): string => typeof x === 'string' ? x : '';
const rowOf = (s: Read): StepRow => { const said = words(s.said), at = said.lastIndexOf(', '), end = words(s.end), detail = words(s.detail); return { name: at < 0 ? said : said.slice(0, at), long: at < 0 ? '' : said.slice(at + 2), ...(end ? { end } : {}), ...(detail ? { detail } : {}), ...(s.level ? { zone: s.level } : {}) }; };
/** Steps that follow each other are together, and what's done over and over is by itself, with how many times. */
export function groupsOf(steps: Read[]): Extract<PlanParts, { k: 'steps' }>['groups'] {
  const out: { times?: string; rows: StepRow[] }[] = []; let open = false;
  for (const s of steps) { if (s.steps) { out.push({ times: [count(s.times ?? 1, 'time'), words(s.detail)].filter(Boolean).join(', '), rows: s.steps.map(rowOf) }); open = false; } else if (open) out.at(-1)!.rows.push(rowOf(s)); else { out.push({ rows: [rowOf(s)] }); open = true; } }
  return out;
}
export function workoutPaper(a: Shown): Page {
  const { w, its } = a, n = usedOf(a.numbers), shape = (w.sport === 'strength' ? [] : blocksOf(w, n)).map((p) => p.k !== 'blocks' ? p : { ...p, id: 'shape', items: p.items.map((b, i) => { const s = drawnOf(w, n)[i]!, hard = !s.open && s.from + s.to > 0 ? hardSaid(w.sport, (s.from + s.to) / 2, n) : ''; return hard ? { ...b, label: `${b.label}, ${hard}` } : b; }) }), hard = Math.round(flatten(timed(w, n)).filter((s) => s.kind === 'work').reduce((t, s) => t + s.secs, 0) / 60), off = a.busy || !a.online, to = encodeURIComponent(w.id), groups = groupsOf(readOf(w, n).flatMap((p) => p.steps)), figures = [...(w.is.minutes > 0 ? [{ label: 'About', value: minutesShort(w.is.minutes) }] : []), ...(w.is.load > 0 && w.sport !== 'strength' ? [{ label: 'Load', value: String(w.is.load) }] : []), ...(hard > 0 ? [{ label: 'Hard', value: minutesShort(hard) }] : [])];
  const sure = a.instead ? { sure: { title: `“${a.instead}” is on for today`, detail: 'This takes its place. You can undo it.', label: 'Do this instead' } } : {}, start: Act = its ? { id: 'start', label: 'Start', kind: 'go', glyph: 'play', href: its.start } : { id: 'start', label: a.busy ? 'Putting it in' : 'Start', kind: 'go', glyph: 'play', ...(off ? { off: true } : {}), ...sure };
  return { title: w.name, ...(w.about ? { says: w.about.replaceAll("'", '’') } : {}), look: 'plain', up: { href: '/fitness/workouts', label: 'Workouts' },
    acts: [{ id: 'send', label: 'Send it', glyph: 'share' }, its ? { id: 'today', label: 'Open it for today', glyph: 'calendar', href: its.session } : { id: 'today', label: 'Do it today', glyph: 'calendar', ...(off ? { off: true } : {}), ...sure }, { id: 'copy', label: 'Copy and change', glyph: 'edit', href: `/fitness/workouts/new?from=${to}` }, ...(w.mine ? [{ id: 'change', label: 'Change', glyph: 'edit', href: `/fitness/workouts/new?change=${to}` }, { id: 'delete', label: 'Delete', glyph: 'bin', kind: 'danger' as const }] : [])],
    parts: [...a.notes, ...(a.error ? list('wrong', [{ id: 'wrong:is', title: a.error, glyph: 'cloud', tone: 'late' }]) : []), ...shape, ...(figures.length ? [{ id: 'figures', k: 'figures', items: figures } satisfies Part] : []), ...(groups.length ? [{ id: 'steps', k: 'steps', groups } satisfies Part] : []),
      ...(a.lacks ? list('lacks', [{ id: 'lacks:is', title: a.lacks, acts: [{ id: 'numbers', label: 'Your numbers', href: '/fitness/numbers' }] }]) : []), ...quietly('needs', !a.online && !its && 'Putting it in your plan needs a connection.'),
      ...acts('go', [start, w.sport === 'ride' && a.astra && { id: 'astra', label: 'Ride it in Astra', glyph: 'bike', small: true, ...(its ? { href: its.astra } : { ...(off ? { off: true } : {}), ...sure }) }, { id: 'day', label: 'Another day', glyph: 'calendar', small: true, ...(off ? { off: true } : {}) }])] };
}
