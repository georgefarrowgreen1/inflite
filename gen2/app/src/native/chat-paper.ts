// What's on one chat, in the app's own page for it (chat.tsx): what the web's page says (../screens/chat/open.tsx, message.tsx), in the same words. Everything
// here has been opened on this device, and goes nowhere but into the paper. No address in it has anything but ids. Pure.
import { chatDays } from '@inflite/client';
import { inShort } from '../chat/body.ts';
import type { Chat, Later, Line, ReadBy, Talk } from '../chat/index.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { REACTIONS, chatHref, markOf, typingSaid } from '../parts/talk.ts';
import { cap, count, dayAt, listOf, timeAt, whenName } from '../parts/words.ts';
import { can, namesOf, over, said, they } from '../screens/chat/plan-words.ts';
import { answerSaid, bareLink, canEdit, canStop, first, happenedSaid, headSaid, insteadSaid, isOut, itemIn, keepable, notYetSaid, pieces, standsSaid } from '../screens/chat/words.ts';
import { list, quietly, wholeOf } from './bits.ts';
import { opensOf, type Notice } from './deep-chat.ts';
import type { Act, Paper, Part, Row, Said, SaidMark } from './paper.ts';

export interface ChatIn {
  /** something's wrong here, or there's nothing to write: said in place of the box (`insteadOf`) */ instead?: Part[]; /** they've gone to a message further up, and what's been said since isn't here */ back?: boolean;
  chat: Chat; talk: Talk; clock: { zone: string; now: number }; me: string | undefined; /** this page's own address: a link to something in InFlite is known by it */ home: string; /** how many of the newest to say */ most: number; newFrom?: string;
  readBy: (id: string) => ReadBy; /** the photo of a line, once the app has it */ photo: (line: string, file: string) => string | undefined; face: (l: Line) => { id: string; pic?: string }; /** what couldn't be sent, to go back in the box */ text?: string; /** said over every page, and that chats can't be reached */ notes: Part[];
  /** the app has the glass look (./here.ts): who it's with is at the top with their face, which is the way to all about the chat, and what else can be sent is beside the box */ glass?: boolean; top?: { id: string; pic?: string };
  /** the app built from the ground up (`whole()`): an invitation's answered where it is, and somebody typing is seen to be. `day`: how their own day looks then, once it's known */ whole?: boolean; day?: (line: string) => { has: boolean; say: string } | undefined;
  /** a message can be held there, and answered in its box (`marked()`). `re`: the one that's being answered */ marked?: boolean; re?: string;
  /** an app with the rebuilt pages (`deep14()`): it has the chat whatever state it's in, and everything that can be sent from it. `shown`: which of `talk.lines`, and whether the newest are among them. What's drawn for each of the rest is in ./deep-chat.ts */ deep?: { shown: { from: number; to: number }; at?: string; stay?: string; notice?: Notice; tray?: Part; names?: Act[]; fill?: { n: number; text: string }; /** earlier and later ones can be had */ earlier: boolean; later: boolean }; /** the newest there are, where the page has gone to one further back: what's being answered may be among them */ newest?: Line[];
}
/** Whether it's a chat the app may draw: open here, everyone in it who they should be, nobody blocked, nothing ended, and nothing in the box that the app's couldn't hold (`re`: it can hold an answer). Whatever isn't known to be so is the web's page in an app from before, which says what's wrong and what to do about it. One that draws every page has that said on its own (`insteadOf`). */
export const plainOne = (chat: Chat, talk: Pick<Talk, 'chat' | 'who' | 'draft'>, blocked: ReadonlySet<string>, o: { mine: boolean; late: boolean; re?: boolean }): boolean =>
  !!talk.chat && !chat.over && !talk.chat.over && !chat.keyChanged && !chat.people.some((p) => p.keyChanged || blocked.has(p.account)) && (talk.who.state === 'right' || talk.who.state === 'looking' && !o.late) && !talk.who.unknown.length && !o.mine
  && !talk.draft.files?.length && !talk.draft.card && (o.re || !talk.draft.re) && !talk.draft.at?.length;

