// Ada Lind's made-up fortnight, for the tests of how somebody is (./how-talk.test.ts, ./how-every.test.ts, ./how-weigh.test.ts): Hill reps today, on Saturday and on Tuesday, an easy one tomorrow, a dentist and a lunch. She isn't real, and nor are Ben Nolan and Jo Reyes.
import { DAY0, clockAt } from './how-clock.ts';
import type { Item, Session, Workout } from '@inflite/contract'; import type { Read1 } from '../src/screens/ask/next/how-types.ts'; import { addDays } from '../src/parts/words.ts';
export const R = await import('./mind-rig.ts'), G = await import('../src/screens/ask/next/gate.ts'), Y = await import('../src/screens/ask/next/how-you-are.ts'), { readAfresh } = await import('../src/screens/ask/next/how-read.ts'); export { DAY0, clockAt };
type Look = (name: string, a?: Record<string, unknown>) => Promise<string>; export const soon = (ms = 60) => new Promise<void>((ok) => { setTimeout(ok, ms); }), on = (n: number) => addDays(DAY0, n);
export const ride = (name: string, minutes: number, share: number): Workout => ({ id: name.toLowerCase().replace(/\W/g, ''), sport: 'ride', kind: share > .8 ? 'Threshold' : 'Endurance', name, about: '', steps: [{ kind: 'warmup', secs: 600, from: .5 }, { kind: share > .8 ? 'work' : 'steady', secs: (minutes - 15) * 60, from: share }, { kind: 'cooldown', secs: 300, from: .45 }] });
export const REPS = ride('Hill reps', 60, .95), EASY = ride('Coffee ride', 45, .55);
/** What the second reader says of anything with this in it. */
export const hears = (words: string, is: Read1['is'] = 'ill', more: Partial<Read1> = {}) => (said: string): unknown => said.includes(words) ? { whose: 'me', is, when: 'now', words, ...more } : { whose: 'nobody', is: 'well', when: 'now', words: '' }, NOBODY = () => ({ whose: 'nobody', is: 'well', when: 'now', words: '' });
export const plan = async (): Promise<Session[]> => (await R.route<{ sessions: Session[] }>('plan.get', { query: { from: DAY0, to: on(40) } })).sessions.filter((s) => s.state === 'planned');
export const has = (all: Session[]): string[] => all.map((s) => `${s.day} ${s.workout.name}`).sort();
export const life = async (more: { bare?: true } = {}): Promise<void> => {
  clockAt(DAY0); R.world.online.value = true; await R.clear(); Y.fitnessAgain(); readAfresh(); R.world.fail = {}; for (const b of (await R.route<{ season: { breaks: { id: string }[] } }>('season.get')).season.breaks) await R.route('breaks.remove', { params: { id: b.id } }).catch(() => {});
  for (const d of (await R.route<{ sessions: Session[] }>('plan.get', { query: { from: DAY0, to: on(40) } })).sessions) await R.route('items.remove', { params: { id: d.id }, query: { version: d.version } }).catch(() => {});
  await R.route('fitness.number.set', { params: { what: 'ftp', day: '2027-01-01' }, body: { value: 250 } }); if (!more.bare) for (const [n, w] of [[1, EASY], [2, REPS], [5, REPS]] as const) await R.route('session.add', { body: { day: on(n), starts: `${on(n)}T09:00:00.000Z`, workout: w } });
  await R.event('Dentist', 1, '10:00', '10:30'); await R.event('Lunch with Ben', 2, '13:00', '14:00'); await R.sync(); R.world.asked.length = 0;
};
export const makes = (a: Record<string, unknown> = { how: 'hard', minutes: 60, day: 'today' }, title = 'Hard hills') => async ({ look }: { look: Look }) => { await look('make_session', { title, ...a }); return { title, says: 'Four hard ones, flat out.', keep: 'Keep it' }; };
export const does = (name: string, a: Record<string, unknown>, title: string) => async ({ look }: { look: Look }) => { await look(name, a); return { title, keep: 'Do it' }; };
export const says = (title: string, more: object = {}) => () => ({ title, ...more });
/** As InFlite has it all: every session, and everything in the diary. */
export const all = async (): Promise<string> => JSON.stringify([(await plan()).map(({ id, day, starts, workout }) => ({ id, day, starts, workout })), (await R.live('')).filter((i: Item) => i.type !== 'person').map(({ id, title, starts, ends, data }) => ({ id, title, starts, ends, data })).sort((a, b) => a.id < b.id ? -1 : 1)]);
export const gentle = (s: { workout: Workout; sport: Workout['sport'] }): boolean => G.isGentle(G.sizeOf(s.workout, { ftp: 250 }), s.sport);
/** Whatever was put forward is in no session that isn't gentle. */
export const hardOnPage = (m: { reply?: unknown; picture?: unknown; change?: { acts?: { trains?: unknown }[] } }): boolean => /flat out|Hard hills|4 ×|threshold|"zone":[4-7]/i.test(JSON.stringify([m.reply, m.picture, m.change && { ...m.change, /* (what was asked for, which is on no page) */ parts: undefined }]));
