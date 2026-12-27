// What an assistant is told a plan is. The contract's own shape has everything there is in it, down to a share's dividends, and an assistant that's
// shown all of that has read thirty-five thousand letters before it's been asked anything. This says what's used, and what it sends is still checked
// against all of the contract's (../../../packages/contract/src/routes.ts), which says what's wrong.
import { Day, Id, Instant } from '@inflite/contract';
import { z } from 'zod';

const when = { starts: Instant.optional().describe('with its offset, as 2027-01-05T12:00:00+00:00'), ends: Instant.optional(), allDay: Day.optional().describe('in place of `starts`'), allDayUntil: Day.optional().describe('the last day') };
const DATA = `By type. event: location, notes, people (ids), alerts (minutes before), repeat. task: due (a day, or a time with its offset), notes, list (the id of the list it’s in), repeat. activity: sport (ride, run, swim, walk, row, strength, other), planned: true, minutes, distance and climb in metres, route (its id), notes, indoor. document: kind (note or list), body (a note’s words, as simple HTML), checks (a list’s, each {id, text, done}). person: kind (person or business), emails, phones, birthday (YYYY-MM-DD), address, notes. place: lat, lon, address, saved: true. trip: place, notes, parts (each {id, kind, title, starts, ends, from, to}; kind is flight, train, ferry, coach, car, stay, activity or other). money: kind (bill, subscription, payment or income), amount (in pence, negative is money out), currency, due, payee, repeat. A repeat is {every, unit: day, week, month or year}`;
const Step = z.object({
  id: z.string().max(40).describe('your own name for the step, such as 1'),
  do: z.enum(['create', 'change', 'remove', 'draft']).describe('for one of these each needs: create, `item`; change, `target` and `patch`; remove, `target` and `args`; draft, `draft`. Training sessions go in with set_sessions, and routes with add_route'),
  say: z.string().max(1000).describe('what it does, in a line'),
  item: z.object({ type: z.enum(['event', 'task', 'activity', 'document', 'person', 'place', 'trip', 'money']), title: z.string().min(1).max(500), space: z.string().optional().describe('a shared space’s id. Left out, it’s theirs alone'), ...when, links: z.array(Id).max(200).optional(), data: z.record(z.string(), z.unknown()).describe(DATA) }).optional(),
  target: Id.optional().describe('the id of what it changes or removes'),
  patch: z.object({ version: z.int().min(1).describe('the one it had when you read it'), title: z.string().optional(), starts: Instant.nullable().optional(), ends: Instant.nullable().optional(), allDay: Day.nullable().optional(), links: z.array(Id).optional(), data: z.record(z.string(), z.unknown()).optional().describe('only what changes. null takes something away') }).optional(),
  args: z.object({ version: z.int().min(1) }).optional().describe('for remove: the version it had when you read it'),
  draft: z.object({ to: z.array(z.string()).max(20), subject: z.string().optional(), text: z.string(), via: z.enum(['mail', 'chat']) }).optional(),
});
export const Proposed = z.object({ title: z.string().max(200).describe('what the plan’s called'), asked: z.string().max(2000).optional().describe('what they asked you for, in their words'), steps: z.array(Step).min(1).max(20), instead: Id.optional().describe('a plan of yours that’s waiting, which this takes the place of') });
