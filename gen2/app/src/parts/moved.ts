// Moving here from the older InFlite, in words: one place for every area's. Nothing here reads anything, so it's tested without a
// browser. The page is screens/settings/moved.tsx. An area that's new is one more in WORDS, and nothing else; what live says of a
// part itself (its `note`) is shown as it's written.
import { chatDays } from '@inflite/client';
import type { AnswerOf, MoveId } from '@inflite/contract';
import type { Step } from '@inflite/ui';
import { MONEY, buysAsked, keptFor } from './moved-money.ts';
import type { Brought } from '../chat/bring.ts';
import { DAY, LOCALE, count, dateName, dayAt } from './words.ts';

export type Move = AnswerOf<'moves.list'>['moves'][number]; export type Part = Move['parts'][number];

/* ---- each area's own ---- */
export interface Words {
  /** as in "Moving your diary here" */ name: string;
  /** over it before it's begun, and under that */ title: string; says: string[]; happens: string[]; /** whatever live adds comes after these */ stays?: string[]; go: string;
  /** copied first, and used once they say so: over it when it's ready, and what they press */ ready?: string; use?: string;
  /** over it while it's going, and on the way back, where "Moving your diary here" isn't what happens */ during?: string; undoing?: string;
  /** over what live adds once it's begun, where that isn't only what stays there */ heads?: string;
  /** over it once it's here, and at its foot */ here: string; kept: string[]; /** over it instead, while something of it isn't */ apart?: string;
  /** in the sheet that asks about going back */ back: string[];
  /** a part that's checked one by one, not only counted */ checked?: string; /** there's nothing to count */ uncounted?: true; /** what's stuck may be left out */ without?: true; /** what has to be moved before it, by name */ first?: string;
}
const NOTHING = 'Nothing in the older InFlite is deleted', AGAIN = 'You can move again later.';
const WORDS: Partial<Record<MoveId, Words>> = {
  diary: { name: 'your diary', title: 'Move your diary here', says: ['Your calendar, notes, people and reminders show here, but they’re still kept in the older InFlite. Moving them makes this their home.'], happens: ['Everything is counted on both sides first', NOTHING, 'You can go back'], go: 'Move my diary',
    here: 'Your diary lives here now', kept: ['The older InFlite keeps its copy as it was that day. Changes you make here don’t go back to it.'],
    back: ['Your diary will be kept in the older InFlite again. What you’ve changed here since is sent there first.', 'A few things it can’t hold, like events that repeat, stay only here. Changes will say if any did.'] },
  files: { name: 'your files', title: 'Move your files here', says: ['What you keep in Files is still in the older InFlite. It’s copied here, and each file is checked against the original before you see it.', 'If there’s more of it than you have room for here, it all still comes. You can’t add more until you’ve cleared some.'], happens: ['Folders and earlier versions come too', NOTHING, 'You can go back'], stays: ['What’s in its Trash. Put anything you want back there first.'], go: 'Move my files',
    here: 'Your files live here now', kept: ['Files you add here aren’t in the older InFlite.'], back: ['What came across goes to the Bin, unless you’ve changed it here. The older InFlite still has it all.', AGAIN], checked: 'files', without: true },
  fitness: { name: 'your training', title: 'Bring your training here', says: ['Your activities, their files, your plan and your numbers are still kept in the older InFlite. They’re copied here, and each one is checked against the original.'], happens: ['Nothing changes until all of it is here and you say so', 'Your numbers, workouts, goals and nights come too', NOTHING, 'You can go back'],
    stays: ['Garmin and Strava, if you have them there. Your rides go on coming here through it.', 'Nights from more than 60 days ago. Garmin gives six months of them again.', 'Clubs, posts, and rides with others that are over.'], go: 'Bring it here', heads: 'Worth knowing', ready: 'Your training is here, and ready', use: 'Use Fitness here',
    here: 'Your training lives here now', kept: ['What you change here doesn’t go back to the older InFlite. A ride it’s given still comes here.'], back: ['Your training will be kept in the older InFlite again.', 'What you’ve recorded or added here since isn’t there. It stays in your diary, and you can download it.', 'A ride that’s in both takes the name it has there, even if you’ve renamed it here.', AGAIN], checked: 'activities', without: true },
  photo: { name: 'your photo', title: 'Keep one photo in both', says: ['A photo you change in either InFlite changes in the other.'], happens: ['If you have one in each, the newer one is kept', 'You can go back'], go: 'Keep one photo', during: 'Making your photo the same in both', undoing: 'Keeping your photos apart',
    here: 'You have one photo in both', apart: 'Your photo isn’t the same in both', kept: ['A photo you change in either InFlite changes in the other.'], back: ['Each InFlite keeps the photo it has now. After that, changing one doesn’t change the other.', 'You can do this again later.'], uncounted: true },
  weather: { name: 'your places', title: 'Move your places here', says: ['The places you follow in Weather show here, but they’re still kept in the older InFlite. Moving them makes this their home.'], happens: ['Your units and favourite outings come too, unless you’ve chosen them here', NOTHING, 'You can go back'], stays: ['Its rain notices and warnings. You can bring those from Weather once your places are here.'], go: 'Move my places',
    here: 'Your places live here now', kept: ['A place you add in the older InFlite still comes here. What you change here doesn’t go back to it.'], back: ['The older InFlite looks after your places again, and sends its own rain notices and warnings if you’d brought those here.', `What came across stays here too. ${AGAIN}`] },
  money: MONEY,
  mail: { name: 'your mail', title: 'Bring your mail here', says: ['Your mail at inflite.ai is still kept in the older InFlite, and shown here. Copying it changes nothing there or here.'], happens: ['Everything is counted on both sides first', NOTHING, 'You can go back'], go: 'Copy my mail',
    here: 'Your mail lives here now', kept: ['The older InFlite keeps its copy as it was.'], back: ['Everything that’s come or been sent since goes there too. Half-written drafts stay here.', AGAIN] },
  // (how these stand is chatOf's, below: they come by themselves, and everyone's change over at once)
  chat: { name: 'your chats', title: 'Bring your chats here', says: ['Your messages are copied here from the older Chat as they are, still sealed, so only you can read them. Until everyone’s chats move, you go on talking there.'], happens: [NOTHING, `Each message still goes ${chatDays} days after it was sent`, 'Everyone’s chats move at the same moment, when whoever runs InFlite says so'], go: 'Bring my chats', here: 'Chats are here', kept: [],
    back: [`Everyone goes back. What’s been said here can still be read until it’s ${chatDays} days old, and each person’s own messages are put in the older Chat when they next open InFlite.`] },
  astra: { name: 'Astra', title: 'Move Astra here', says: ['Your garage and best times are still kept in the older InFlite. Moving them makes this their home, and Astra opens here.'], happens: ['Your garage, a road of your own and your best times are counted on both sides first', 'Your career, and a ride you’ve paused, come from each device when you next open Astra on it', 'Your times are only yours here, until you share them', NOTHING, 'You can go back'], stays: ['Events, and the cafés clubs chose. Make or choose them again here.'], go: 'Move Astra',
    here: 'Astra lives here now', kept: ['Your garage stays the same in both, so Astra for Mac still has it.', 'A faster time from Astra for Mac comes here within a day.'], back: ['Astra opens as it was in the older InFlite, with the garage you have now.', 'What your career has gained here stays here, and so do your times. They’re back when you move again.', 'Finish or save a ride you’ve paused first.'], checked: 'times', first: 'Fitness', without: true },
};
/** One that nothing's been written for yet still says what's true of them all. */
const plain = (id: MoveId): Words => ({ name: `your ${id}`, title: `Move your ${id} here`, says: ['It’s still kept in the older InFlite. Moving it makes this its home.'], happens: [NOTHING, 'You can go back'], go: 'Move it here', here: `Your ${id} is here now`, kept: ['Changes you make here don’t go back to the older InFlite.'], back: ['It will be kept in the older InFlite again.', AGAIN] });
export const wordsOf = (id: MoveId): Words => WORDS[id] ?? plain(id);
/** `must`: it has to come (services/live/src/moves/must.ts), so there's no saying so, and no going back. */
export const wordsFor = (id: MoveId, must: boolean): Words => { const w = wordsOf(id); return must ? { ...w, says: ['It comes here by itself.', ...id === 'chat' ? w.says : []], happens: w.happens.flatMap((x) => x === 'You can go back' ? [] : [SAID_SO[x] ?? x]) } : w; };
const SAID_SO: Record<string, string> = { 'Nothing changes until all of it is here and you say so': 'Nothing changes until all of it is here', 'Everyone’s chats move at the same moment, when whoever runs InFlite says so': 'Everyone’s chats move together, by themselves, once they’re all here' };

