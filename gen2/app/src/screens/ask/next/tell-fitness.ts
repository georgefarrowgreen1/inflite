// How they are, told to Fitness, which only the gold button does. The plan goes round it there, by the very sums that Fitness's own page has for it (screens/fitness/season-words.ts), and it can be put back. Nothing they said goes with it: only that they're ill, or what hurts. PAGE's.
import type { Stretch } from '@inflite/contract';
import { addDays, cap, dateName, daysFrom } from '../../../parts/words.ts';
import { betterOf, hurtOf, illOf } from '../../fitness/season-words.ts';
import { badOf, illnessOf, partOf } from '../mind/coach-care.ts';
import { lineOf } from '../mind/coach-life.ts';
import { act, bodyOf, breakAct, find, gone, idPart, quiet, soon, telling, type Body } from '../mind/coach-reads.ts';
import type { Change, Ctx, Read, Reply, Telling } from '../mind/types.ts';
import type { Clock } from '../when.ts';
import type { HowYouAre } from './how-types.ts';
import { TELL_WELL } from './how-words.ts';

interface Told { change: Change; reply: Reply; day?: string }
interface With { read: Read; clock: Clock; /** what stands in for InFlite when it's kept, in tests */ tell?: Telling }
/** Fitness goes back no further than this for when it began. */
const FAR = 60;
const same = (a: string | undefined, b: string | undefined): boolean => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();
/** As much of it as keeping it needs. */
const over = (o: With): Ctx => ({ read: o.read, ...(o.tell ? { tell: o.tell } : {}) }) as Ctx;
/** Neither puts a session in anywhere, so there's nothing in it to be made easier (./how-types.ts, `Trains`). */
const easier = (a: ReturnType<typeof act>): ReturnType<typeof act> => Object.assign(a, { trains: 'no' as const });
/** What it is to Fitness, by its own rules, and what they're told of it there. */
function wayOf(is: HowYouAre, today: string, s: Parameters<typeof hurtOf>[3]) {
  if (is.is === 'ill') { const what = illnessOf(is.quote || is.part || ''); return { way: illOf(what === 'cold' && is.worse ? 'chest' : what, today, today), name: undefined, called: 'Being ill', glyph: 'ill' }; }
  const { part, word } = partOf(is.part ?? is.quote), way = hurtOf(part, badOf(is.quote), today, s), name = word ? cap(word) : way.stretch.name; return { way, name, called: name ? `Your ${name.toLowerCase()}` : 'What hurts', glyph: 'plaster' };
}
/** “Hold my plan”: from the day they said it. Null: it can't be read, Fitness isn't set up here, or it has it already. */
export async function tellFitness(is: HowYouAre, o: With): Promise<Told | null> {
  if (is.is !== 'ill' && is.is !== 'hurt' || is.by === 'fitness') return null; const { today } = o.clock, [fit, season] = await Promise.all([soon(o.read('fitness.get', {})), soon(o.read('season.get', {}))]); if (fit?.home !== 'here' || !season) return null;
  const { season: was } = season, { way, name, called, glyph } = wayOf(is, today, fit.settings), hurts = is.is === 'hurt', going = (b: Stretch) => b.id !== 'new' && b.kind === is.is && b.from <= today && (!b.to || b.to >= today) && (!hurts || same(b.name, name)), had = was.breaks.find(going);
  // (what's there already is changed, so that nobody's ill twice, and only where it's worse than that: it's never made to look less. A shoulder and a knee are two things)
  if (had && (had.worse || !way.stretch.worse)) return null; const ended = was.breaks.flatMap((b) => b.kind === is.is && b.to && b.to < today && (!hurts || same(b.name, name)) ? [addDays(b.to, 1)] : []), said = is.since > today || daysFrom(is.since, today) > FAR ? today : is.since, from = [said, ...ended].sort().at(-1)!;
  const body: Body = { ...way.stretch, ...(name ? { name } : {}), from: had && had.from < from ? had.from : from }, tried = await soon(o.read('season.try', { body: { do: 'break', ...body } })), picture = tried ? lineOf(was, [tried.season], [body]) : undefined, key = `c${idPart(8)}`;
  const race = was.races.find((r) => r.day >= today && r.day <= (body.asks ?? addDays(today, 6))), notes = [way.care, ...(race ? [`Don’t race ${race.name} unless you’re better by then. There’ll be another one.`] : [])], keep = body.worse && !body.asks ? 'Hold my plan' : 'Change the plan', since = from === today ? 'from today' : `from ${dateName(from, today)}`;
  const change: Change = { steps: [], acts: [easier(breakAct(over(o), key, `${called}, ${since}`, body, had))], blocks: [{ id: `${key}-found`, b: 'finds', items: [find(`${key}-way`, glyph, 'heart', way.title, way.detail)] }, ...notes.map((n, i) => quiet(`${key}-care${i}`, n))], keep, notes, day: today, ...(picture ? { picture } : {}) };
  return { change, reply: { title: 'Your plan can go round it', says: 'Fitness isn’t told until you press that.', keep, blocks: change.blocks, next: [] }, day: today };
}
/** “Tell Fitness I’m better”: ends the one that's there. */
export async function tellBetter(off: Stretch, o: With): Promise<Told | null> {
  const { today } = o.clock; if (off.kind !== 'ill' && off.kind !== 'hurt' || off.to && off.to < today) return null; const now = betterOf(off, today), key = `c${idPart(8)}`, say = off.kind === 'ill' ? 'Being ill is over' : `${off.name ? `Your ${off.name.toLowerCase()}` : 'What hurt'} is better`;
  // (it only began today, so it's as if it had never been, and comes back as a new one by its own name)
  const never = act(key, say, async () => { const t = await telling(over(o)), params = { id: off.id }; await gone(t, t.call('breaks.remove', { params }), 'not_found'); t.fresh(); return { undo: async () => { await t.call('breaks.set', { params, body: { revision: 0, ...bodyOf(off) } }); t.fresh(); } }; });
  const change: Change = { steps: [], acts: [easier(now ? breakAct(over(o), key, say, now, off) : never)], blocks: [], keep: TELL_WELL, day: today };
  return { change, reply: { title: 'Pick your plan up again', says: 'It goes back to what was planned, from today.', keep: TELL_WELL, blocks: [], next: [] }, day: today };
}
