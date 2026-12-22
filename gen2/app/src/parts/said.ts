// What a receipt says once something's been done, and why something is where it is, in words. Pure.
import type { Item } from '@inflite/contract';
import type { Action, Entry } from './kinds.ts';
import { ago, dayAt, dayShort, timeAt, cap } from './words.ts';

/** "Moved to 12:30", "“Call Nan” is done" */
export function saidOf(a: Action, title: string): string {
  const it = `“${title}”`;
  switch (a.kind) {
    case 'done': return `${it} is done`; case 'pay': return `${it} is paid`; case 'undo': return a.route === 'items.change' ? `${it} is still to do` : 'Put back'; case 'move': return a.label.replace(/^Move\b/, 'Moved');
    case 'vote': return a.label === 'I can' ? `You’ve said you can: ${title}` : `You’ve said you can’t: ${title}`; case 'dismiss': return 'Left as it is'; case 'approve': return a.route === 'items.settle' ? `${it} is settled` : a.label === 'Add to Day' ? `${it} is in your day` : 'Done'; default: return 'Done';
  }
}
const ended = (s: string) => { const t = s.trim(); return !t || /[.!?…”]$/.test(t) ? t : `${t}.`; };
type Because = NonNullable<Item['because']>;
const BY: Record<Because['by'], string> = { rule: 'A rule of yours did this', ask: 'Ask did this once you approved it', connector: 'It came this way from where it’s kept', token: 'Something you let in did this', member: '', you: 'You did this' };
/** "at 06:30", "yesterday at 06:30", "on 3 December at 06:30" */
export function whenSaid(at: string, zone: string, now: number): string { const day = dayShort(dayAt(zone, at), dayAt(zone, now)), time = timeAt(zone, at); return day === 'today' ? `at ${time}` : `${/^\d/.test(day) ? 'on ' : ''}${day} at ${time}`; }
/** Under "Moved from Sunday": "Sunday is windy all day. A rule of yours did this at 06:30." */
export const becauseSaid = (b: Because, zone: string, now: number) => `${ended(b.text ?? '')} ${cap(`${BY[b.by]} ${whenSaid(b.at, zone, now)}`.trim())}.`.trim();
/** Whether it's worth a card of its own: what someone did themselves isn't news to them, and that a person or an app added something is said by where it's from, and by its history. */
export const worthSaying = (b: Item['because']): b is Because => !!b && b.by !== 'you' && !((b.by === 'member' || b.by === 'token') && / added this$/.test(b.title));
/** Under a line of the history: "Tom, 5 min ago. Rain from 17:00." */
export function entrySaid(e: Entry, zone: string, now: number): string { const when = ago(e.at, now, zone), who = e.by === 'you' ? 'You' : e.by === 'ask' && e.who !== 'Ask' ? `Ask, approved by ${e.who}` : cap(e.who); return `${who}, ${/^\d\d:/.test(when) ? `at ${when}` : when === 'Just now' || when === 'Yesterday' ? when.toLowerCase() : when}. ${ended(e.why ?? '')}`.trim(); }
