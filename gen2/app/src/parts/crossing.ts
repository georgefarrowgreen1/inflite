// Bringing mail across from the older InFlite, in words: where it's got to, what's to be done next and who by. Pure. The
// mail itself says how it stands (`mail.crossing`), and the machine every move uses says what's been asked for (`moves.list`).
import type { AnswerOf } from '@inflite/contract';
import type { Step } from '@inflite/ui';
import { count, dateName, dayAt, daysFrom, sizeName, timeAt, weekdayName } from './words.ts';

export type Crossing = AnswerOf<'mail.crossing'>;
export type Move = AnswerOf<'moves.list'>['moves'][number];
/** What can be pressed: a step of the move, or going back. */
export type Press = 'copy' | 'switch' | 'again' | 'spare' | 'back';
export type Stage = 'offered' | 'copying' | 'stopped' | 'looking' | 'ready' | 'differs' | 'switching' | 'here' | 'returning' | 'returned';

/** Where it's got to. What's pressed is only written down, and done a moment later, so until then it's the move that knows: `pressed` is what this device asked for last. */
export function stageOf(c: Crossing, m?: Move, pressed?: Press | null): Stage {
  const going = m?.state === 'moving';
  switch (c.state) {
    case 'none': case 'copying': return m?.state === 'stuck' ? 'stopped' : c.state === 'copying' || going ? 'copying' : 'offered';
    case 'copied': return m?.state === 'returning' ? 'returning' : !c.same ? 'differs' : !going ? 'ready' : pressed === 'switch' ? 'switching' : 'looking';
    case 'switching': return 'switching';
    case 'on': return m?.state === 'returning' ? 'returning' : 'here';
    case 'going back': return 'returning';
    // (gone back before it was ever switched, it's only that there's no copy)
    case 'back': return going ? 'copying' : c.switched ? 'returned' : 'offered';
  }
}
/** Nothing's left to do: mail comes straight here, Day has caught up, and nothing there still tells anyone. */
export const finished = (c: Crossing) => c.state === 'on' && !!c.direct && c.told && !c.loud;
/** Something's happening by itself, so it's worth looking again soon. */
export const underWay = (s: Stage, c: Crossing, m?: Move, pressed?: Press | null) => s === 'copying' || s === 'looking' || s === 'switching' || s === 'returning' || s === 'differs' && m?.state === 'moving' || s === 'here' && (!c.told || pressed === 'spare' && c.loud > 0);

const day = (at: string, zone: string, now: number) => dateName(dayAt(zone, at), dayAt(zone, now)), n = (x: number) => x.toLocaleString('en-GB');
/** "14:32 on Tuesday", "14:32 today", "3 March" */
export function sinceSaid(at: string, zone: string, now: number): string { const d = dayAt(zone, at), days = daysFrom(d, dayAt(zone, now)); return days > 6 ? day(at, zone, now) : `${timeAt(zone, at)} ${days < 1 ? 'today' : days === 1 ? 'yesterday' : `on ${weekdayName(d)}`}`; }
/** How long it is since any came by the old way: that's how to know the rule in Cloudflare is right. */
export function oldSaid(c: Pick<Crossing, 'old'>, zone: string, now: number): string { if (!c.old) return 'Nothing has come by the old way since the switch.'; const days = daysFrom(dayAt(zone, c.old), dayAt(zone, now)); return days < 1 ? `One came by the old way at ${timeAt(zone, c.old)}, and InFlite fetched it.` : `Nothing has come by the old way for ${count(days, 'day')}.`; }
export const loudSaid = (loud: number) => `The older InFlite still notifies ${count(loud, 'device')}`;