/** What's in place of the box, where nothing can be sent: why, and what to do about it, as the web's page says it (../screens/chat/open.tsx, who.tsx). Undefined while there's nothing wrong. */
export function insteadOf(chat: Chat, talk: Pick<Talk, 'chat' | 'who' | 'lines' | 'older'>, blocked: ReadonlySet<string>, o: { late: boolean; online: boolean }): Part[] | undefined {
  const group = chat.kind === 'group', called = first(chat.name), them = group ? undefined : chat.people[0], ended = chat.over ?? talk.chat?.over, { who } = talk, note = (id: string, text: string, acts: Act[], bad?: true): Part => ({ id, k: 'note', text, ...(bad ? { bad } : {}), ...(acts.length ? { acts } : {}) });
  if (ended) { const some = !!talk.older || talk.lines.some((l) => !l.happened); return [note('over', `${ended === 'left' ? 'You’re not in this group any more.' : group ? 'This group has ended.' : `You and ${called} can’t chat now.`}${!some ? '' : ended === 'left' ? ' What was said while you were is still here.' : ' What’s been said is still here.'}`, [])]; }
  if (them && blocked.has(them.account)) return [note('blocked', `You’ve blocked ${called}. They aren’t told.`, [{ id: 'unblock', label: 'Unblock', ...(o.online ? {} : { off: true as const }) }])];
  const changed = chat.people.filter((p) => p.keyChanged); if (changed.length) return changed.map((p) => note(`key:${p.account}`, `${group ? p.name : called}’s key has changed, as it does on a new device. Check it’s them before you send anything.`, [{ id: `safety:${p.account}`, label: 'Check it’s them' }], true));
  if (who.state === 'wrong' || who.unknown.length) return [note('wrong', `InFlite’s list of who’s here doesn’t match the group’s own. Nothing will be sent until it does.${who.unknown.map((p) => ` ${p.name} is on InFlite’s list, but nobody here added them.`).join('')}${o.online ? '' : ' This will be looked at again when you’re back online.'}`, [...(o.online ? [{ id: 'again', label: 'Look again' }] : []), { id: 'here', label: 'See who’s here' }, ...who.unknown.map((p): Act => ({ id: `report:${p.account}`, label: who.unknown.length > 1 ? `Report ${p.name}` : 'Report', kind: 'danger' }))], true)];
  if (who.state === 'looking' && o.late) return [{ id: 'looking', k: 'say', quiet: true, text: o.online ? 'Checking who’s here' : 'Who’s here will be checked when you’re back online.' }];
  return undefined;
}
/** What's to go with their words, which the app's box can't show. */
export const withSaid = (d: Talk['draft'], marked = false): string => { const n = d.files?.length ?? 0; return [n || d.card ? n > 1 ? `${n} things are to go with what you write` : 'Something’s to go with what you write' : '', d.re && !marked ? 'You’re answering a message' : ''].filter(Boolean).join('. '); };

