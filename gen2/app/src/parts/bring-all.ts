// Bringing everything over from the older InFlite with one press, in words: how all of it stands together, and what each page says. Nothing here
// reads anything, so it's tested without a browser. The page is bring-all.tsx. Each area's own words are moved.ts's, and what live says of a part
// (its `note`) is shown as it's written.
import type { AnswerOf, MoveId } from '@inflite/contract';
import { FINDING, SIGN_IN, actOf, calendarsOf, chatsReady, comes, firstOf, keepsTrying, restThere, safeSaid, someHere, staysOf, waitsFirst, wordsOf, type Move } from './moved.ts';
export { SIGN_IN } from './moved.ts';
import { connected } from './getting-in.ts';
import { LOCALE, cap, count, listOf, sizeName } from './words.ts';

export type List = AnswerOf<'moves.list'>; export type Look = AnswerOf<'moves.look'>;

/* ---- what each is called here ---- */
const n = (x: number) => x.toLocaleString(LOCALE);
export const nameOf = (id: MoveId) => cap(wordsOf(id).name);
/** What's in it, for somebody who knows it by the older InFlite's names. One that has none here says what its parts are called. */
const HOLDS: Partial<Record<MoveId, string>> = {
  diary: 'Calendar, notes, people and reminders', files: 'Folders and earlier versions too', photo: 'The newer one, if you have two', weather: 'The places you follow in Weather',
  money: 'What you hold, and what you’ve bought and sold', mail: 'Everything at inflite.ai', fitness: 'Your activities, plan and numbers', chat: 'Sealed, so only you can read them',
};
/** Where it's kept there, for what stays there for now. (A photo isn't a place, so it's only said when it's all there is) */
const THERE: Record<MoveId, string> = { diary: 'your diary', files: 'Files', photo: '', weather: 'Weather', money: 'Money', mail: 'Mail', fitness: 'Fitness', astra: 'Astra', chat: 'Chat' };
/** What its parts are counted in. Of any others, how many there are isn't worth saying before it's begun. */
const OF: Record<string, [string, string?]> = { 'gen1-people': ['person', 'people'], 'gen1-calendar': ['event'], 'gen1-notes': ['note'], 'gen1-reminders': ['reminder'], places: ['place'], activities: ['activity', 'activities'] };
/** How much of it there is, when that's known. Not knowing isn't nought, so then nothing's said. */
export function muchOf(m: Move, look?: Look): string {
  const to = m.parts.filter(comes), of = look?.parts.filter((p) => !m.parts.some((q) => q.id === p.id && !comes(q))) ?? [];
  if (!look) return ''; if (look.size) return `Up to ${sizeName(look.size)}`;
  if (of.length && of.every((p) => !p.there) && to.every((p) => of.some((q) => q.id === p.id))) return 'Nothing there';
  return listOf(of.flatMap((p) => p.there && OF[p.id] ? [count(p.there, ...OF[p.id]!)] : []));
}
/** (some of it may be here already, or not be coming: then it's only what would come) */
export const holdsOf = (id: MoveId) => HOLDS[id] ?? nameOf(id);
const holds = (m: Move) => { const to = m.parts.filter(comes); return to.length && to.length < m.parts.length ? partsOf(to) : HOLDS[m.id] ?? m.parts.map((p) => p.name).join(', '); };
const partsOf = (all: Move['parts']) => cap(listOf(all.map((p) => p.name.toLowerCase())));
export const rowOf = (m: Move, look?: Look) => ({ id: m.id, title: nameOf(m.id), detail: [holds(m), muchOf(m, look)].filter(Boolean).join('. ') });

