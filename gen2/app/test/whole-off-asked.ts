// What's asked of Ask with a made-up life behind it, and all that came of each, over everything that stage 1d touches: general pages, messages, letters, pictures, what's said next, and an answer to how they are. whole-off.test.ts has it as it was before any of that was there,
// to hold it to with that turned off. Nobody in it is real: Ada Lind, Ben Nolan and Jo Reyes.
import './how-clock.ts';
import type { Item, Session, Workout } from '@inflite/contract';
const R = await import('./mind-rig.ts'), { same } = await import('./how-off-asked.ts'), { readAfresh } = await import('../src/screens/ask/next/how-read.ts'); type Look = (name: string, a?: Record<string, unknown>) => Promise<string>; type Does = (t: { look: Look }) => unknown;
const does = (name: string, a: Record<string, unknown>, title: string): Does => async ({ look }) => { await look(name, a); return { title, keep: 'Send it' }; }, says = (x: unknown): Does => () => x;
const hills: Workout = { id: 'hills', sport: 'ride', kind: 'Threshold', name: 'Hill reps', about: '', steps: [{ kind: 'warmup', secs: 600, from: .5 }, { kind: 'work', secs: 2700, from: .95 }, { kind: 'cooldown', secs: 300, from: .45 }] };
const SOUP = { title: 'Leek and potato soup', items: [{ thing: 'Leeks', amount: '4' }, { thing: 'Potatoes', amount: '500 g' }], steps: [{ do: 'Soften the leeks in butter for 10 minutes.' }, { do: 'Add the potatoes and 1 litre of stock, and simmer for 20 minutes.' }] };
const LETTER = 'Hi Ada,\n\nThe boiler can be done on Thursday 21 January at 10:30. It comes to £184.50, with the part.\n\nCould you let me know by Monday?\n\nBen', POSTER = 'Whitby Harbour Concert\nSaturday 13 February 2027\n7.30pm\nThe Old Chapel, Whitby';
/** What's said, in turn, and what the model does with each. With nothing for it to do, it gives nothing. */
export interface Asked { say: string[]; does?: Does[][]; small?: 'large' | 'small'; seen?: string; /** what the second reader says */ reads?: unknown; /** pressed after all of it */ then?: 'keep' }
const tells = (say: string): Does => async ({ look }) => { await look('write_message', { to: ['Ada'], say }); return { title: 'A note to Ada', keep: 'Send it' }; }, wrote = (t: string): Does => says(t);
export const ASKED: Asked[] = [
  { say: ['Give me a recipe for leek soup'], does: [[says(SOUP)]] }, { say: ['Give me a recipe for leek soup', 'For six people'], does: [[says(SOUP)], [says({ title: 'For six', says: 'Half as much again of everything.' })]] },
  { say: ['Explain how a heat pump works'], does: [[says({ title: 'It moves heat indoors', short: 'It takes warmth from the air outside and squeezes it hotter.', parts: ['A fan pulls air over a cold pipe.', 'You rode 42 km on Tuesday.'] }), says({ title: 'It moves heat indoors', short: 'It takes warmth from the air outside and squeezes it hotter.', parts: ['A fan pulls air over a cold pipe.'] })]] },
  { say: ['What should I cook when Ada comes on Wednesday?'], does: [[says({ title: 'A fish pie', says: 'It can wait in the oven.', blocks: [{ kind: 'words', about: 'world', text: 'Poach the fish in milk for 8 minutes.' }] })]] },
  { say: ['Write a poem about the sea'], does: [[wrote('The sea comes in, the sea goes out,\nAnd nobody knows what it’s about.')]] }, { say: ['How do I poach an egg?'], small: 'small', does: [[says({ title: 'Three minutes', short: 'Simmer it gently for three minutes.', parts: ['Use a fresh egg.'] })]] },
  { say: ['Tell Ada I can’t make Saturday, but don’t mention the party'], does: [[tells('I can’t make Saturday'), wrote('Ada, I’m sorry, I can’t make Saturday.')]], then: 'keep' },
  { say: ['Tell Ada I’ll be ten minutes late'], does: [[tells('I’ll be ten minutes late'), wrote('Ada, I’ll be ten minutes late.')]] },
  { say: ['Tell Ada I’ll be ten minutes late', 'Say it more kindly'], does: [[tells('I’ll be ten minutes late'), wrote('Ada, I’ll be ten minutes late.')], [does('change_waiting', { how: 'Say it more kindly' }, 'A kinder one'), wrote('Ada, sorry, I’ll be ten minutes late.')]] },
  { say: ['What did Ben say about the boiler?'], does: [[does('read_mail', { who: 'Ben', words: 'boiler' }, 'Thursday 21 January at 10:30')]] }, { say: ['What did Ben’s email say about the boiler?'], small: 'small', does: [[says({ group: 'letters' }), does('read_mail', { who: 'Ben' }, '£184.50')]] },
  { say: ['What’s this?'], seen: POSTER, does: [[does('read_picture', { kind: 'invitation', title: 'Whitby Harbour Concert', date: 'Saturday 13 February 2027' }, 'A concert in Whitby')]] },
  { say: ['I’ve got a cold. Make me a hard hour on Tuesday', 'Yes I have'], reads: { whose: 'other', is: 'ill', when: 'now', words: '' }, does: [[does('make_session', { title: 'Hard hills', how: 'hard', minutes: 60, day: 'Tuesday' }, 'Hard hills')], [says({ title: 'All right', says: 'Take it gently.' })]] },
  { say: ['My knee hurts', 'My knee’s better but now my hip hurts'], reads: { whose: 'me', is: 'hurt', when: 'now', words: 'hurts' }, does: [[says({ title: 'Rest it', says: 'Ice helps.' })], [says({ title: 'Rest that, then', says: 'Ice helps.' })]] },
  { say: ['How hard was my last ride?'], does: [[says({ title: 'There’s no ride here yet' })]] }, { say: ['What does a hard hour look like?'], does: [[says({ title: 'Mostly just under your limit' })]] },
];
/** People, messages and pictures have names that are made up as well. */
const steady = (s: string): string => { const by = new Map<string, string>(); return s.replace(/\bper_[0-9a-z]+|(?<=[a-z]~)[0-9a-z]{10}\b/g, (id) => { if (!by.has(id)) by.set(id, `~${by.size + 1}`); return by.get(id)!; }); };
/** What came of each of them, in turn, each with a life of its own. */
export async function asked(): Promise<string[]> {
  const out: string[] = [], row = (k: string) => ({ id: 'thr_boiler', subject: 'Your boiler', from: 'Ben Nolan', address: 'ben@example.com', preview: 'The boiler can be done', at: '2027-01-13T09:00:00.000Z', labels: [], unread: false, starred: false, box: k });
  for (const q of ASKED) {
    await R.clear(); for (const d of (await R.route<{ sessions: Session[] }>('plan.get', { query: { from: '2027-01-14', to: '2027-02-10' } })).sessions) await R.route('items.remove', { params: { id: d.id }, query: { version: d.version } }).catch(() => {});
    for (const [n, at] of [['Ada Lind', 'ada@example.com'], ['Ben Nolan', 'ben@example.com']] as const) if (!(await R.live(n)).length) await R.person(n, at);
    await R.route('fitness.number.set', { params: { what: 'ftp', day: '2027-01-01' }, body: { value: 250 } }); await R.route('session.add', { body: { day: '2027-01-16', starts: '2027-01-16T09:00:00.000Z', workout: hills } }); await R.event('Supper with Ada', 6, '18:30', '20:30'); await R.sync();
    readAfresh(); R.world.size = q.small ?? 'large'; R.world.reads = q.reads === undefined ? null : () => q.reads; R.world.fail['mail.list'] = () => ({ threads: [row('inbox')], next: null, unread: 0, missing: [] }); R.world.fail['mail.thread'] = () => ({ messages: [{ id: 'msg_boiler1', at: '2027-01-13T09:00:00.000Z', from: { name: 'Ben Nolan', address: 'ben@example.com' }, to: [], text: LETTER, files: [] }] });
    for (const [i, s] of q.say.entries()) { R.model(...(q.does?.[i] ?? [() => null]) as never[]); const m = await R.asks(s, { ...(q.seen ? { pic: 'pic_1', words: q.seen } : {}), ...(i ? { of: R.last().id } : {}) }); if (q.then && i === q.say.length - 1) await R.M.keep(m.id); }
    const things = (await R.live('')).filter((i: Item) => i.type !== 'person').map(({ type, title, starts, ends, data }) => ({ type, title, starts, ends, data })).sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
    out.push(steady(same({ say: q.say, pages: R.M.minded.peek().map(({ undo, ...x }) => ({ ...x, back: !!undo })), things, sent: R.world.mails.map((m) => m.text), runs: R.runs.map((r) => ({ text: r.text, looks: r.looks?.map((l) => l.name) })) })));
  } return out;
}
