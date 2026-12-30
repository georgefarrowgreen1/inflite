// What a job left, a line at a time, for the page that asks what to keep of it and the app's own list of jobs. Pure.
import type { GlyphName } from '@inflite/ui';
import { glyphOf } from '../parts/kinds.ts';
import { gone, onto } from './ask/leave-out.ts';
import type { Plan, Step } from './ask/records.ts';

const DOES: Partial<Record<Step['do'], GlyphName>> = { remove: 'bin', draft: 'mail', 'move-session': 'fitness', training: 'fitness', rsvp: 'check', change: 'edit' };
export const glyphFor = (s: Step): GlyphName => s.do === 'create' && s.item ? glyphOf(s.item as Parameters<typeof glyphOf>[0]) : DOES[s.do] ?? 'edit';
/** Which plans of a run's are still to be answered, and what each line of theirs is. A line whose time has gone can't be kept, so it isn't ticked. */
export const linesOf = (plans: Plan[], clock: { now: number; zone: string; today: string }) => plans.flatMap((p) => (p.steps as Step[]).map((s) => ({ id: `${p.id}/${s.id}`, about: onto(s) && `${onto(s)}`, step: s, over: gone(s, Date.parse(p.created), clock) })));
export type LeftLine = ReturnType<typeof linesOf>[number];