/** What live says when their sign-in there has ended (SIGN_IN, in services/live/src/moving.ts). It's one thing to do, however many wait for it. */
export const SIGN_IN = 'Sign in to the older InFlite once to carry on.', KEEPS = 'InFlite can’t get into your older account just now. It keeps trying, and there’s nothing for you to do.';
/** The same list, asking them for nothing they can't do from here. `site`: there's somewhere to sign in to the older one (./coming-in.ts, olderSite). `came`: they came from there, and it isn't that their account there was only made for them. */
export const plainly = <L extends Pick<AnswerOf<'moves.list'>, 'moves' | 'must'>>(l: L, site: boolean, came = true): L => site && (came || !l.must?.sign) ? l : { ...l, ...l.must ? { must: { ...l.must, sign: undefined } } : {}, moves: site ? l.moves : l.moves.map((m) => m.parts.some((p) => p.note === SIGN_IN) ? { ...m, parts: m.parts.map((p) => p.note === SIGN_IN ? { ...p, note: KEEPS } : p) } : m) };

/* ---- how it stands ---- */
/** Something's theirs to do: nothing more happens there by itself. (That it may be used here now, or that everyone's chats may move, is an offer, and nothing's held up by it.) */
export const needsYou = (m: Move) => m.state === 'stuck' || m.parts.some((p) => p.needs && p.needs !== 'switch' && p.state !== 'offered' && p.state !== 'returning');
/** It has stopped, and it has to come (`must`): InFlite goes on trying by itself, so nothing waits for them, and nothing says that it does. */
export const keepsTrying = (m: Move, must: boolean) => must && m.state === 'stuck' && !m.parts.some((p) => p.needs);
/** Whether it's the move itself that has stopped for them. (A calendar to connect again is asked for once its part is here, and holds nothing up.) */
const held = (m: Move) => needsYou(m) && (m.state === 'stuck' || m.parts.some((p) => p.needs && p.needs !== 'calendars'));
/** What's still kept there of one that has otherwise moved: it went back by itself, or was never begun. Such a one is never said to be here. */
export const restThere = (m: Move) => m.state === 'moved' ? m.parts.filter((p) => p.state === 'offered') : [];
/** For Settings' own row. Null when there's nothing to move, as for most people. `may`: what live says could come now. `must`: what has to, which goes on by itself. */
export function movedSaid(all: Move[], now: number, zone: string, may?: MoveId[], must: MoveId[] = []): string | null {
  if (!all.length) return null; const by = (m: Move) => must.includes(m.id) && (keepsTrying(m, true) || m.state === 'offered' && !waitsFirst(m)), is = (s: Move['state']) => all.some((m) => m.state === s), at = all.flatMap((m) => m.at ? [Date.parse(m.at)] : []), waits = all.some((m) => m.state === 'waiting' && !chatsReady(m) && actOf(m) !== 'switch');
  return all.some((m) => needsYou(m) && !by(m)) ? 'Needs a look' : is('moving') || waits || all.some(by) ? 'Moving' : is('returning') ? 'Going back' : is('offered') || all.some((m) => actOf(m) === 'switch' || restThere(m).length && actIn(m, may)) ? 'Ready to move' : all.some((m) => restThere(m).length) ? 'Part of it has moved' : at.length ? `Moved on ${dateOf(Math.max(...at), now, zone)}` : all.some(chatsReady) ? 'Your chats are ready' : 'Moved';
}
const dateOf = (at: string | number, now: number, zone: string) => dateName(dayAt(zone, at), dayAt(zone, now)), n = (x: number) => x.toLocaleString(LOCALE);
/** What needs them first, as the page opens. `was`: the order they're in already, which they keep, so that nothing moves from under a finger. */
export function inOrder(all: Move[], was?: MoveId[]): MoveId[] { const ids = (was ? all : [...all.filter(needsYou), ...all.filter((m) => !needsYou(m))]).map((m) => m.id); return was ? [...was.filter((id) => ids.includes(id)), ...ids.filter((id) => !was.includes(id))] : ids; }
/** What there is for them to press in one, if it's anything but going back. (Mail waits for them to switch, once it's copied, and its button's the same one. What's used once they say so, as training is, and everyone's chats have a button of their own.) */
export type Act = 'go' | 'again' | 'answer' | 'notify' | 'switch';
export function actOf(m: Move): Act | null { return m.parts.some((p) => p.needs === 'answer') ? 'answer' : m.parts.some((p) => p.needs === 'notify') ? 'notify' : (m.id === 'chat' || !!wordsOf(m.id).use) && m.parts.some((p) => p.needs === 'switch') ? 'switch' : m.state === 'stuck' ? 'again' : m.state === 'offered' || restThere(m).length || m.parts.some((p) => p.needs === 'switch') ? 'go' : null; }
/** The same, where the rest of one that's partly here may not move just now: live says which may, and there's no button it would refuse. */
export const actIn = (m: Move, may?: MoveId[]) => { const act = actOf(m); return act === 'go' && restThere(m).length && !may?.includes(m.id) ? null : act; };
export const goSaid = (m: Move) => restThere(m).length ? 'Move the rest' : wordsOf(m.id).go;
/** Nothing of it would be brought until something else is put right first: that's the thing to press, and there's no starting without it. */
export const waitsFirst = (m: Move) => { const to = m.state === 'offered' ? m.parts : restThere(m); return to.length > 0 && !to.some(comes); };
/** Pressing brings this part: nothing has to be put right about it first. */
export const comes = (p: Part) => p.state === 'offered' && (!p.note || keptFor(p.note));
/** Whose button is the page's one lime one, given them as they're on the page. `taken`: something above them has it. */
export const mainOf = (all: Move[], taken = false, may?: MoveId[]): MoveId | undefined => taken ? undefined : all.find((m) => actIn(m, may))?.id;