/* ---- how one of them stands ---- */
export const signedOut = (m: Move) => (m.state === 'waiting' || m.state === 'moving') && m.parts.some((p) => p.note === SIGN_IN && p.state !== 'moved');
/** What's to be done by hand once it's here. It holds nothing up. */
const LATER = new Set<string>(['calendars', 'rule', 'quiet', 'notify']);
/** It has stopped until they say. What's copied and comes out differently, so that it asks before it's used, is one of those here: it was all to be done by the one press. Everyone's chats aren't, as they go on as they are. */
const stops = (p: Move['parts'][number]) => !!p.needs && p.needs !== 'switch' && p.state !== 'offered' && !(p.state === 'moved' ? LATER.has(p.needs) : p.needs === 'calendars');
const asks = (m: Move) => !chatsReady(m) && (m.state === 'stuck' || m.parts.some(stops) || m.state === 'waiting' && m.parts.some((p) => p.needs === 'switch'));
export type Is = 'offered' | 'going' | 'needs' | 'sign' | 'ready' | 'back' | 'part' | 'here';
export const isOf = (m: Move): Is => m.state === 'offered' ? 'offered' : m.state === 'returning' ? 'back' : asks(m) ? 'needs' : signedOut(m) ? 'sign' : chatsReady(m) ? 'ready' : m.state === 'moved' ? restThere(m).length ? 'part' : 'here' : 'going';
/** How many of it are here, of how many there. With a part that isn't counted yet, only how many so far: a whole that grows as it's read says nothing. */
function countOf(m: Move): string | undefined {
  const sum = (k: 'there' | 'here') => m.parts.reduce((x, p) => x + (p[k] ?? 0), 0), here = sum('here'), there = sum('there');
  return wordsOf(m.id).uncounted ? undefined : m.parts.every((p) => p.there !== undefined && p.here !== undefined) ? here > there ? `${n(here)} here` : there ? `${n(here)} of ${n(there)}` : undefined : here ? `${n(here)} so far` : undefined;
}
/** Once it's here: how many, when both sides agree on every part of it. */
function allOf(m: Move): string {
  if (m.left.length) return 'Here, but for what stayed'; if (wordsOf(m.id).uncounted || !m.parts.every((p) => p.there !== undefined && p.here === p.there)) return 'Here'; const all = m.parts.reduce((x, p) => x + p.here!, 0); return all > 1 ? `Here, all ${n(all)}` : all ? 'Here' : 'There wasn’t any';
}
/** Why it isn't as it would have them believe, though it's moved (a photo that isn't the same in both). */
const apart = (m: Move) => m.state === 'moved' && m.left.length ? wordsOf(m.id).apart : undefined;
/** `act`: what's beside it to press. Look opens it in Settings, where its questions are. */
export interface Line { id: MoveId; is: Is; title: string; state: 'done' | 'now' | 'waiting' | 'stuck'; detail?: string; act?: 'look' | 'again' }
/** `must`: it has to come, so one that has stopped is tried again without them. */
export function lineOf(m: Move, said?: string, must = false): Line {
  const is = isOf(m), it = { id: m.id, is, title: nameOf(m.id) }, note = m.parts.find((p) => p.note && p.note !== said && p.state !== 'moved')?.note, counted = countOf(m);
  switch (is) {
    case 'here': return apart(m) ? { ...it, state: 'waiting', detail: apart(m) } : { ...it, state: 'done', detail: allOf(m) };
    case 'needs': { const why = m.parts.find((p) => p.note && (p.needs ? p.needs !== 'calendars' : p.state === 'stuck'))?.note ?? note, again = m.state === 'stuck' && actOf(m) === 'again'; return { ...it, ...keepsTrying(m, must) ? { is: 'going', state: 'waiting' } : { state: 'stuck' }, act: again ? 'again' : 'look', detail: [why ?? (again ? 'Something went wrong here.' : 'Look, then use it here.'), again && (someHere(m) ? safeSaid(m) : 'It’s still in the older InFlite, as it was.'), again && must && 'InFlite tries again by itself.'].filter(Boolean).join(' ') }; }
    case 'sign': return { ...it, state: 'waiting', detail: counted }; case 'ready': return { ...it, state: 'waiting', detail: 'Ready', ...m.parts.some((p) => p.needs === 'switch') ? { act: 'look' as const } : {} };
    case 'back': return { ...it, state: 'now', detail: 'Going back to the older InFlite' };
    case 'part': case 'offered': { if (is === 'part' && !waitsFirst(m)) return { ...it, state: 'waiting', detail: `Still in the older InFlite: ${partsOf(restThere(m))}` }; const f = firstOf(m).find((x) => x.href) ?? firstOf(m)[0]; return { ...it, state: 'stuck', act: 'look', detail: f ? `${f.title}: ${f.detail}` : undefined }; }
    case 'going': return m.state === 'moving' ? { ...it, state: 'now', detail: note ?? counted ?? FINDING } : { ...it, state: 'waiting', detail: note ?? counted };
  }
}

