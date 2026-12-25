// The words and small workings for whoever runs InFlite: who's here and how they'd get back in, and how it stands with the older one. Pure.
import type { AnswerOf, FirstLook, Part, PersonRow } from '@inflite/contract';
import { cap, count, dateName, dayAt, daysFrom, listOf, sameName, timeAt, weekdayName } from './words.ts';

export type { FirstLook, PersonRow };
export type Letter = AnswerOf<'letter.list'>['letters'][number];
export type Everyone = AnswerOf<'people.all'>;
export type Invited = Everyone['invites'][number];
export type Helped = AnswerOf<'people.help'>;
type Moves = AnswerOf<'people.move'>['moves'];
export interface Clock { now: number; zone: string }
const DAY = 864e5;

/* ---- when ---- */
/** "today", "yesterday", "on Tuesday" within a week either way, "on 3 March". The rest of the sentence says which way. */
export function onDay(at: string | number, { now, zone }: Clock): string {
  const day = dayAt(zone, at), today = dayAt(zone, now), n = daysFrom(today, day); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : Math.abs(n) < 7 ? `on ${weekdayName(day)}` : `on ${dateName(day, today)}`;
}
/** "on Friday at 14:02" */
export const onDayAt = (at: string | number, c: Clock) => `${onDay(at, c)} at ${timeAt(c.zone, at)}`;
/** Always by its date, for what's a long way off or has to be written down: "28 March" */
export const dated = (at: string | number, { now, zone }: Clock) => dateName(dayAt(zone, at), dayAt(zone, now));

/* ---- everyone ---- */
/** Which of those with one name this is: by their address, or by when they came. Someone who was only brought here hasn't joined. */
export const whichSaid = (p: PersonRow, c: Clock) => p.email ?? `${p.state === 'waiting' ? 'Brought' : 'Joined'} ${onDay(p.made, c)}`;
/** The line under someone's name. `alike`: someone else here has the same one, so it says first which this is. */
export function personSaid(p: PersonRow, c: Clock, o: { mine?: boolean; alike?: boolean } = {}): string {
  const which = o.alike ? whichSaid(p, c) : '', guest = p.role === 'guest' ? 'Guest' : '';
  const how = o.mine ? 'This is you' : p.state === 'leaving' && p.leaves ? `Leaving ${onDay(p.leaves, c)}` : p.state === 'waiting' ? 'Hasn’t come across yet' : [p.used ? `Here ${onDay(p.used, c)}` : 'Hasn’t been here yet', p.devices ? count(p.devices, 'device') : ''].filter(Boolean).join('. ');
  return [which, guest, how].filter(Boolean).join('. ');
}
/** Those who go by one name, by the way names are matched here. */
export function alikeOf(all: PersonRow[]): Set<string> { const names = all.map((p) => sameName(p.name)); return new Set(all.filter((_, i) => names.indexOf(names[i]!) !== names.lastIndexOf(names[i]!)).map((p) => p.account)); }
/** For its row in Settings: "4 people, 1 invited" */
export const peopleSaid = ({ people, invites }: Pick<Everyone, 'people' | 'invites'>) => `${people.length === 1 ? 'Only you' : count(people.length, 'person', 'people')}${invites.length ? `, ${invites.length} invited` : ''}`;
/** Each way back in they have. A code to their address is only for someone with none of the others, so it's only said then. */
export function waysOf({ back }: Pick<PersonRow, 'back'>): string[] {
  const own = [back.passkeys === 1 ? 'a passkey' : back.passkeys ? `${back.passkeys} passkeys` : '', back.recovery ? 'a recovery key' : '', back.trusted ? `${count(back.trusted, 'person', 'people')} they trust` : ''].filter(Boolean);
  return own.length ? own : back.email ? ['a code to their email address'] : [];
}
export const waysSaid = (p: PersonRow) => { const all = waysOf(p); return all.length ? `${cap(listOf(all))}.` : p.state === 'waiting' ? 'None but the older InFlite.' : 'None yet.'; };