/** `keeps`: it has stopped, and keepsTrying. */
export function titleOf(m: Move, keeps = false): string {
  if (m.id === 'chat') return chatTitle(m); const w = wordsOf(m.id); return m.state === 'offered' ? w.title : m.state === 'moved' ? restThere(m).length ? `Part of ${w.name} is still in the older InFlite` : apartOf(m) ?? w.here : m.state === 'returning' ? w.undoing ?? `Taking ${w.name} back` : held(m) && !keeps ? w.during ? `${w.name.charAt(0).toUpperCase()}${w.name.slice(1)} needs a look` : `Moving ${w.name} needs a look` : actOf(m) === 'switch' && w.ready ? w.ready : w.during ?? `Moving ${w.name} here`;
}
/** It has moved, and isn't as that would have it: what's left says why. */
const apartOf = (m: Move) => m.state === 'moved' && m.left.length ? wordsOf(m.id).apart : undefined;
/** What several parts would each say, said once over them. */
const overOf = (m: Move) => m.parts.find((p, i) => p.note && !p.needs && p.state === 'waiting' && m.parts.some((q, j) => j > i && q.state === 'waiting' && q.note === p.note))?.note;
export const leadOf = (m: Move): string[] => { if (actOf(m) === 'switch') return [...m.parts.flatMap((p) => p.needs === 'switch' && p.note ? [p.note] : []), 'Until you use it here, the older InFlite goes on as it was.']; const over = overOf(m); return over ? [over] : held(m) || m.state === 'waiting' && m.parts.some((p) => p.note && p.state === 'waiting') ? [] : ['You can close this. It carries on by itself.']; };
/** Whether any of it lives here by now: if not, there's nothing to take back, and it's only stopped. */
export const someHere = (m: Move) => m.parts.some((p) => p.state === 'moved');
/** Under Try again. */
export const safeSaid = (m: Move) => someHere(m) ? 'What’s already moved stays moved.' : 'Everything’s still in the older InFlite.';
/** What live has added once it's begun, and what it goes under. What a part says already isn't said again. `all`: it's what they'd decide by, so none of it is a press away. */
export const restOf = (m: Move): { label: string; says: string[]; all: boolean } => { const all = actOf(m) === 'switch'; return { label: all ? 'Before you use it here' : wordsOf(m.id).heads ?? 'Still in the older InFlite', says: m.state === 'offered' || m.state === 'returning' ? [] : m.left.filter((s) => !m.parts.some((p) => p.note?.includes(s))), all }; };
export const staysOf = (m: Move) => [...m.state === 'offered' ? wordsOf(m.id).stays ?? [] : [], ...m.left];