/* ---- how all of it stands together ---- */
/** `put`: one that can't come until something else is put right, with nothing else to bring. `not-yet` and `stayed`: it's over, and not everything is here. */
export type At = 'none' | 'offer' | 'needs' | 'going' | 'back' | 'put' | 'chats' | 'not-yet' | 'stayed' | 'here';
export interface Hand { id: string; title: string; href: string; done: boolean }
export interface Apart { id: string; title: string; detail: string; act: string; href?: string }
export interface Stands { at: At; title: string; says: string[]; lines: Line[]; /** what one press would begin now: those on the page, and no others are ever sent */ offer: Move[]; /** what can't come until something else is put right */ first: Line[]; /** and the same of single parts of those in `offer`: the rest comes without them */ apart: Apart[]; /** they're to sign in there again */ sign: boolean; /** what to do by hand, once nothing's on its way */ hand: Hand[]; /** what's true of it that there's nothing to do about */ know: string[]; stayed: { id: MoveId; title: string; says: string[] }[] }
const START = 'It’s copied, counted on both sides, and only then used here. Nothing in the older InFlite is deleted', GOES = 'You can close this. It carries on by itself.', TOGETHER = 'Everyone’s move at the same moment, when whoever runs InFlite says so. Until then, go on talking in the older one.';
export const BY_THEMSELVES = 'Everyone’s chats move together, by themselves, once they’re all here. Until then, go on chatting as usual.';
/** What's allowed and not begun. (Live goes by what's begun, and so does this: one that's on its way is never offered, whichever of the two was read first) */
export const offerOf = (l: List): Move[] => (l.offer?.areas ?? []).flatMap((id) => { const m = l.moves.find((x) => x.id === id); return m && (m.state === 'offered' || restThere(m).length) && !waitsFirst(m) ? [m] : []; });
/** Something began and has stopped for them. For the top of Day, which says nothing of what's here already: that's in Settings. */
export const stopped = (l: List) => l.moves.filter((m) => m.state !== 'moved' && ['needs', 'sign'].includes(isOf(m)));
/** Nothing's there to bring as far as anybody has looked, and nobody can say yet that there's nothing (`unsaid`). */
export const JUST_NOW = 'If InFlite finds anything of yours to bring, it shows here.';
const thingsNeed = (k: number) => k === 1 ? 'One thing needs you' : `${k} things need you`;
/** One of their connections: whether it's on, and whether it can't be connected here yet by anybody (`soon`). */
export interface Link { id: string; name: string; on: boolean; soon?: boolean }
export const linksOf = (all?: AnswerOf<'connections.list'>['connections']): Link[] | undefined => all?.map((c) => ({ id: c.id, name: c.name, on: connected(c), soon: c.state === 'soon' }));
/** `links`: what's connected here, or undefined while that isn't known. `older`: they came from the older InFlite, so an empty list only means that nothing can come just now. */
export function standsOf(l: List, links?: Link[], older = true): Stands {
  const has = new Set(l.must?.areas), by = (m: Move) => has.has(m.id); const offer = offerOf(l), begun = l.moves.filter((m) => m.state !== 'offered'), notYet = (l.offer?.notYet ?? []).filter((id) => !begun.some((m) => m.id === id && m.state === 'moved' && !restThere(m).length)), is = (...k: Is[]) => begun.filter((m) => k.includes(isOf(m)));
  const first = l.moves.filter((m) => !offer.includes(m) && !notYet.includes(m.id) && !(by(m) && !waitsFirst(m)) && firstOf(m).length).map((m) => lineOf(m)), sign = !!l.must?.sign || is('sign').length > 0, waits = is('needs').filter((m) => !keepsTrying(m, by(m))).length, needs = waits + (sign ? 1 : 0), ahead = l.must && older ? l.must.areas.filter((id) => !begun.some((m) => m.id === id) && !l.moves.some((m) => m.id === id && waitsFirst(m))) : [], going = is('going').length > 0 || ahead.length > 0 || is('needs').length > waits;
  // (what several would each say is said once over them)
  const over = is('going').map((m) => m.parts.find((p) => p.note && p.state !== 'moved')?.note).find((x, i, all) => x && all.indexOf(x) !== i), lines = [...begun.map((m) => lineOf(m, over, by(m))), ...ahead.map((id): Line => ({ id, is: 'going', title: nameOf(id), state: 'waiting' }))];
  const apart = offer.flatMap((m) => firstOf(m).flatMap((f): Apart[] => f.act ? [{ ...f, act: f.act }] : [])), it = { lines, offer, first, apart, sign, hand: [] as Hand[], know: [] as string[], stayed: [] as Stands['stayed'] }, more = over ? [over] : [];
  if (needs) return { ...it, at: 'needs', title: thingsNeed(needs), says: [...more, ...l.must?.sign ? ['The rest comes by itself after that.'] : going ? ['The rest carries on.'] : []] };
  if (going) return { ...it, at: 'going', title: 'Bringing your things here', says: [...more, over && /carries on/.test(over) ? 'You can close this.' : GOES] };
  if (offer.length) return { ...it, at: 'offer', ...startOf(offer) };
  if (is('back').length) return { ...it, at: 'back', title: 'Taking some of it back', says: [GOES] };
  if (first.length) return { ...it, at: 'put', title: thingsNeed(first.length), says: ['Put this right first, and it can come.'], lines: [...lines, ...first.filter((x) => !lines.some((y) => y.id === x.id))] };
  if (!begun.length) return { ...it, at: 'none', title: older ? 'Nothing can come just now' : l.unsaid ? 'Nothing to bring just now' : 'Nothing to bring', says: [notYet.length ? stayingSaid(notYet, l.moves) : older ? 'Anything you have in the older InFlite is still there. It shows here when it can come.' : l.unsaid ? JUST_NOW : 'Everything you have is here.'] };
  // (over, as far as it goes: "Everything’s here" is said only when there's nothing at all it isn't true of)
  const hand = begun.flatMap((m) => handOf(m, links)).filter((h, i, all) => !h.id.startsWith('notify-') || all.findIndex((x) => x.id.startsWith('notify-')) === i), stayed = begun.flatMap((m) => m.left.length ? [{ id: m.id, title: nameOf(m.id), says: m.left }] : []), chats = is('ready'), know = begun.flatMap((m) => ridesOf(m, links)), done = { ...it, hand, know, stayed }, unsure = l.moves.some((m) => m.parts.some((p) => p.state === 'offered')) || !links && begun.some((m) => m.id === 'fitness');
  const ready = !chats.length ? [] : [`They’re ready. ${chats.some((m) => m.parts.some((p) => p.needs === 'switch')) ? 'You can move everyone’s at the same moment, when you’re ready. Until then, go on talking in the older one.' : has.has('chat') ? BY_THEMSELVES : TOGETHER}`];
  // (without a word of what could come, something may have gone back that isn't in the list at all)
  if (notYet.length || !l.offer) return { ...done, at: 'not-yet', title: 'That’s all that can come for now', says: [notYet.length ? stayingSaid(notYet, l.moves) : `Anything that isn’t here yet stays in the older InFlite for now. ${TOLD}`, ...ready.map((s) => s.replace('They’re', 'Your chats are'))] };
  if (chats.length) return { ...done, at: 'chats', title: begun.length === chats.length ? 'Your chats are ready' : stayed.length || hand.some((h) => !h.done) || unsure ? 'Everything that could come is here, but your chats' : 'Everything’s here but your chats', says: ready };
  if (stayed.length || hand.some((h) => !h.done) || unsure) return { ...done, at: 'stayed', title: 'Everything that could come is here', says: [] };
  return { ...done, at: 'here', title: 'Everything’s here', says: know.length ? [] : ['You don’t need the older InFlite for any of this now.'] };
}
const TOLD = 'You’ll be told here when it can come.';
/** (of one that's partly here, only what isn't) */
const stayingSaid = (all: MoveId[], moves: Move[]) => { const at = all.flatMap((id) => { const m = moves.find((x) => x.id === id), rest = m ? restThere(m) : []; return rest.length ? rest.map((p) => p.name) : THERE[id] || []; }); return `${at.length ? `Anything you have in ${listOf(at, 'or')} there stays there for now.` : 'Your photo there stays there for now.'} ${TOLD}`; };
/** Chats by themselves, as a guest's are, have words of their own: they can't be moved back alone, and nothing's used here until everyone's are. */
export const justChats = (offer: Move[]) => offer.length === 1 && offer[0]!.id === 'chat';
const startOf = (offer: Move[]) => { const chat = offer.some((m) => m.id === 'chat'), w = wordsOf('chat'); return justChats(offer) ? { title: w.title, says: w.says } : { title: 'Bring everything here', says: [`${START}, and you can move any part back${chat ? ' except your chats' : ''}.`] }; };
/** On the button that begins it. */
export const goOf = (offer: Move[], more: boolean) => more ? offer.length > 1 ? 'Bring these too' : 'Bring this too' : justChats(offer) ? wordsOf('chat').go : 'Bring it all';
/** What only they can do, once it's here: ticked by how things stand, and never by a press. Whether they'd Garmin or Strava there isn't known, so it's "if"; and one that nobody can connect here yet is never asked for. */
export function handOf(m: Move, links?: Link[]): Hand[] {
  const need = (k: string) => m.state === 'moved' && m.parts.some((p) => p.needs === k), of = (id: string, title: string, href = '/settings/moved', done = false): Hand => ({ id, title, href, done });
  return [...m.state === 'moved' ? (calendarsOf(m)?.all ?? []).map((c, i) => of(`calendar-${i}`, c.again ? `Try your “${c.name}” calendar again` : c.name ? `Connect your “${c.name}” calendar again` : 'Connect a calendar again, by its link')) : [],
    ...m.id === 'fitness' && m.state === 'moved' ? ['garmin', 'strava'].flatMap((id) => { const x = links?.find((c) => c.id === id); return x && (x.on || !x.soon) ? [of(id, `Connect ${x.name}, if you use it`, `/settings/connections/${id}`, x.on)] : []; }) : [],
    ...need('rule') ? [of('rule', 'Have new mail come straight here')] : [], ...need('quiet') ? [of('quiet', 'Be told of new mail once, not twice')] : [], ...need('notify') ? [of(`notify-${m.id}`, 'Turn on notifications', '/settings/notifications')] : []];
}