export interface Need { key: string; title: string; detail: string; /** where it's dealt with; without one, it's the messages lower down */ href?: string }
export const personAt = (account: string) => `/settings/people?person=${encodeURIComponent(account)}`;
/** What needs whoever runs InFlite. Someone who's leaving, and someone who was only ever brought across and can come in, need nothing. */
export function needsOf(all: PersonRow[], letters: Letter[], mine: string, c: Clock): Need[] {
  const needs = all.flatMap((p): Need[] => {
    const me = p.account === mine, href = me ? '/settings/recovery' : personAt(p.account); if (p.state === 'leaving') return [];
    if (!waysOf(p).length) return [{ key: `ways ${p.account}`, href, ...(me ? { title: 'You have no way back in', detail: 'If you lose this device, nobody can let you in.' } : p.state === 'waiting' ? { title: `${p.name} has no way in but the older InFlite`, detail: 'Once that’s stopped, they’d need a link from you.' } : { title: `${p.name} has no way back in`, detail: p.role === 'owner' ? 'They run InFlite too, so only they can add one, in Settings, under Ways back in.' : 'If they’re signed out, they’d need your help.' }) }];
    return !me && p.state === 'here' && c.now - Date.parse(p.used ?? p.made) > 365 * DAY ? [{ key: `long ${p.account}`, href, title: `${p.name} hasn’t been for a year`, detail: p.used ? `Last here ${onDay(p.used, c)}` : `Joined ${onDay(p.made, c)}, and hasn’t been since` }] : [];
  }), unread = letters.filter((l) => !l.read);
  return unread.length ? [{ key: 'letters', title: count(unread.length, 'message'), detail: unread.length === 1 ? `From ${unread[0]!.name}, on the contact page` : 'From the contact page' }, ...needs] : needs;
}
/** "Asked by Maya. Runs out on 9 March" */
export const inviteSaid = (i: Invited, mine: string, c: Clock) => `${i.role === 'guest' ? 'As a guest, asked' : 'Asked'} by ${i.by.account === mine ? 'you' : i.by.name}. Runs out ${onDay(i.expires, c)}`;

/* ---- a way back in ---- */
/** Whether they've been here in the last week, as far as a day can say. */
const lately = (p: PersonRow, c: Clock) => !!p.used && daysFrom(dayAt(c.zone, p.used), dayAt(c.zone, c.now)) < 7;
/** What'll happen, before anything's made. What did happen is what the answer says: `helpedSaid`. */
export function helpSaid(p: PersonRow, c: Clock): { act: string; doing: string; says: string[] } {
  const was = lately(p, c) ? `${p.name} was here ${onDay(p.used!, c)}, so it starts working ${onDayAt(c.now + DAY, c)}` : '';
  if (p.back.email && p.email) return { act: 'Email it', doing: 'Emailing it', says: [`We’ll email a link to ${p.email}. It lets them in once. You won’t see it.`, ...(was ? [`${was}. They’re told now, so that they can stop it.`] : [])] };
  const when = was || (p.state === 'waiting' ? 'If nothing of theirs has come across yet, it works at once, for an hour. If something has, it starts working in three days' : 'It starts working in three days');
  return { act: 'Make a link', doing: 'Making it', says: [`They have no address we know is theirs, so you’ll get a link to give them. ${when}, and they’re told now, everywhere we can reach them, so that they can stop it.`, `Whoever has it gets in as ${p.name} and can read what isn’t sealed: give it to nobody else, and don’t open it yourself.`] };
}
/** How far word got. Once it's been emailed to them, their address is one of those told. Otherwise which of them it was isn't known. */
function toldSaid({ sent, told }: Helped, p: PersonRow): string {
  const devices = sent ? told - 1 : told;
  if (sent) return devices > 0 ? `${count(devices, 'device')} and their address have been told.` : 'Their address has been told. They have no device here to tell.';
  if (!told) return `Nobody could be told. ${p.email ? 'They have no device here, and the email to their address couldn’t be sent.' : 'They’ve no device or address here.'}`;
  return p.email ? `${told === 1 ? 'One of their devices or addresses has' : `${told} of their devices and addresses have`} been told.` : `${count(told, 'device')} ${told === 1 ? 'has' : 'have'} been told.`;
}
/** What came of it: when it works, how far word got, and whether that was nowhere, which is worth saying louder. */
export function helpedSaid(r: Helped, p: PersonRow, c: Clock): { when: string; told: string; nobody: boolean } {
  const held = Date.parse(r.ready) > c.now + 60e3, over = onDayAt(r.expires, c);
  return { when: held ? `Starts working ${onDayAt(r.ready, c)}. Runs out ${over}.` : `Works now, once. Runs out ${over}.`, told: toldSaid(r, p), nobody: r.told === 0 };
}