/* ---- part by part ---- */
/** While it's being read, and there's no number yet. */
export const FINDING = 'Finding what’s there';
/** A part that comes through a connection has its page, by the same id. */
const pageOf = (p: Part) => p.id.startsWith('gen1-') ? `/settings/connections/${p.id}` : undefined;
/** Before it's begun: whatever's to be known about a part first, and where that's put right, if anything is to be. */
export const firstOf = (m: Move) => (m.state === 'offered' ? m.parts : restThere(m)).flatMap((p) => p.note ? [{ id: p.id, title: wordsOf(m.id).first ?? p.name, detail: p.note, ...keptFor(p.note) ? {} : { act: p.needs === 'resume' ? 'Open its connection' : 'Connect it first', href: pageOf(p) } }] : []);
/** While it's going. What's asked under them isn't said in them too. Only the first that has nothing to show yet is being read: those after it wait their turn. `keeps`: it has stopped, and keepsTrying. */
export function stepsOf(m: Move, keeps = false): Step[] {
  const over = overOf(m), back = m.state === 'returning', all = actOf(m) === 'switch', going = m.parts.find((p) => !p.note && p.state === (back ? 'returning' : 'moving'));
  return m.parts.map((p): Step => {
    // (more here than there: what has gone from there was kept)
    const it = { id: p.id, title: p.name }, note = p.note && p.note !== over && p.needs !== 'answer' && p.needs !== 'notify' ? p.note : undefined, counted = p.there !== undefined && p.here !== undefined ? p.here > p.there ? `${n(p.here)} here` : p.there ? `${n(p.here)} of ${n(p.there)}` : 'None there' : undefined;
    if (all) return { ...it, state: 'done', detail: counted };
    if (p.state === 'moved') return { ...it, state: 'done', detail: counted ?? note }; if (back && p.state === 'offered') return { ...it, state: 'done', detail: 'Kept in the older InFlite' };
    // (an area that's copied is stuck all at once, and says why on one of them: that's the one that needs them)
    if (p.state === 'stuck' && !p.needs && !note && m.parts.some((q) => q.state === 'stuck' && q.note)) return { ...it, state: 'waiting', detail: counted };
    if (p.state === 'stuck' || p.needs) return { ...it, state: keeps ? 'waiting' : 'stuck', detail: note, ...p.needs === 'resume' ? { href: pageOf(p) } : {} };
    if (p === going || !note && p.state === 'moving' && p.here) return { ...it, state: 'now', detail: back ? 'Going back' : counted ?? (p.here ? `${n(p.here)} so far` : FINDING) };
    return { ...it, state: 'waiting', detail: note };
  });
}
/** Those that the older one says have gone, and what they can say to it. A person is never "it". */
export interface Asked { id: string; /** which question, as live has it: an answer to one is never taken for an answer to the next */ about?: string; note: string; keep: string; remove: string; /** under them, and once each is pressed, where it isn't about what has gone */ under?: string; said?: { keep: string; remove: string }; /** under them, where it is: what becomes of what's removed */ lost?: string }
export const asksOf = (m: Move): Asked[] => m.parts.flatMap((p): Asked[] => { if (p.needs !== 'answer') return []; const b = buysAsked(p), which = { id: p.id, ...p.about ? { about: p.about } : {} }; if (b) return [{ ...which, ...b }]; const it = p.held === 1 && p.id !== 'gen1-people' ? 'it' : 'them'; return [{ ...which, note: p.note ?? `Some ${p.name.toLowerCase()} have gone from the older InFlite. They’ve been kept here.`, keep: `Keep ${it}`, remove: `Remove ${it} here too`, /* (before it's here it's only looked for again, and what goes then goes as anything there does) */ lost: p.state === 'moved' ? `If you remove ${it}, ${it === 'it' ? 'it’s' : 'they’re'} in the Bin for 30 days.` : `If you remove ${it}, you can undo that in Changes.` }]; });