/** What the older one is still given, and has here within the hour (services/core/src/carry/fit-late.ts), where they can't connect it here themselves. */
function ridesOf(m: Move, links: Link[] = []): string[] { const all = m.id === 'fitness' && m.state === 'moved' ? links.filter((c) => /^(garmin|strava)$/.test(c.id) && c.soon && !c.on).map((c) => c.name) : []; return all.length ? [`If you have ${listOf(all, 'or')} in the older InFlite, your rides from ${all.length > 1 ? 'them' : 'it'} go on coming here through that.`] : []; }

/* ---- before it's begun ---- */
export const STAYS_THERE = 'Until then, your reminders stay in the older InFlite and ring there.', RULE = 'Once your mail’s here, there’s one thing to change by hand at Cloudflare. You’ll be shown what.', LATER_SAID = 'It’s in Settings, under From the older InFlite, when you want it.';
export const roomSaid = (size: number | undefined, room: { used: number; limit: number } | undefined) => size !== undefined && room && size > room.limit - room.used ? 'Your files may be more than you have room for here. They all still come. You can’t add more until you’ve cleared some.' : null;
export const behindOf = (offer: Move[]) => offer.flatMap((m) => { const says = staysOf(m); return says.length ? [{ id: m.id, title: nameOf(m.id), says }] : []; });