/* ---- the rest of what can be done to someone ---- */
export const ROLES = { member: 'A member can connect their own calendars and mail, make spaces and invite others. They only see what’s shared with them.', guest: 'A guest sees what’s shared with them. They can’t invite anyone, make spaces or connect anything.' } as const;
/** Where they'd be signed out: "On 2 devices and 1 app". Nothing when it's nowhere. */
export const onSaid = (p: Pick<PersonRow, 'devices' | 'apps'>): string => p.devices || p.apps ? `On ${listOf([...(p.devices ? [count(p.devices, 'device')] : []), ...(p.apps ? [count(p.apps, 'app')] : [])])}` : '';
/** How someone who's just been signed out gets in again. */
export function endSaid(p: PersonRow): string {
  const { back } = p, own = waysOf(p), then = back.passkeys ? `They can sign in again with their ${back.passkeys === 1 ? 'passkey' : 'passkeys'}.` : own.length ? `They have no passkey, so to get in again they’d use ${listOf(own, 'or')}.` : 'They have no way back in by themselves, so they’d need a link from you.';
  return `${onSaid(p) ? `${onSaid(p)}. ` : ''}${then}`;
}
/** What keeping someone who's going does. Someone who never came isn't told: they don't know there's an account here. */
export const keepSaid = (p: PersonRow): string[] => p.used ? ['Their account stays, with everything in it, and they’re told.', 'If they asked for it to go themselves, talk to them first.'] : ['Their account stays, with everything in it. They’ve never come here, so they aren’t told.', 'It may be going because they deleted theirs in the older InFlite. If so, ask them first.'];
const LEAVING = 14 * DAY;
export function removeSaid(p: PersonRow, c: Clock): string[] {
  if (p.state === 'waiting') return [`${p.name} has never come here, so this goes at once, with everything that was brought across. They aren’t told.`, 'What they’d said to friends there stays in those friends’ chats. Nothing in the older InFlite is deleted, and they can be brought again.'];
  const on = dated(c.now + LEAVING, c), hear = p.back.email ? 'They’ll be emailed' : p.devices ? 'They’re told on their devices' : 'They’ve no device here and no address we know is theirs, so tell them yourself';
  return [`${p.name}’s account will be deleted on ${on}, with everything in it. Things they shared stay with the people they shared them with.`, p.back.email || p.devices ? `${hear}, and you can change your mind until then.` : `${hear}. You can change your mind until then.`];
}