/** Under "Go back", before any of it was used here: nothing was changed anywhere. */
export const notNow = (m: Move): string[] => [`The copy of ${wordsOf(m.id).name} that was made here is deleted. Nothing in the older InFlite has changed.`, 'You can bring it again later.'];

/* ---- once it's here ---- */
export function standsOf(m: Move, now: number, zone: string): { /** the day it moved, when that was one day for them all */ when?: string; rows: { id: string; title: string; detail: string }[] } {
  const w = wordsOf(m.id), days = m.parts.map((p) => p.at && dateOf(p.at, now, zone)), one = days[0] && days.every((d) => d === days[0]) ? days[0] : undefined, links = calendarsOf(m);
  return { when: one && !apartOf(m) ? `${w.uncounted ? 'Since' : 'Moved'} ${one}.` : undefined, rows: m.parts.flatMap((p, i) => {
    if (p.state === 'offered') return [{ id: p.id, title: p.name, detail: 'Still kept in the older InFlite.' }];
    const counted = !w.uncounted && p.there !== undefined && p.here !== undefined, late = p.late ? `${n(p.late)} ${p.late === 1 ? 'change came late, and is' : 'changes came late, and are'} here too.` : '', note = p.needs === 'answer' || p.needs === 'notify' ? '' : p.needs === 'calendars' ? links?.rest : p.note;
    const said = [counted && (p.there || p.here ? `${n(p.there!)} there, ${n(p.here!)} here.` : 'There weren’t any.'), counted && !one && days[i] && `Moved ${days[i]}.`, counted && w.checked === p.id && !!p.here && 'Every one was checked.', late, note].filter(Boolean).join(' '); return said ? [{ id: p.id, title: p.name, detail: said }] : [];
  }) };
}
/** The calendars that came to the older one by a link, by the names in what live says of them, and whatever else it says. `again`: InFlite has its
 *  link and couldn't read it, so it's to be tried again; the others are for them to connect. With no name to be had, there's one that has none.
 *  Null when there's nothing to do. */