const KIND = { event: 'Event', times: 'Vote on a time', note: 'Note', place: 'Place', item: 'In InFlite' } as const;
/** What the app doesn't draw itself, each in a few words. The rest of it is on the web's page, at this message. */
function restOf(l: Line, shown: boolean, carded: boolean): string[] {
  const b = l.body, c = b?.card, once = l.files.filter((f) => f.once), pics = l.files.filter((f) => !f.once && f.kind === 'photo'), others = l.files.filter((f) => !f.once && f.kind !== 'photo');
  return [...(pics.length > 1 ? [`${pics.length} photos`] : pics.length && !shown ? [pics[0]!.gone ? 'Photo. InFlite hasn’t got this any more' : 'Photo'] : []), ...once.map((f) => { const what = f.kind === 'video' ? 'Video' : f.kind === 'photo' ? 'Photo' : 'File'; return f.seen ? `${what}, seen` : f.gone ? `${what}, gone` : `${what}, to see once`; }),
    ...others.map((f) => f.kind === 'video' ? 'Video' : f.kind === 'voice' ? 'Recording' : f.name ?? 'File'), ...(c && !carded ? [c.is === 'note' && c.list?.length ? `List: ${c.title}` : `${KIND[c.is]}: ${c.is === 'place' ? c.name : c.title}`] : [])];
}
const reasons = (l: Line): string => { const g = l.going; if (g?.state !== 'stopped') return ''; const out = isOut(l); return g.why === 'key' ? 'Waiting: check it’s them' : g.why === 'who' ? 'Waiting: check who’s here' : `${out ? 'Not sent. ' : 'That change wasn’t made. '}${g.said ?? (out ? 'InFlite couldn’t take it.' : '')}`.trim(); };
/** All of one message, and what can be done with it: a sheet of this page. With the rebuilt pages it's the chat itself at that message (what's pressed there is `opensOf`'s), and in an app from before, the web's page at it. */
const seeing = (o: ChatIn, line: string): string => o.whole && !o.deep ? `${chatHref(o.chat.id, o.chat.kind === 'group')}?see=${encodeURIComponent(line)}` : chatHref(o.chat.id, o.chat.kind === 'group', line);
/** An invitation, a time that was chosen, or something that's in a space, for the app to draw as it is. The answers' ids begin with which it is, so that the app can turn it over as it's pressed. */
export function planOf(l: Line, o: ChatIn): Said['plan'] {
  const c = l.body?.card, { zone, now } = o.clock, today = dayAt(zone, now), here = seeing(o, l.id); if (!o.whole || l.not || !c) return;
  if (c.is === 'item') { const x = { id: c.id, type: c.type } as Parameters<typeof hrefOf>[0]; return { title: c.title, glyph: glyphOf(x), href: hrefOf(x) }; }
  const day = o.day?.(l.id), its = day?.has && 'It’s in your day';
  if (c.is === 'times') {
    const at = c.options.find((x) => x.id === c.settled), who = at ? namesOf(l.marks.filter((m) => m.mark.picks?.includes(at.id)), o.chat) : []; if (!at) return; const been = over({ ...at, title: c.title }, zone, now);
    return { title: c.title, when: whenName(at, zone, today), ...(c.place ? { detail: c.place } : {}), glyph: 'calendar', href: here, says: said(been ? 'That’s been and gone' : 'This is the time that was chosen', who.length > 0 && can(who), its, day?.say), ...(!been && !day?.has ? { acts: [{ id: `keep:${l.id}`, label: 'Put it in my day' }] } : {}) };
  }
  if (c.is !== 'event') return;
  const mine = l.marks.find((m) => m.mine)?.mark.say, by = (w: 'yes' | 'maybe' | 'no') => namesOf(l.marks.filter((m) => m.mark.say === w && !m.mine), o.chat), [yes, maybe, no] = [by('yes'), by('maybe'), by('no')], been = over(c, zone, now), notes = c.notes?.trim(), short = notes && notes.length > 160 && !o.deep ? `${notes.slice(0, 140).trimEnd()}…` : notes;
  // (what they've said themselves is what the card shows large, so it isn't said again)
  const says = said(been && 'That’s been and gone', !been && its, !been && !mine && day?.say, yes.length > 0 && they(yes, '’s in', ' are in'), maybe.length > 0 && `${cap(listOf(maybe))} might be`, no.length > 0 && `${cap(listOf(no))} can’t`), one = (id: 'yes' | 'maybe' | 'no', label: string): Act => ({ id: `${id}:${l.id}`, label, ...(mine === id ? { on: true } : {}) }), when = whenName(c, zone, today), detail = [c.place, short].filter(Boolean).join('. ');
  return { title: c.title, ...(when ? { when } : {}), ...(detail ? { detail } : {}), glyph: 'calendar', href: here, ...(mine ? { mine } : {}), ...(says ? { says } : {}), ...(l.can.mark && !been ? { acts: [one('yes', 'I’m in'), one('maybe', 'Maybe'), one('no', 'Can’t'), ...(mine ? [{ id: `back:${l.id}`, label: 'Take it back' }] : [])] } : {}) };
}
const NAMED = new Map(REACTIONS);
/** Its reactions, the same counted once, and each in words for whoever's listening. One that isn't among the six is said as itself. */
export function marksSaid(l: Line, group: boolean): SaidMark[] {
  const all = new Map<string, { who: string[]; mine: boolean }>(); for (const { mark: { r }, mine, name } of l.marks) if (r) { const m = all.get(r) ?? { who: [], mine: false }; if (mine) m.who.unshift('you'); else m.who.push(group ? name : first(name)); m.mine ||= mine; all.set(r, m); }
  return [...all].map(([r, { who, mine }]) => ({ r, n: who.length, ...(mine ? { mine: true } : {}), says: `${NAMED.get(r) ?? r} from ${listOf(who)}` }));
}
/** What can be done with one where it's held: as the web's own menu has it (message.tsx, `doings`), by the ids of `holdOf`. Nothing's offered, and nothing's done (chat.tsx), that isn't here. `shut`: nothing can be sent here (`insteadOf`, and `noticeOf` with the rebuilt pages), so nothing's answered, changed or reacted to. */
export function canOf(l: Line, shut = false): string[] {
  const t = !!l.body?.t, all: [unknown, ...string[]][] = l.happened ? [] : isOut(l) ? [[t, 'copy'], [canStop(l), 'drop']] : [[l.can.mark && !shut, 'mark', 'answer'], [t, 'copy'], [l.can.forward, 'on'], [t, 'plan'], [keepable(l).length, 'save'], [canEdit(l) && !shut, 'edit'], [l.can.back, 'take'], [true, 'hide'], [t, 'select'], [!l.not, 'details'], [true, 'pick'], [!l.mine && l.not !== 'back', 'report']];
  return all.flatMap(([yes, ...ids]) => yes ? ids : []);
}
/** What there is to do with any of them, in the order it's shown, said once for the whole chat. */
export function holdOf(chat: Chat): NonNullable<Extract<Part, { k: 'talk' }>['hold']> {
  return { six: REACTIONS.map(([r, name]) => ({ r, name })), acts: [
    { id: 'answer', label: 'Reply', glyph: 'reply' }, { id: 'copy', label: 'Copy', glyph: 'copy' }, { id: 'on', label: 'Send on', glyph: 'forward' }, { id: 'plan', label: 'Make a plan from it', glyph: 'calendar' }, { id: 'save', label: 'Save', glyph: 'fell' }, { id: 'edit', label: 'Edit', glyph: 'edit' },
    { id: 'take', label: 'Take it back', glyph: 'undo', sure: { title: 'Take this back?', detail: 'It goes from everyone’s chat. They may have seen it already.', label: 'Take it back' } }, { id: 'drop', label: 'Don’t send it', glyph: 'bin' },
    { id: 'hide', label: 'Hide it for me', glyph: 'bin', sure: { title: 'Hide this for you?', detail: `It goes from your devices, and can’t be brought back. ${chat.kind === 'group' ? 'Everyone else' : first(chat.name)} still has it.`, label: 'Hide it' } },
    { id: 'select', label: 'Select text', glyph: 'select', more: true }, { id: 'details', label: 'Details', glyph: 'clock', more: true }, { id: 'pick', label: 'Pick several', glyph: 'check', more: true }, { id: 'report', label: 'Report', glyph: 'flag', more: true }] };
}
/** One thing said. `newest`: it's the last of yours, which says how far it's got. */
export function saidOf(l: Line, o: ChatIn, newest: boolean): Said {
  const { chat, clock } = o, group = chat.kind === 'group', here = seeing(o, l.id), t = l.body?.t, pic = l.not ? undefined : l.files.map((f) => f.kind === 'photo' && !f.once && !f.gone ? o.photo(l.id, f.id) : undefined).find((x) => x), out = isOut(l);
  const re = l.body?.re, nameOf = (a: string) => a === o.me ? 'you' : chat.people.find((p) => p.account === a)?.name ?? o.talk.lines.find((x) => x.by === a)?.name ?? 'someone who’s left', link = t && !l.body?.at && !re ? bareLink(t, o.home) : null, item = itemIn(link?.path);
  const opens = o.deep && opensOf(l) ? { press: `open:${l.id}` } : {}, plan = planOf(l, o), rest = l.not ? [] : restOf(l, !!pic, !!plan), marks = new Map<string, number>(); for (const { mark: { r } } of l.marks) if (r) marks.set(r, (marks.get(r) ?? 0) + 1);
  // (where it's drawn on the bubble itself, what's left is only what the app can't draw)
  const given = o.marked ? marksSaid(l, group) : [], can = o.marked ? canOf(l, !!(o.deep?.notice ?? o.instead)) : [], whose = re && nameOf(re.by), its = o.marked && re && { re: { id: re.id, who: whose === 'you' || whose === 'someone who’s left' ? cap(whose) : group ? whose! : first(whose!), text: re.t, href: chatHref(chat.id, group, re.id) } };
  const labels = o.marked ? rest : [...(re ? [`Answering ${group ? nameOf(re.by) : first(nameOf(re.by))}: ${re.t}`] : []), ...rest, ...(l.body?.fwd && !l.not ? ['Forwarded'] : []), ...(l.edited && !l.not ? ['Edited'] : []), ...(marks.size ? [[...marks].map(([r, n]) => n > 1 ? `${r} ${n}` : r).join(' ')] : [])];
  // (the app shows a state wherever there's one, so it's only under the last of yours, and one that needs you)
  const got = !newest ? '' : out ? l.going!.state === 'sending' ? 'Sending' : 'Waiting to send' : standsSaid(l, group, o.readBy(l.id), clock), state = reasons(l) || [o.marked && l.edited && !l.not && 'Edited', got].filter(Boolean).join(', '), f = o.face(l);
  return { id: l.id, me: l.mine, ...(group && !l.mine ? { who: { id: f.id, name: l.name, ...(f.pic ? { pic: f.pic } : {}) } } : {}), ...(!l.not && t ? { text: t } : {}), ...(pic ? { pic } : {}), time: out ? '' : timeAt(clock.zone, l.at), ...(state ? { state } : {}), ...(plan ? { plan } : {}), ...(its || {}), ...(given.length ? { marks: given } : {}), ...(o.marked && l.body?.fwd && !l.not ? { over: 'Forwarded' } : {}), ...(can.length ? { can } : {}),
    // (what stands in for words isn't theirs, so it's never drawn as if they'd said it)
    ...(l.not ? { other: { label: insteadSaid(l), href: here, ...opens } } : item ? { other: { label: 'Something in InFlite', href: link!.path! } } : labels.length ? { other: { label: labels.join('. '), href: re && labels.length === 1 && !o.marked ? chatHref(chat.id, group, re.id) : here, ...(rest.length ? opens : {}) } } : l.body && !t && !pic && !plan ? { other: { label: inShort(l.body), href: here, ...opens } } : {}) };
}
/** The newest of them, each day's name over its first, with what happened there and where they'd left off. */
export function saidAll(o: ChatIn): Said[] {
  const { talk, chat } = o, lines = o.deep ? talk.lines.slice(o.deep.shown.from, o.deep.shown.to) : talk.lines.slice(-o.most), mine = talk.newer || o.deep?.later ? undefined : talk.lines.findLast((l) => l.mine && !l.happened && l.not !== 'back')?.id, out: Said[] = []; let over: string[] = [], last: Line | undefined;
  for (const p of pieces(lines, o.clock.zone, o.newFrom)) {
    if (p.is === 'day') over.push(markOf(p.day, o.clock)); else if (p.is === 'new') over.push('New'); else if (p.is === 'note') { over.push(happenedSaid(p.of, o.me)); last = p.of; }
    else for (const l of p.lines) { out.push({ ...saidOf(l, o, l.id === mine), ...(over.length ? { day: over.join('\n') } : {}) }); over = []; }
  }
  // (what's happened since anyone said anything has nothing to go over)
  if (over.length && last) { const day = over.slice(0, -1).join('\n'); out.push({ id: last.id, me: false, time: timeAt(o.clock.zone, last.at), ...(day ? { day } : {}), other: { label: over.at(-1)!, href: `${chatHref(chat.id, chat.kind === 'group')}/about` } }); }
  // (one button on a page stands out: the newest invitation that hasn't been answered)
  const open = out.findLast((x) => x.plan?.acts && !x.plan.mine && x.plan.acts[0]!.id.startsWith('yes:')); if (open) open.plan!.acts![0]!.kind = 'go';
  // (somebody typing is the last thing there is, with nothing in it: the app draws it as three dots)
  if (o.whole && talk.typing.length && !talk.newer && !o.deep?.later && !chat.over) out.push({ id: 'typing', me: false, time: '', state: typingSaid(talk.typing) });
  return out;
}
/** Those that need them: InFlite wouldn't have it, so it waits to be sent again or let go of. */
const stopped = (lines: Line[]): Row[] => lines.filter((l) => l.going?.state === 'stopped' && l.going.why !== 'key' && l.going.why !== 'who').map((l) => { const out = isOut(l); return { id: `stopped:${l.id}`, title: l.body ? inShort(l.body) : 'A message', detail: reasons(l), tone: 'late', acts: [{ id: `retry:${l.id}`, label: 'Try again' }, { id: `drop:${l.id}`, label: out ? 'Delete' : 'Leave it as it was', ...(out ? { kind: 'danger' as const, sure: { title: 'Delete this?', detail: 'It hasn’t been sent, and can’t be brought back.', label: 'Delete it' } } : {}) }] }; });
const held = (l: Later): boolean => !!l.stuck || l.going?.state === 'stopped';
export function chatPaper(o: ChatIn): Omit<Paper, 'at'> {
  const { chat, talk } = o, group = chat.kind === 'group', path = chatHref(chat.id, group), called = first(chat.name), head = headSaid(chat, talk.typing, o.clock, talk.who), items = saidAll(o), bare = !talk.older && !talk.lines.some((l) => !l.happened), earlier = o.deep ? o.deep.earlier : talk.lines.length > o.most || !!talk.older, d = o.deep, nHeld = talk.later.filter(held).length;
  const nobody = !bare || o.instead && chat.fresh ? '' : !chat.fresh ? `Nothing’s been said in the last ${chatDays} days. Messages go ${chatDays} days after they’re sent.` : `Nothing’s been said yet. ${group && chat.fresh.by ? `${first(chat.people.find((p) => p.account === chat.fresh!.by)?.name ?? 'Someone')} added you. You can read what’s said from now on.` : d?.notice ? '' : `What you write is sealed on this device. Only ${group ? 'the people in this group' : `you and ${called}`} can read it.`}`.trim(), text = o.text ?? talk.draft.t, withs = o.whole && !d ? withSaid(talk.draft, o.marked) : '', answers = o.marked && o.re ? answerSaid(o.re, [...talk.lines, ...(o.newest ?? [])], group, o.me) : undefined;
  const whole: Act = { id: 'whole', label: 'Photos, voice and more', glyph: 'plus', /* (pressed, it takes what's been typed with it: chat.tsx) */ ...(o.whole && o.glass ? {} : { href: wholeOf(path) }) }, about = `${path}/about`, on = !group && !!chat.people[0]?.online, face = { id: o.top?.id ?? chat.id, name: chat.name, ...(o.top?.pic ? { pic: o.top.pic } : {}) };
  // (there's a line at the top for one thing. Every chat that's drawn here is sealed, so where they are says more)
  return { title: chat.name, says: o.glass && head.said || `${head.sealed ? 'Sealed' : ''}${head.sealed && head.said ? '. ' : ''}${head.said}`, look: o.whole ? 'plain' : 'strip', parts: [
    ...(o.glass ? [{ id: 'who', k: 'faces', items: [{ id: 'who', name: chat.name, face, ...(on ? { on } : {}), href: about }] } satisfies Part] : []), ...quietly('bare', nobody), ...(items.length || earlier ? [{ id: 'talk', k: 'talk', items, ...(d?.at ? { at: d.at } : {}), ...(d?.stay ? { stay: d.stay } : {}), ...(d?.later ? { later: { id: 'later:more', label: 'Later messages' } } : {}), ...(o.marked ? { hold: holdOf(chat) } : {}), ...(earlier ? { more: { id: 'earlier', label: talk.older?.error && (d ? !d.shown.from : talk.lines.length <= o.most) ? 'The rest can’t be reached just now. Try again' : 'Earlier messages', ...(talk.older?.waiting && (d ? !d.shown.from : talk.lines.length <= o.most) ? { off: true } : {}) } } : {}) } satisfies Part] : []),
    ...(o.back ? list('newest', [{ id: 'newest', title: 'Go to the newest', glyph: 'down', press: 'newest' }]) : []), ...list('stopped', stopped(talk.lines)), ...(talk.later.length ? list('later', [{ id: 'later', title: nHeld ? `${count(nHeld, 'message')} to be sent later ${nHeld === 1 ? 'needs' : 'need'} you` : `${talk.later.length} to be sent later`, glyph: 'clock', ...(nHeld ? { tone: 'late' as const } : {}), ...(o.whole ? { press: 'later' } : { href: wholeOf(path) }) }]) : []),
    ...o.notes, ...(d?.notice ? [{ id: 'instead', k: 'note', ...d.notice } satisfies Part] : quietly('notyet', !group && chat.people[0]?.came === false && notYetSaid(chat.name))), ...(d?.notice ? [] : o.instead ? o.instead : [...(withs ? list('with', [{ id: 'with', title: withs, glyph: 'attach', press: 'whole' }]) : []), ...(o.glass ? [{ id: 'add', k: 'acts', acts: [whole] } satisfies Part] : []), ...(d?.names?.length ? [{ id: 'names', k: 'acts', acts: d.names } satisfies Part] : []), ...(d?.tray ? [d.tray] : []), { id: 'say', k: 'field', hint: group ? 'Message' : `Message ${called}`, send: 'Send', ...(text ? { text } : {}), ...(answers ? { re: { label: answers.who, ...(answers.text ? { text: answers.text } : {}), off: { id: 'answer:off', label: 'Don’t answer it', glyph: 'close' } } } : {}), ...(d?.fill ? { fill: d.fill } : {}) } satisfies Part])],
    ...(o.glass ? {} : { acts: [...(o.instead ? [] : [whole]), { id: 'about', label: 'About this chat', glyph: 'more', href: about }] }), up: { href: '/people', label: 'People' } };
}