/* ---- the older InFlite ---- */
const NAMES: Record<Part, string> = { people: 'People', calendar: 'Calendar', notes: 'Notes', reminders: 'Reminders', rules: 'Rules', weather: 'Weather', files: 'Files', photo: 'Photos', markets: 'Markets', fitness: 'Fitness', routes: 'Routes', astra: 'Astra', chat: 'Chat', mail: 'Mail' };
/** What's to be done about something that isn't anybody's part, by the name it has. One nobody here knows is still shown, in its own words. */
const HOW: Record<string, string> = {
  looked: 'They’re looked for with a command, and not from here: node tools/older/accounts.mjs live. Going live, in InFlite’s own documents, says how.', owed: 'InFlite goes on sending them by itself.', ways: 'Open them in People, and help them back in.',
  'signed-in': 'Ask them to make a passkey, in Settings, under Ways back in.', moves: 'That finishes by itself.', connections: 'Each ends as that part of theirs is brought across.', devices: 'They’re sent when InFlite’s next opened there.', 'new-mail': 'Its address has to come to this one first.', 'mail-aside': 'InFlite goes on trying. What isn’t wanted can be deleted there.', first: 'Look again in a minute.',
};
export interface Leaning { key: string; title: string; detail?: string; /** what to do about it, when it's nobody's part */ how?: string; /** whose part it is. Null: their names couldn't be had */ who?: { account: string; name: string }[] | null }
const ended = (s: string) => /[.!?]$/.test(s) ? s : `${s}.`;
const ABOVE = ['to-bring', 'older'];
/** What's left, each with its sentence as it was said. Those still to be brought, and what's still to be copied for them, have a block of their own above. */
export const leftOf = (l: Pick<FirstLook, 'left'>): Leaning[] => l.left.filter((x) => !ABOVE.includes(x.part)).map(({ part, say, who }) => {
  if (!Object.hasOwn(NAMES, part)) return { key: part, title: say.replace(/\.$/, ''), how: Object.hasOwn(HOW, part) ? HOW[part] : part.startsWith('silent-') ? 'Look again in a minute.' : undefined };
  const name = NAMES[part as Part], rest = say.startsWith(`${name}: `) ? say.slice(name.length + 2) : say; return { key: part, title: name, detail: cap(rest).replace(/\.$/, ''), who: who ?? null };
});
/** The parts nobody has left there. What isn't known counts as left, so it's never among these; and with people not looked for, or not brought yet, no part's done. */
export const doneOf = (l: Pick<FirstLook, 'left'>): string[] => l.left.some((x) => ['first', 'looked', 'to-bring'].includes(x.part)) ? [] : (Object.keys(NAMES) as Part[]).filter((p) => !l.left.some((x) => x.part === p)).map((p) => NAMES[p]);

const WHY: Record<string, (n: number) => string> = {
  going: (n) => n === 1 ? 'they’re deleting their account there' : 'they’re deleting their accounts there', busy: () => 'the older InFlite didn’t answer about them. Try again later', refused: () => 'something went wrong here. Try again, and look at How InFlite is running if it happens again',
  gone: () => 'the older InFlite says there’s nobody by that name now. InFlite looks once more tonight',
};
/** "1 couldn’t be: they’re deleting their account there." */
export const stuckSaid = (stuck: FirstLook['waiting']['stuck']): string[] => stuck.filter((s) => s.n > 0).map(({ why, n }) => `${n} couldn’t be${Object.hasOwn(WHY, why) ? `: ${WHY[why]!(n)}` : ''}.`);
/** What there is to bring, and what bringing it means. Null when there's nobody. */
export function bringSaid(l: FirstLook): string | null {
  const n = l.waiting.found, older = l.left.find((x) => x.part === 'older'); if (!n && !older) return null;
  const also = older ? ended(older.say) : ''; return n ? `${n === 1 ? '1 person is' : `${n} people are`} only in the older InFlite. This makes ${n === 1 ? 'them' : 'them all'} ready here. They aren’t sent anything, but the older InFlite will show ${n === 1 ? 'them' : 'each of them'} a sign-in by InFlite 2.${also ? ` ${also}` : ''}` : `${also} This copies them here, still locked. Nothing there changes.`;
}
export const broughtSaid = (n: number): string => n ? `${n} brought. They can come in whenever they like, even after the older InFlite has gone.` : 'Nobody new was brought.';

const MOVES: Record<string, string> = { diary: 'the diary', files: 'files', photo: 'their photo', weather: 'weather', money: 'money', mail: 'mail', fitness: 'Fitness', astra: 'Astra', chat: 'Chat' };
/** The area each part moves with, where that has another name. */
const AREA: Partial<Record<Part, string>> = { people: 'diary', calendar: 'diary', notes: 'diary', reminders: 'diary', rules: 'diary', markets: 'money', routes: 'fitness' };
/** What came of bringing someone's things. Each part is on its way for a while, so this is where they've got to. `part`: the one it was asked for from.
 *  One that isn't being moved here yet isn't in the answer at all, and that mustn't be taken for its being here. */