/** Of what couldn't be brought, when all the rest could. */
const ASIDE = (n: number) => `${n === 1 ? 'It couldn’t be brought here, so it stays' : 'They couldn’t be brought here, so they stay'} in the older InFlite. InFlite goes on trying.`;
/** The same once it has moved, over a list of them. */
export const asideSaid = (c: Pick<Crossing, 'state' | 'stuck'>) => c.state === 'on' && c.stuck.length ? ASIDE(c.stuck.length) : null;
/** What's said first, and under it. */
export function wordsOf(s: Stage, c: Crossing, zone: string, now: number): { title: string; says: string[] } {
  const all = c.counts[0];
  switch (s) {
    case 'offered': return { title: 'Bring your mail here', says: ['Your mail at inflite.ai is still kept in the older InFlite, and shown here. Copying it changes nothing there or here.'] };
    case 'copying': return { title: 'Copying your mail', says: ['You can close this page. It carries on by itself.'] };
    case 'stopped': return { title: 'Copying has stopped', says: ['Nothing has changed there or here.'] };
    case 'looking': return { title: 'Looking at both sides again', says: ['It takes a moment.'] };
    case 'ready': return { title: c.stuck.length ? `Everything matches but ${count(c.stuck.length, 'message')}` : 'Everything matches', says: [...c.stuck.length ? [ASIDE(c.stuck.length)] : [], 'Switch when you’re ready: this InFlite will show its own copy.'] };
    case 'differs': return { title: 'These don’t match yet', says: ['So it can’t be switched. Nothing has changed there or here.', ...c.waiting ? ['InFlite is trying again by itself.'] : []] };
    case 'switching': return { title: 'Switching', says: ['It takes a moment.'] };
    case 'here': return finished(c) ? { title: `Moved on ${day(c.switched ?? c.direct!, zone, now)}`, says: ['The older InFlite keeps its copy as it was.'] } : !c.direct ? { title: 'New mail still arrives at the older InFlite', says: [c.old ? 'This InFlite has your mail, and fetches what comes there, a minute or so later.' : 'This InFlite has your mail, and fetches what comes there, a minute or so later. Nothing has come either way since the switch.'] }
      : c.loud ? { title: loudSaid(c.loud), says: ['Your mail is here, and comes straight here.'] } : { title: 'Your calendar is still catching up', says: ['Your mail is here, and comes straight here.'] };
    case 'returning': return { title: 'Going back to the older InFlite', says: [`Taking what’s new back to the older InFlite${all?.here ? `: ${n(all.there)} of ${n(all.here)}` : ''}.`, 'You can close this page. It carries on by itself.'] };
    case 'returned': return { title: 'The older InFlite has your mail again', says: all?.here ? [!all.there ? 'It hasn’t read in what came since yet.' : `It has ${all.there < all.here ? `${n(all.there)} of the ${n(all.here)}` : all.here === 1 ? 'the one' : `all ${n(all.here)}`} that came or went since.`] : [] };
  }
}
/** The same in a word or two, for a row in Settings. */
export function crossingShort(c: Crossing, m: Move | undefined, zone: string, now: number): string {
  const s = stageOf(c, m); return s === 'here' ? c.direct && !c.loud && !c.told ? 'Your calendar is still catching up' : wordsOf(s, c, zone, now).title : { offered: 'Ready to move', copying: 'Copying your mail', stopped: 'Needs a look', looking: 'Copying your mail', ready: 'Ready to switch', differs: 'Needs a look', switching: 'Switching', returning: 'Going back', returned: 'Kept in the older InFlite' }[s];
}

/** All there is to do, and how each part of it stands. None once it's finished with, or on its way back. */
export function stepsOf(s: Stage, c: Crossing, m?: Move): Step[] {
  if (s === 'returning' || s === 'returned' || s === 'here' && finished(c)) return [];
  const at = { offered: 0, copying: 0, stopped: 0, looking: 1, differs: 1, ready: 2, switching: 2, here: 3 }[s], state = (i: number, now: Step['state']): Step['state'] => i < at ? 'done' : i === at ? now : undefined;
  return [
    { id: 'copy', title: 'Copy it here', state: state(0, s === 'offered' ? undefined : s === 'stopped' ? 'stuck' : 'now') },
    { id: 'match', title: 'Count both sides, and compare them', state: state(1, s === 'differs' && m?.state !== 'moving' ? 'stuck' : 'now') },
    { id: 'switch', title: 'Switch to this InFlite', state: state(2, s === 'ready' ? undefined : 'now') },
    { id: 'rule', title: 'Have new mail come straight here', state: s === 'here' ? c.direct ? 'done' : 'stuck' : undefined },
    { id: 'quiet', title: 'Be told once, not twice', state: s === 'here' ? c.loud ? 'stuck' : 'done' : undefined },
    { id: 'day', title: 'Bring your calendar into line', state: s === 'here' ? c.told ? 'done' : 'now' : undefined }];
}
/** The numbers, those that differ apart from the rest. (What's in bytes is easier read as a size, unless that would hide what's different.) */
export function numbersOf(c: Crossing): { differ: [string, string][]; alike: [string, string][] } {
  const line = (x: Crossing['counts'][number]): [string, string] => { const what = x.what.replace(/, in bytes$/, ''), as = what !== x.what && x.there === x.here ? sizeName : n; return [as === n ? x.what : what, `${as(x.there)} there, ${as(x.here)} here`]; }; return { differ: c.counts.filter((x) => x.there !== x.here).map(line), alike: c.counts.filter((x) => x.there === x.here).map(line) };
}
/** After going back, those the older one hasn't read in, and why as far as it's known. */
export const unread = (c: Pick<Crossing, 'stuck'>) => c.stuck.map((x) => ({ what: x.what, why: x.why === 'being read' ? 'It’s still being read there.' : x.why === 'not read' ? 'It wasn’t read in there.' : x.why }));
/** What's stopping it, when mail or the move has said: what's stuck is a list of its own, so it isn't said twice. (Once it has moved, the move's note is only what mail said then, and mail has the last word.) */
export function troubleOf(c: Crossing, m?: Move): string | null { const note = m?.state === 'moved' ? undefined : m?.parts[0]?.note; return c.problem ?? (note && !c.stuck.some((x) => note.startsWith(x.what)) ? note : null); }
