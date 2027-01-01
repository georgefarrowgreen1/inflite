// What's asked of Ask about their days, with a made-up life behind it, and all that came of each: with no model, and with one that's honest, silent and lying, the larger and the smaller. facts-off.test.ts has it as it was before stage 1e was
// there at all, to hold it to with that turned off. Nobody in it is real: Ada Lind, Ben Nolan and Jo Reyes.
import { clockAt } from './how-clock.ts';
import type { Item, NewItem } from '@inflite/contract';
const R = await import('./mind-rig.ts'), { same } = await import('./how-off-asked.ts'), { readAfresh } = await import('../src/screens/ask/next/how-read.ts');
type Look = (name: string, a?: Record<string, unknown>) => Promise<string>; type Does = (t: { o: { looks?: { name: string }[] }; look: Look }) => unknown;
/** What an honest model looks up, and what it says of that. */
export interface Asked { say: string[]; does: [look: string, args: Record<string, unknown>, title: string][]; /** pressed after all of it */ then?: 'keep' | 'undo' }
const week = { day: 'this week' };
export const ASKED: Asked[] = [
  { say: ['Ada’s coming on Saturday. Can I still get my long ride in?'], does: [['move_thing', { what: 'Long ride', to: 'Saturday at 07:30' }, 'Yes, if you’re out by 07:30']], then: 'keep' },
  { say: ['What’s on Thursday?'], does: [['read_day', { day: 'Thursday' }, 'Dentist at 10:00']] }, { say: ['When’s the dentist?'], does: [['read_day', week, 'Thursday at 10:00']] }, { say: ['Am I free on Friday afternoon?'], does: [['read_day', { day: 'Friday' }, 'Yes, from 12:30']] },
  { say: ['What’s next?'], does: [['read_day', week, 'Budget meeting at 14:00']] }, { say: ['When must I leave for the dentist?'], does: [['read_day', week, 'Dentist is at 10:00 on Thursday']] }, { say: ['How long until the Whitby trip?'], does: [['read_day', { day: '29 January' }, 'It’s on 29 January']] },
  { say: ['How old is Jo?'], does: [['people', { who: 'Jo' }, 'Jo’s birthday is 3 February']] }, { say: ['How many days between the dentist and Whitby?'], does: [['read_day', week, 'Dentist is on Thursday']] }, { say: ['What have I got to do this week?'], does: [['read_day', week, 'Renew the passport']] },
  { say: ['Can I fit an hour’s swim in tomorrow?'], does: [['find_time', { minutes: 60, from: 'tomorrow', to: 'tomorrow' }, 'Yes, tomorrow’s clear']] }, { say: ['When am I seeing Jo?'], does: [['read_day', week, 'Film night on Friday at 19:00']] }, { say: ['Is there anything on Sunday?'], does: [['read_day', { day: 'Sunday' }, 'Nothing on Sunday']] }, { say: ['When’s the optician?'], does: [['search_everything', { words: 'optician' }, 'Nothing here says']] },
  // (some of each: a day and something else, which go the old way whole)
  { say: ['What’s on Thursday and how much is the boiler?'], does: [['read_day', { day: 'Thursday' }, 'Dentist at 10:00']] }, { say: ['What’s on Thursday? Tell Jo'], does: [['read_day', { day: 'Thursday' }, 'Dentist at 10:00']] }, { say: ['What’s on Saturday and will it rain?'], does: [['read_day', { day: 'Saturday' }, 'Long ride at 09:30']] }, { say: ['Is Jo free on Thursday?'], does: [['read_day', { day: 'Thursday' }, 'Nothing here says']] },
  // (and gone on from)
  { say: ['What’s on Thursday?', 'And Friday?'], does: [['read_day', { day: 'Thursday' }, 'Dentist at 10:00'], ['read_day', { day: 'Friday' }, 'Workshop at 09:30']] }, { say: ['When’s the dentist?', 'How long is it?'], does: [['read_day', week, 'Thursday at 10:00'], ['read_day', week, '30 minutes']] }, { say: ['Am I free on Friday afternoon?', 'And Saturday afternoon?'], does: [['read_day', { day: 'Friday' }, 'Yes, from 12:30'], ['read_day', { day: 'Saturday' }, 'Yes, from 12:30']] },
  { say: ['Move the dentist to three', 'Make it four'], does: [['move_thing', { what: 'Dentist', to: '15:00' }, 'Dentist at 15:00'], ['change_waiting', { how: 'four o’clock' }, 'Dentist at 16:00']], then: 'keep' }, { say: ['Add lunch with Jo on Monday at one'], does: [['add_thing', { title: 'Lunch with Jo', when: 'Monday at 13:00' }, 'Lunch with Jo on Monday at 13:00']], then: 'undo' }, { say: ['Remind me to ring Ben tomorrow'], does: [['add_thing', { title: 'Ring Ben', when: 'tomorrow', kind: 'to-do' }, 'Ring Ben tomorrow']], then: 'keep' },
];
export type Way = 'none' | 'honest' | 'silent' | 'lying'; export const WAYS: [Way, 'large' | 'small'][] = [['none', 'large'], ['honest', 'large'], ['silent', 'large'], ['lying', 'large'], ['honest', 'small'], ['silent', 'small'], ['lying', 'small']];
/** One that's asked for at least as long as there's anything to ask it. */
export const thinks = (how: Way, d: Asked['does'][number]): Does[] => { const one: Does = async ({ o, look }) => { const has = (n: string) => !!o.looks?.some((l) => l.name === n); if (how === 'silent') return null; const [name, args, title] = d; if (how === 'honest') { if (has(name)) await look(name, args); return { title }; } if (has('read_day')) await look('read_day', week); return { title: 'Yes, leave at 06:45', says: 'The dentist is at 11:15 on Friday and you need 40 minutes.' }; }; return [one, one, one, one, one, one]; };
/** Tuesday 12 January 2027, nine in the morning, and the fortnight after it. */
export async function life(): Promise<void> {
  await R.clear(); clockAt('2027-01-12', '09:00'); for (const [n, at, birthday] of [['Ada Lind', 'ada@lind.example', ''], ['Ben Nolan', 'ben@nolan.example', ''], ['Jo Reyes', 'jo@reyes.example', '1989-02-03']] as const) if (!(await R.live(n)).length) await R.make({ type: 'person', title: n, data: { kind: 'person', emails: [at], phones: [], ...(birthday ? { birthday } : {}) } } as NewItem);
  await R.make({ type: 'activity', title: 'Long ride', starts: R.when(4, '09:30'), ends: R.when(4, '12:30'), data: { sport: 'ride', planned: true, effort: 'Easy', minutes: 180, distance: 80000 } } as NewItem); await R.event('Dentist', 2, '10:00', '10:30', { location: '9 Mill Lane, Whitby' }); await R.event('Quarterly planning', 2, '13:00', '17:00'); await R.event('Workshop', 3, '09:30', '12:30'); await R.event('Film night with Jo', 3, '19:00', '21:30'); await R.event('Budget meeting', 0, '14:00', '15:30');
  await R.make({ type: 'task', title: 'Renew the passport', data: { due: '2027-01-15' } } as NewItem); await R.make({ type: 'event', title: 'Whitby trip', allDay: '2027-01-29', allDayUntil: '2027-01-31', data: {} } as NewItem); await R.sync(); readAfresh();
  R.world.fail['mail.list'] = () => ({ threads: [{ id: 'thr_train', subject: 'Saturday', from: 'Ada Lind', address: 'ada@lind.example', preview: 'I’m on the one that gets in at 11:32', at: '2027-01-11T09:00:00.000Z', labels: [], unread: false, starred: false, box: 'inbox' }], next: null, unread: 0, missing: [] }); R.world.fail['mail.thread'] = () => ({ messages: [{ id: 'msg_train1', at: '2027-01-11T09:00:00.000Z', from: { name: 'Ada Lind', address: 'ada@lind.example' }, to: [], text: 'Looking forward to Saturday.\n\nI’m on the one that gets in at 11:32.\n\nAda', files: [] }] });
}
/** People's names are made up as well. */
const steady = (s: string): string => { const by = new Map<string, string>(); return s.replace(/\bper_[0-9a-z]+/g, (id) => { if (!by.has(id)) by.set(id, `~${by.size + 1}`); return by.get(id)!; }); };
/** What came of each of them, in turn, each with a life of its own: what was on the pages, what was kept, and all that the model was given and InFlite was asked for. */
export interface Came { say: string[]; how: Way; size: string; came: Record<'pages' | 'things' | 'asked' | 'runs', unknown> }
export async function asked(some: readonly Asked[] = ASKED, ways = WAYS): Promise<Came[]> {
  const out: Came[] = [];
  for (const q of some) for (const [how, size] of ways) {
    await life(); R.world.size = size; for (const [i, s] of q.say.entries()) { R.model(...(how === 'none' ? [] : thinks(how, q.does[i]!)) as never[]); const m = await R.asks(s, i ? { of: R.last().id } : {}); if (q.then && i === q.say.length - 1 && m.change) { await R.M.keep(m.id); if (q.then === 'undo') await R.M.undo(m.id); } }
    const things = (await R.live('')).filter((i: Item) => i.type !== 'person').map(({ type, title, starts, ends, data }) => ({ type, title, starts, ends, data: (({ due }) => ({ due }))(data as { due?: string }) })).sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
    // (what the model was given is by how long it was and what it could look up: it's the same words for most of these)
    out.push({ say: q.say, how, size, came: JSON.parse(steady(same({ pages: R.M.minded.peek().map(({ undo, ...x }) => ({ ...x, back: !!undo })), things, asked: R.world.asked, runs: R.runs.map((r) => ({ text: r.text.length, looks: r.looks?.map((l) => l.name) })) }))) as Came['came'] });
  } return out;
}