export function movesSaid(moves: Moves, part?: string): string {
  const own = part && Object.hasOwn(NAMES, part) ? part as Part : undefined, not = own && !moves.some((m) => m.id === (AREA[own] ?? own)) ? `${NAMES[own]} can’t be brought here yet.` : '';
  const in_ = (...s: Moves[number]['state'][]) => moves.filter((m) => s.includes(m.state)).map((m) => MOVES[m.id] ?? m.id), is = (all: string[], one: string, many: string) => all.length ? `${cap(listOf(all))} ${all.length > 1 || all[0] === 'files' ? many : one}` : '';
  const here = in_('moved'); if (!not && here.length === moves.length) return 'It’s all here now.';
  return [not, is(in_('moving', 'offered'), 'is on its way.', 'are on their way.'), is(here, 'is here.', 'are here.'), is(in_('waiting'), 'waits for something only they can do.', 'wait for something only they can do.'), is(in_('stuck', 'returning'), 'couldn’t be moved just now.', 'couldn’t be moved just now.')].filter(Boolean).join(' ');
}
/** Where InFlite is. `quiet` is only known once the address has moved, and never while live can't say: then nor is this. */
export const addressSaid = (l: FirstLook): { title: string; detail: string } => !l.quiet && l.left.some((x) => ['silent-live', 'first'].includes(x.part)) ? { title: 'Where InFlite is couldn’t be looked up', detail: 'Look again in a minute.' } : l.quiet ? { title: 'InFlite is at inflite.ai', detail: l.left.length ? 'The older one is only used for what’s left above.' : 'Nothing here needs the older one now.' }
  : l.move ? { title: 'InFlite can move to inflite.ai', detail: 'Nothing here stops it. It’s moved with a command, and not from here.' } : { title: 'InFlite can’t move to inflite.ai yet', detail: 'Something above is still only there.' };
/** Why it can't be stopped yet. Null when it can. */
export function whyNotYet(l: FirstLook, c: Clock): string | null {
  if (l.can) return null; const n = l.left.length; if (n) return `Not yet. ${n === 1 ? 'There’s 1 thing' : `There are ${n} things`} left to do above.`;
  return !l.quiet ? 'Not yet. InFlite has to move to inflite.ai first.' : Date.parse(l.quiet) > c.now ? `Not yet. It’s worth waiting until ${dated(l.quiet, c)}, so that a month has gone by with nothing arriving from there.` : 'Not yet. Look again in a minute.';
}
export const asleepSaid = (n: number) => `${n === 1 ? '1 device once had something to send there, and hasn’t' : `${n} devices once had something to send there, and haven’t`} been heard from for sixty days. ${n === 1 ? 'It stops' : 'They stop'} nothing.`;
/** "Files: 1 person left some behind." */
export const behindSaid = (all: NonNullable<FirstLook['behind']>) => `${all.map(({ part, n }) => `${Object.hasOwn(NAMES, part) ? NAMES[part as Part] : cap(part)}: ${count(n, 'person', 'people')} left some behind.`).join(' ')} They chose to, and it stops nothing.`;

/** Asks for everyone to be brought, ten at a time, until there's nobody left to try. It waits when it's told to, and stops by itself if asking again gets
 *  nowhere, or once `on` says nobody's looking. `ask` gives what came of one go, or how many seconds to wait first. */
export async function bringAll(ask: () => Promise<{ brought: number; left: number } | { wait: number }>, o: { told: (brought: number, waiting: boolean) => void; on: () => boolean; rest: (seconds: number) => Promise<void> }): Promise<number> {
  let brought = 0, least = Infinity, stuck = 0;
  while (o.on()) {
    const r = await ask(); if ('wait' in r) { o.told(brought, true); await o.rest(r.wait); continue; }
    brought += r.brought; o.told(brought, false); stuck = r.left < least ? 0 : stuck + 1; least = Math.min(least, r.left); if (!r.left || stuck > 2) break;
  }
  return brought;
}
/** Where an answer to a message goes: whatever was typed as an address, and nothing else it might have tried to add. Null when it isn't one. */
export const answerTo = (l: Letter): string | null => /^[^\s@,;<>"]+@[^\s@,;<>"]+$/.test(l.email) ? `mailto:${encodeURIComponent(l.email).replace('%40', '@')}?subject=${encodeURIComponent('Your message to InFlite')}` : null;