export function calendarsOf(m: Move): { all: { name: string; again?: true }[]; until: string; rest: string } | null {
  const p = m.parts.find((x) => x.needs === 'calendars'); if (!p) return null; let rest = p.note ?? '', until = '';
  const named = (s: string) => s.slice(1, -1).split(/”(?:, | and )“/), take = (what: RegExp, then: (names: string, still?: string) => void) => { rest = rest.replace(what, (_, names: string, still?: string) => { then(names, still); return ''; }).trim(); }, all: { name: string; again?: true }[] = [];
  take(/^(“.+?”) couldn’t be read directly\. (?:It still arrives|They still arrive) through the older InFlite\./, (names) => { all.push(...named(names).map((name) => ({ name, again: true as const }))); });
  take(/^Connect (“.+?”) again by (?:its|their) own address\.(?: (Until then .+? through the older InFlite\.))?/, (names, still) => { all.push(...named(names).map((name) => ({ name }))); until = still ?? ''; });
  return { all: all.length ? all : [{ name: '' }], until: all.length > 1 ? 'Until then they still arrive through the older InFlite.' : until || 'Until then it still arrives through the older InFlite.', rest };
}

/* ---- chats: they come by themselves, and everyone's change over at the same moment (services/live/src/moves/chat.ts) ---- */
const READY = 'Your chats are here and ready. ';
/** Theirs are here, and wait for everyone's to move. What live says of that begins the same way each time, unless it's the owner it's asking. */
export const chatsReady = (m: Move) => m.id === 'chat' && m.state === 'waiting' && m.parts.some((p) => p.needs === 'switch' || p.note?.startsWith(READY));
const chatTitle = (m: Move) => m.state === 'offered' ? wordsOf('chat').title : m.state === 'moved' ? wordsOf('chat').here : m.state === 'returning' ? 'Your chats stay in the older InFlite' : chatsReady(m) ? 'Your chats are ready to move' : m.state === 'stuck' ? 'Your messages aren’t all across' : 'Your messages are being brought across';
/** For how long after everyone's have moved what's still said in the older Chat comes here. */
export const STILL = 35 * DAY;
/** How many came, and whether they open: "All 212 of your messages are here, and open." `opened`: what this device found when it looked, in its own words once it has. */
export function cameSaid(m: Move, opened?: Brought): string | undefined {
  const p = m.parts[0], found = opened && (opened.state === 'done' || opened.state === 'stopped') && opened.all > 0 ? opened : undefined;
  // (more may have come since this device looked: what it found then is no answer to how many there are)
  const known = found && !found.part && !found.left && found.open === found.all && (p?.here ?? 0) > found.all ? undefined : found; if (known?.state === 'done' && known.said) return known.said; if (known && known.open < known.all) return `${n(known.all - known.open)} of ${count(known.all, 'message')} can’t be opened on this device.`;
  if (p?.there === undefined || p.here === undefined) return known && `All ${n(known.all)} of your messages are here, and open.`; if (!p.there && !p.here) return 'You had no messages there.'; const open = known?.state === 'done' ? ', and open' : '';
  return p.here !== p.there ? `${n(p.there)} there, ${n(p.here)} here.` : p.here === 1 ? `Your one message is here${open}.` : `All ${n(p.here)} of your messages are here${open}.`;
}
export interface ChatStands { title: string; /** how far it's got, while it's still going */ going?: { label: string; value?: number }; lines: string[]; act: Act | null; /** why the numbers may differ with nothing lost */ apart: string[]; /** the owner may take everyone back, though their own aren't all across */ back: boolean }
export function chatOf(m: Move, { now, zone, opened }: { now: number; zone: string; opened?: Brought }): ChatStands {
  const w = wordsOf('chat'), p = m.parts[0], ready = chatsReady(m), act = actOf(m), came = cameSaid(m, opened), of = { title: chatTitle(m), act: act ?? (m.state === 'waiting' && !ready ? 'again' as const : null), apart: ready || m.state === 'moved' ? m.left : [], back: m.canGoBack };
  const some = (...all: (string | undefined | false)[]) => all.filter((x): x is string => !!x), going = p?.there ? { label: `${n(Math.min(p.here ?? 0, p.there))} of ${n(p.there)}`, value: Math.min(1, (p.here ?? 0) / p.there) } : { label: p?.here ? `${n(p.here)} so far` : 'Finding what there is to bring' };
  switch (m.state) {
    case 'offered': return { ...of, lines: some(...w.says, p?.note) };
    case 'moving': return { ...of, going, lines: some(p?.note, 'You can close this. It carries on by itself.') };
    case 'returning': return { ...of, lines: ['What was brought across is still here, and nothing in the older Chat has changed.'] };
    case 'stuck': return { ...of, going, lines: some(p?.note, 'The older Chat still has them all.') };
    case 'waiting': return ready ? { ...of, lines: some(came, p?.note?.startsWith(READY) ? p.note.slice(READY.length) : p?.note) } : { ...of, going, lines: some(p?.note ?? 'The older Chat isn’t answering. Nothing’s lost; InFlite will try again.') };
    case 'moved': { const since = p?.at ?? m.at, till = since ? Date.parse(since) + STILL : 0; return { ...of, lines: some(came, p?.needs !== 'notify' && p?.note, till > now && `What’s said in the older Chat still arrives until ${dateOf(till, now, zone)}. Read it there if you like, but talk here.`) }; }
  }
}
