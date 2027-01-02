// Which of the eight shapes a sheet has (parts-deep.ts), from what's in it: the iPhone app lays each out its own way from 14 on. What can't be told apart says nothing, and keeps the look it had. A sheet that knows better says so itself,
// with `data-shape` on anything inside it. Pure, but for `shaped`.
import type { Paper, Part } from './paper.ts';
import { SHAPES, type Shape } from './parts-deep.ts';

type Of<K extends Part['k']> = Extract<Part, { k: K }>; type Sheet = Omit<Paper, 'at'>;
const WHEN = ['date', 'time', 'datetime-local'], PLAIN = ['say', 'head', 'code', 'none'];
/** Every part of it, those in a card or folded away as well. */
const all = (parts: Part[]): Part[] => parts.flatMap((p) => 'parts' in p && Array.isArray(p.parts) ? [p, ...all(p.parts as Part[])] : [p]);
export function shapeOf(sheet: Sheet): Shape | undefined {
  if (sheet.menu) return 'a'; const parts = all(sheet.parts), of = <K extends Part['k']>(k: K) => parts.filter((p): p is Of<K> => p.k === k), fields = of('input'), lists = of('list'), rows = lists.flatMap((l) => l.rows), acts = of('acts').flatMap((a) => a.acts), only = (...ks: string[]) => parts.every((p) => PLAIN.includes(p.k) || ks.includes(p.k));
  // (one with a part of its own, as adding something has, is laid out by that)
  if (!parts.length || parts.some((p) => p.k === 'adding')) return undefined; if (of('going').length) return 'd';
  if (only('acts')) return acts.length && acts.length <= 3 && !acts.some((a) => a.acts) ? 'q' : undefined;
  const look = fields.find((f) => f.kind === 'search'); /* (one that's only for finding is so before anything's found, and when nothing is: it isn't laid out anew under what's being typed) */ if (look && (rows.length || fields.length === 1 && !of('pick').length && !of('slide').length && !of('people').length && !of('write').length && !of('choose').length)) return 'i';
  const sets = fields.length + of('pick').length + of('slide').length + of('people').length + of('write').length; if (sets) return fields.length === sets && fields.every((f) => WHEN.includes(f.kind)) && only('input', 'acts', 'list') ? 'w' : 'f';
  // (rows alone: one's chosen of them, or it's who can see it, where each has a face or says it's only them)
  if (!rows.length || !only('list', 'acts') || rows.some((r) => r.turn || r.tick || r.acts?.length)) return undefined; const some = rows.some((r) => r.chosen !== undefined);
  if (some && (/^who\b/i.test(sheet.title) || rows.some((r) => r.face))) return 'p'; return some || rows.every((r) => r.press && !r.href) ? 'c' : undefined;
}
/** Two of the ride engine's own, that can't say it: a road is looked for in one, and a time to race in the other, whatever's found just then. */
export const FINDS = 'dialog.as-route-browser, dialog.ax-board';
let has = (): boolean => false;
/** Whether the app has them: here.ts says how to know (this file's read where there's no app and no page). */
export const shapesIf = (known: () => boolean): void => { has = known; };
/** The same sheet, saying which, to an app that has them. */
export function shaped(sheet: Sheet, over: Element): Sheet { if (!has()) return sheet; const own = (over.matches('[data-shape]') ? over : over.querySelector('[data-shape]'))?.getAttribute('data-shape') as Shape | null, shape = own && SHAPES.includes(own) ? own : over.matches(FINDS) ? 'i' : shapeOf(sheet); return shape ? { ...sheet, shape } : sheet; }
