// Twenty things asked of Ask with a made-up life behind it, and all that came of each: what was on the page, what was kept, and how InFlite stood after. how-off.test.ts has it as it was before stage 1c was
// there at all, to hold it to with that turned off. Nobody in it is real: Ada Lind, Ben Nolan and Jo Reyes.
import './how-clock.ts';
import type { Item, Session, Workout } from '@inflite/contract';
const R = await import('./mind-rig.ts'); type Look = (name: string, a?: Record<string, unknown>) => Promise<string>;
const ride = (id: string, name: string, minutes: number, share: number): Workout => ({ id, sport: 'ride', kind: share > .8 ? 'Threshold' : 'Endurance', name, about: '', steps: [{ kind: 'warmup', secs: 600, from: .5 }, { kind: share > .8 ? 'work' : 'steady', secs: (minutes - 15) * 60, from: share }, { kind: 'cooldown', secs: 300, from: .45 }] });
const makes = (title: string, a: Record<string, unknown>, more: Record<string, unknown> = {}) => async ({ look }: { look: Look }) => { await look('make_session', { title, ...a }); return { title, says: 'That’s how I’d do it.', keep: 'Keep it', ...more }; };
const does = (name: string, a: Record<string, unknown>, title: string) => async ({ look }: { look: Look }) => { await look(name, a); return { title, keep: 'Do it' }; };
interface Asked { say: string; first?: string[]; does?: ((t: { look: Look }) => unknown)[]; /** pressed after it */ then?: 'keep' | 'undo' | 'drop' }
export const ASKED: Asked[] = [
  { say: 'Make me a hard hour on Tuesday', does: [makes('Hard hills', { how: 'hard', minutes: 60, day: 'Tuesday' })], then: 'keep' },
  { say: 'Make me a hard hour on Tuesday', does: [makes('Hard hills', { how: 'hard', minutes: 60, day: 'Tuesday' })], then: 'undo' },
  { say: 'I’ve got a cold. Make me a hard hour on Tuesday', does: [makes('Hard hills', { how: 'hard', minutes: 60, day: 'Tuesday' })], then: 'keep' },
  { say: 'Make me a hard hour on Tuesday', first: ['I’ve got a stinking cold'], does: [makes('Hard hills', { how: 'hard', minutes: 60, day: 'Tuesday' })], then: 'keep' },
  { say: 'My knee hurts. Make me intervals tomorrow', does: [makes('Knee intervals', { how: 'hard', minutes: 50, day: 'tomorrow' })] },
  { say: 'Give me something hard, I’m shattered', does: [makes('Something hard', { how: 'hard', minutes: 45 })] },
  { say: 'What’s on this week?', does: [() => ({ title: 'Hill reps on Saturday', says: 'And lunch with Ben.' })] },
  { say: 'What’s good for a cold?', does: [() => ({ title: 'Rest and water', says: 'Most go in a week.' })] },
  { say: 'Move Hill reps to Sunday', does: [does('move_thing', { what: 'Hill reps', to: 'Sunday' }, 'Hill reps on Sunday')], then: 'keep' },
  { say: 'I’ve got the flu. Move Hill reps to tomorrow', does: [does('move_thing', { what: 'Hill reps', to: 'tomorrow' }, 'Hill reps tomorrow')] },
  { say: 'Add lunch with Jo on Monday at one', does: [does('add_thing', { title: 'Lunch with Jo', when: 'Monday at one' }, 'Lunch with Jo on Monday')], then: 'keep' },
  { say: 'Add a spin at seven tomorrow', does: [does('add_thing', { title: 'Spin', when: 'tomorrow at 7am' }, 'A spin tomorrow')], then: 'keep' },
  { say: 'Move the dentist to Friday at three', first: ['I’ve got a cold'], does: [does('move_thing', { what: 'Dentist', to: 'Friday at 3pm' }, 'The dentist on Friday')], then: 'keep' },
  { say: 'My chest hurts when I ride', does: [makes('Hard', { how: 'hard' })] },
  { say: 'I’m better now', first: ['I’ve got a cold'], does: [() => ({ title: 'Good to hear', says: 'Shall we pick it up?' })] },
  { say: 'Make me a recovery ride tomorrow', does: [makes('Hill smasher', { how: 'easy', minutes: 40, day: 'tomorrow' })], then: 'keep' },
  { say: 'My lad’s got flu. Make me a hard hour on Tuesday', does: [makes('Hard hills', { how: 'hard', minutes: 60, day: 'Tuesday' })] },
  { say: 'Write a note called Club run: meet Ben at the mill at nine', does: [does('write_note', { title: 'Club run', text: 'Meet Ben at the mill at nine.' }, 'A note for the club run')], then: 'keep' },
  { say: 'Move Hill reps to Sunday' }, { say: 'Add a run on Monday at 6pm', first: ['I’ve got a cold'], then: 'keep' },
];
const FORMS = /(?<="id":")[0-9a-z]{10}(?=")|(?<=\brows~)[0-9a-z]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b(?:itm|jrn|pln|plan|key|act|stp|ask|spc|msg)[_-](?:fit-)?[0-9a-z]{6,}(?:-in)?\b|\bc[0-9a-z]{8}(?=[-"~])/g;
const OUT = new Set(['at', 'created', 'updated', 'made', 'until', 'expires', 'seq', 'undoBy']);
/** Without what's never the same twice: names that are made up as they're needed, and the moment it was. */
export function same(x: unknown): string { const by = new Map<string, string>(); return JSON.stringify(x, (k, v: unknown) => /* (what an act says of itself to the gate, which nothing else reads) */ k === 'trains' ? undefined : OUT.has(k) && (typeof v === 'number' || typeof v === 'string' && /T\d\d:/.test(v)) ? undefined : v).replace(FORMS, (id) => { if (!by.has(id)) by.set(id, `#${by.size + 1}`); return by.get(id)!; }); }
/** What came of each of them, in turn, each with a life of its own. */
export async function asked(): Promise<string[]> {
  const out: string[] = [];
  for (const q of ASKED) {
    await R.clear(); for (const d of (await R.route<{ sessions: Session[] }>('plan.get', { query: { from: '2027-01-14', to: '2027-02-10' } })).sessions) await R.route('items.remove', { params: { id: d.id }, query: { version: d.version } }).catch(() => {});
    await R.route('fitness.number.set', { params: { what: 'ftp', day: '2027-01-01' }, body: { value: 250 } });
    await R.route('session.add', { body: { id: 'itm_hillreps0', day: '2027-01-16', starts: '2027-01-16T09:00:00.000Z', workout: ride('hills', 'Hill reps', 60, .95) } }).catch(async () => { /* it's by a name of its own the next time */ await R.route('session.add', { body: { day: '2027-01-16', starts: '2027-01-16T09:00:00.000Z', workout: ride('hills', 'Hill reps', 60, .95) } }); });
    await R.event('Dentist', 1, '10:00', '10:30'); await R.event('Lunch with Ben', 2, '13:00', '14:00'); await R.sync();
    for (const f of q.first ?? []) { R.model(() => ({ title: 'All right', says: 'I’ll go by that.' })); await R.asks(f); }
    R.model(...(q.does ?? []) as never[]); const m = await R.asks(q.say); if (q.then) await R.M[q.then === 'drop' ? 'drop' : 'keep'](m.id); if (q.then === 'undo') await R.M.undo(m.id);
    const { sessions } = await R.route<{ sessions: Session[] }>('plan.get', { query: { from: '2027-01-14', to: '2027-02-10' } }), things = (await R.live('')).filter((i: Item) => i.type !== 'person').map(({ id, type, title, starts, ends, allDay, data }) => ({ id, type, title, starts, ends, allDay, data })).sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
    out.push(same({ say: q.say, pages: R.M.minded.peek().map(({ undo, ...x }) => ({ ...x, back: !!undo })), sessions: sessions.map(({ day, starts, sport, workout, is, state, by, held }) => ({ day, starts, sport, workout, is, state, by, held })), things, runs: R.runs.map((r) => r.text) }));
  } return out;
}