/* ---- elsewhere ---- */
/** At the top of Day: what there is to bring, or that some of it has stopped. */
export const SEE = 'See what comes', cardOf = (offer: Move[]) => justChats(offer) ? { title: 'Bring your chats from the older InFlite', says: 'They’re copied as they are, still sealed, and nothing there is deleted.' } : { title: 'Bring your things from the older InFlite', says: 'Everything’s copied and counted first, and nothing there is deleted.' };
/** Over the parts one by one, in Settings. Null when there's nothing to bring, nothing on its way, and nothing to do or to know of once it's over. */
export function blockOf(l: List, links?: Parameters<typeof standsOf>[1]): { title: string; says: string; go: string; /** it's the first thing to press there */ main: boolean } | null {
  const s = standsOf(l, links), todo = s.hand.some((h) => !h.done); return s.at === 'offer' ? { title: s.title, says: s.says[0]!, go: SEE, main: true } : s.at === 'needs' || s.at === 'going' ? { title: s.title, says: s.says.join(' ') || 'It waits until you’ve looked.', go: 'See how it’s going', main: false }
    : todo || s.stayed.length ? { title: s.title, says: todo ? 'There’s something left for you to do.' : 'Some of it stayed in the older InFlite.', go: todo ? 'See what’s left to do' : 'See what stayed', main: false } : null;
}
/** What to say aloud as one of them comes to stand differently: never each number on the way. */
export function toldOf(was: Map<string, Is>, lines: Line[]): string {
  const SAID: Record<Is, string> = { offered: 'not begun', going: 'on its way', needs: 'needs you', sign: 'waits for you to sign in there', ready: 'ready', back: 'going back', part: 'partly here', here: 'here' };
  return lines.filter((l) => was.has(l.id) && was.get(l.id) !== l.is).map((l) => `${l.title}: ${SAID[l.is]}.`).join(' ');
}
