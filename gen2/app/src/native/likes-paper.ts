// What they've said about how they like things, for the app to draw (../screens/likes.tsx): each a line of its own that can be taken away, somewhere to say another, and what an assistant suggested. Pure.
import type { AnswerOf } from '@inflite/contract';
import { beforeSaid, byOf, heedSaid, onceSaid, roomSaid, suggestedSaid, type Clear, type LikeTimes, type Waits } from '../parts/likes.ts';
import { quietly } from './bits.ts'; import type { Page } from './page-bits.ts'; import type { Part } from './paper.ts'; import type { TrustLine, TrustWord } from './parts-trust.ts';

export type Said = AnswerOf<'likes.get'>['words'][number]; export interface Asked { times: LikeTimes; words: readonly Said[]; waiting: readonly Waits[]; /** a line that couldn't be kept */ typed?: string; busy: string; off: boolean; clock: { now: number; zone: string }; notes: Part[] }
const HOURS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve', PARTS = 'mornings?|afternoons?|evenings?|nights?', DAYS = '(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekdays?|weekends?|weeknights?';
const WHEN = new RegExp(`\\b(?:(?:${DAYS})(?: (?:${PARTS}))?|${PARTS}|lunchtimes?|\\d{1,2}(?:[:.]\\d\\d)? ?(?:am|pm)\\b|\\d{1,2}:\\d\\d|(?:${HOURS}) o’clock|(?<=\\b(?:before|after|by|at|until|till) )(?:${HOURS})|midday|midnight|noon)\\b`, 'gi');
/** What they said, with when picked out of it. The words are never changed. */
export function pickedOut(say: string): TrustWord[] { const out: TrustWord[] = []; let from = 0; for (const m of say.matchAll(WHEN)) { if (m.index > from) out.push({ t: say.slice(from, m.index) }); out.push({ t: m[0], on: true }); from = m.index + m[0].length; } if (from < say.length || !out.length) out.push({ t: say.slice(from) }); return out; }
/** "Keep Sunday evenings clear", "Keep clear weekdays, 12:30 to 13:15" */
const clearWords = (c: Clear): TrustWord[] => { const said = onceSaid(c).replace(/^(?:Weekday|Weekend|Every)/, (w) => w.toLowerCase()); return /\d/.test(said) ? [{ t: 'Keep clear ' }, { t: said, on: true }] : [{ t: 'Keep ' }, { t: said, on: true }, { t: ' clear' }]; };
export const ROOM = 10, LONG = 200;

export function likesPaper(a: Asked): Page {
  const { times, words, waiting, clock } = a, no = a.off || !!a.busy, off = no ? { off: true as const } : {}, away = (id: string, what: string) => ({ away: { id: `away:${id}`, label: `Take away: ${what}`, glyph: 'close', ...off } });
  const text = (w: TrustWord[]) => w.map((x) => x.t).join(''), line = (id: string, w: TrustWord[], press: string): TrustLine => ({ id, words: w, press, ...away(id, text(w)) });
  const checks: TrustLine[] = [
    times.before ? line('before', [{ t: 'Nothing before ' }, { t: beforeSaid(times.before), on: true }], 'before') : { id: 'before', words: [{ t: 'Nothing before' }], none: beforeSaid(null), press: 'before' },
    times.room ? line('room', [{ t: roomSaid(times.room), on: true }, { t: ' between things' }], 'room') : { id: 'room', words: [{ t: 'Room between things' }], none: roomSaid(0), press: 'room' },
    ...times.clear.map((c) => line(`clear:${c.days.join('')}:${c.from}:${c.to}`, clearWords(c), 'clear')), ...(times.clear.length < ROOM ? [{ id: 'clear', words: [{ t: times.clear.length ? 'Another time to keep clear' : 'Keep clear' }], none: times.clear.length ? '' : 'Nothing yet', press: 'clear' }] : [])];
  // (one that's there twice is one line, as the two are the same)
  const once = checks.filter((x, i) => checks.findIndex((y) => y.id === x.id) === i);
  return { title: 'What Ask knows', says: 'Every assistant you let in is told. Take any away.', look: 'plain', up: { href: '/settings', label: 'Settings' }, parts: [
    ...a.notes, ...quietly('away', a.off && 'Changing this needs a connection.'),
    { id: 'add', k: 'jot', hint: 'I like …', send: 'Add it', note: 'Every assistant you let in can read it, so leave out anything private.', most: LONG, ...(a.typed ? { text: a.typed } : {}), ...off },
    { id: 'times', k: 'likes', title: 'Your days', rows: once, foot: 'InFlite checks these itself.' },
    ...(words.length ? [{ id: 'words', k: 'likes', title: 'In your words', rows: words.map((w): TrustLine => ({ ...line(`word:${w.id}`, pickedOut(w.say), `word:${w.id}`), ...(w.by === 'person' ? {} : { detail: `${byOf(w)} suggested it, and you said yes`, /* (it can't be put back as theirs, so it's asked first) */ away: { id: `away:word:${w.id}`, label: `Take away: ${w.say}`, glyph: 'close', kind: 'danger', ...off, sure: { title: 'Take this away?', detail: `“${w.say}”`, label: 'Take it away' } } }) })) } satisfies Part] : quietly('none', 'Say anything you’d tell someone who was planning your week.')),
    ...(waiting.length ? [{ id: 'waiting', k: 'asked', title: 'Asked, not yet kept', rows: waiting.map((w) => { const heed = heedSaid(w); return { id: w.id, words: pickedOut(w.say), says: suggestedSaid(w, clock.zone, clock.now), ...(heed ? { heed } : {}), told: 'Every assistant you let in will be told this, now and later.', href: `/ask/like/${encodeURIComponent(w.id)}`, acts: [{ id: `yes:${w.id}`, label: a.busy === `yes:${w.id}` ? 'Remembering it' : 'Yes, keep it', ...off }, { id: `no:${w.id}`, label: 'No', ...off }] }; }) } satisfies Part] : []),
    { id: 'never', k: 'say', quiet: true, size: 2, text: 'These say what you like. They never let an assistant do more. That’s in What can get in.', runs: [{ t: 'These say what you like. They never let an assistant do more. That’s in ' }, { t: 'What can get in', href: '/settings/access' }, { t: '.' }] }] };
}
/** The times without the one that's taken away. */
export function without(times: LikeTimes, id: string): Partial<LikeTimes> | null {
  if (id === 'before') return { before: null }; if (id === 'room') return { room: 0 }; const clear = times.clear.filter((c) => `clear:${c.days.join('')}:${c.from}:${c.to}` !== id); return clear.length < times.clear.length ? { clear } : null;
}
