// What's asked of Ask with a made-up month of training behind it, and every page there was of each on the way: what was found as it was found, what was written as it was being written, and how it ended. going-off.test.ts has it as it was before stage 1f
// was there at all, to hold it to with that turned off. Nobody in it is real.
import { WHEN, WHO, R, lived, rain, watched } from './going-life.ts'; import { same } from './how-off-asked.ts';
type Turn = { look: (name: string, a?: Record<string, unknown>) => Promise<string>; wrote: (x: unknown) => void }; type Does = (t: Turn) => unknown;
/** Writes it a little at a time, as a model does, and then hands over the whole. */
export const writes = (x: unknown, looks: [string, Record<string, unknown>?][] = []): Does => async (t) => { for (const [name, a] of looks) await t.look(name, a).catch(() => ''); const s = JSON.stringify(x); for (let i = 23; i < s.length; i += 23) t.wrote(s.slice(0, i)); return x; };
const UPDATE = { title: 'Training update', says: 'You’ve done far more than usual lately. Recovery spin, 55 min, while recent training settles.', blocks: [{ kind: 'reasons', about: 'theirs', items: [{ a: 'River loop', b: 'Saturday', of: 2 }] }], next: ['Why am I tired?', 'What about last month?'] }, SOUP = { title: 'Leek and potato soup', items: [{ thing: 'Leeks', amount: '4' }, { thing: 'Potatoes', amount: '500 g' }], steps: [{ do: 'Soften the leeks in butter for 10 minutes.' }, { do: 'Add the potatoes and 1 litre of stock, and simmer for 20 minutes.' }] };
export interface Asked { who: keyof typeof WHO & string; when: keyof typeof WHEN; say: string[]; does?: Does[][]; small?: 'small' }
export const ASKED: Asked[] = [
  { who: 'too much', when: 'a Friday noon', say: ['How’s my training going?', 'And last month?'], does: [[writes(UPDATE, [['read_training'], ['weather', { day: 'today' }]])], [writes({ title: 'A steady December', says: 'Fewer hours than this week.' }, [['looking_back', { from: 'last month' }]])]] },
  { who: 'too much', when: 'a Friday noon', say: ['How’s my training going?'], does: [[() => null]] }, { who: 'too much', when: 'a Friday noon', say: ['How’s my training going?'] }, { who: 'missed some', when: 'a Sunday night', say: ['Am I getting fitter?'], does: [[writes({ title: 'About the same', says: 'Your fitness has hardly moved.' }, [['looking_back']])]] },
  { who: 'missed some', when: 'a Friday noon', say: ['What’s my training this week?'], does: [[writes({ title: 'Your week', says: 'Two are done.' }, [['read_training']])]] }, { who: 'steady builder', when: 'a Friday noon', say: ['Should I ride today?'], does: [[writes({ title: 'Yes, after one', says: 'It’s dry from 13:00.' }, [['read_training'], ['weather', { day: 'today' }]])]] },
  { who: 'steady builder', when: 'a Monday morning', say: ['What’s on tomorrow?'], does: [[writes({ title: 'One ride tomorrow', says: 'Coffee ride at 09:00. And that’s all there is.' }, [['read_day', { day: 'tomorrow' }], ['weather', { day: 'tomorrow' }]])]] }, { who: 'no plan', when: 'a Friday noon', say: ['How far did I ride last week?'], does: [[writes({ title: 'About 80 km', says: 'Over three rides.' }, [['what_they_did', { when: 'last week' }]])]] },
  { who: 'just begun', when: 'a Friday noon', say: ['Give me a recipe for leek soup'], does: [[writes(SOUP)]] }, { who: 'too much', when: 'a Friday noon', say: ['I’ve got a stinking cold', 'How’s my training going?'], does: [[writes({ title: 'Rest, then', says: 'Ice helps nobody.' })], [writes(UPDATE, [['read_training'], ['weather', { day: 'today' }]])]] },
  { who: 'all three', when: 'a Sunday night', say: ['How’s my running going?'], does: [[writes({ title: 'Your running', says: 'Two runs most weeks.' }, [['looking_back', { sport: 'run' }]])]], small: 'small' },
];
export async function asked(): Promise<string[]> {
  const out: string[] = []; for (const q of ASKED) {
    const [today, time] = WHEN[q.when]; await lived(WHO[q.who]!, today, time); R.world.size = q.small ?? 'large'; R.world.fail['weather.get'] = rain(today);
    const pages: unknown[] = []; for (const [i, s] of q.say.entries()) { R.model(...(q.does?.[i] ?? []) as never[]); const { m, way } = await watched(() => R.asks(s, i ? { of: R.last().id } : {}), today); pages.push({ way, m: { ...m, undo: !!m.undo } }); }
    out.push(same({ who: q.who, when: q.when, say: q.say, pages, runs: R.runs.map((r) => ({ text: r.text, looks: r.looks?.map((l) => l.name) })) }));
  } return out;
}
