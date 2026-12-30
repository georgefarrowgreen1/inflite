// What Mail works out for itself: when "later" is, who an answer goes to, what's an address, and what a list looks like
// while a change is on its way. Pure: nothing here asks InFlite, the page or the clock.
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { removedSaid } from './removed.ts';
import { addDays, dayAt, dayShort, daysFrom, instantOn, sizeName, timeAt, weekday, weekdayName } from './words.ts';

export type Row = AnswerOf<'mail.list'>['threads'][number];
export type Letter = AnswerOf<'mail.thread'>['messages'][number];
export type Found = Row['found'][number];
export type Changes = NonNullable<BodyOf<'mail.change'>>;
export interface Who { name: string; address: string }

/* ---- boxes ---- */
export type Box = 'inbox' | 'later' | 'sent' | 'drafts' | 'archive' | 'spam' | 'bin';
export const BOXES: Record<Box, { name: string; none: string; next: string }> = {
  inbox: { name: 'Inbox', none: 'You’re up to date', next: 'New mail comes here. What you’ve dealt with is in Archive.' },
  later: { name: 'Later', none: 'Nothing’s waiting for later', next: 'Choose Later on a message and it comes back to your inbox when you say.' },
  sent: { name: 'Sent', none: 'Nothing sent yet', next: 'What you send is kept here.' },
  drafts: { name: 'Drafts', none: 'No drafts', next: 'A message you’ve begun is kept here, on every device, until you send it.' },
  archive: { name: 'Archive', none: 'Nothing in your archive', next: 'Archive a message when you’ve finished with it. It’s still here when you search.' },
  spam: { name: 'Spam', none: 'No spam', next: 'What looks like junk is put here, away from your inbox.' },
  // (it's the one Bin, narrowed to mail, so it never says that it's empty itself)
  bin: { name: 'Bin', none: '', next: '' },
};
export const boxOf = (s: string | undefined): Box => s && Object.hasOwn(BOXES, s) ? s as Box : 'inbox';
/** What a list can be of: a box, or the inbox's updates, which have an address of their own. (The inbox itself is people's mail, once there are any updates.) */
export type Listing = Box | 'updates';
export const LISTINGS: Record<Listing, { name: string; none: string; next: string }> = { ...BOXES, updates: { name: 'Updates', none: 'No updates', next: 'Newsletters, receipts and the like will be here, away from people.' } };
export const listingOf = (s: string | undefined): Listing => s === 'updates' ? s : boxOf(s);
/** The box a list is of, which is what decides what can be done there, and what to ask mail for. `parted`: whether updates are kept apart. */
export const inBox = (l: Listing): Box => l === 'updates' ? 'inbox' : l, askOf = (l: Listing, parted = true): { box: Box; sort?: 'people' | 'updates' } => ({ box: inBox(l), ...(l === 'updates' ? { sort: 'updates' as const } : l === 'inbox' && parted ? { sort: 'people' as const } : {}) });
/** What of a list to show, when it isn't everything, and what's said when that's nothing. */
export type Show = 'unread' | 'flagged' | 'files';
export const SHOWS: Record<Show, { name: string; none: string; next?: string }> = { unread: { name: 'Unread', none: 'Nothing unread' }, flagged: { name: 'Flagged', none: 'Nothing flagged', next: 'Flag something to keep it to hand.' }, files: { name: 'With files', none: 'Nothing with files' } };
/** The ones worth offering in a box: what you wrote is never new to you, and a draft is only waiting to be finished. */
export const showsIn = (box: Box): Show[] => box === 'drafts' ? [] : box === 'sent' ? ['flagged', 'files'] : ['unread', 'flagged', 'files'];
export const isShown = (r: Pick<Row, 'unread' | 'flag' | 'files'>, show: Show | null) => !show || (show === 'unread' ? r.unread : show === 'flagged' ? !!r.flag : r.files > 0);
/** Whether a search already says where to look, so that nobody's told how who knows. */
export const narrowed = (q: string) => /(?:^|\s)(?:from|to|file|has|is|before|after|in):\S/i.test(q);
/** Where a box is, for one address when there are several. */
export const boxHref = (box: Listing, mailbox?: string) => box === 'bin' ? '/bin?kind=mail' : `${box === 'inbox' ? '/mail' : `/mail/box/${box}`}${mailbox ? `?at=${encodeURIComponent(mailbox)}` : ''}`;
/** What each box lets you do with what's in it. */
export type Doing = 'archive' | 'inbox' | 'later' | 'bin' | 'spam' | 'unread' | 'read';
export function doings(row: Pick<Row, 'unread' | 'later' | 'id'>, box: Box): Doing[] {
  if (box === 'drafts') return ['bin']; const seen: Doing = row.unread ? 'read' : 'unread';
  if (box === 'spam') return ['inbox', 'bin'];
  return [...(box === 'archive' ? ['inbox' as const] : box === 'later' ? ['inbox' as const, 'archive' as const] : ['archive' as const]), 'later', 'bin', seen, ...(box === 'sent' ? [] : ['spam' as const])];
}
/** The same, with what's in its menu besides. A flag goes on whatever can be found again, and only your own last word can be waited on. */
export type Act = Doing | 'flag' | 'unflag' | 'chase';
export function acts(row: Pick<Row, 'unread' | 'later' | 'id' | 'flag'>, box: Box, mine = false): Act[] { const all = doings(row, box); return box === 'drafts' || box === 'spam' || box === 'bin' ? all : [...all, row.flag ? 'unflag' : 'flag', ...(mine ? ['chase' as const] : [])]; }
/** What to ask for. (One that's waiting is in the inbox already: it only has to stop waiting.) */
export const changesOf = (what: Act, box: Box, at: string | null = null): Changes => what === 'flag' || what === 'unflag' ? { flag: what === 'flag' } : what === 'chase' ? { chase: at } : what === 'later' || (what === 'inbox' && box === 'later') ? { later: at } : what === 'unread' || what === 'read' ? { unread: what === 'unread' } : { box: what };

/* ---- later ---- */
export interface Later { id: string; label: string; at: string; say: string }
/** The times worth offering now, soonest first, none of them twice. */
export function laters(now: number, zone: string): Later[] {
  const today = dayAt(zone, now), clock = timeAt(zone, now), d = weekday(today), all: [string, string, string, string][] = [];
  if (clock < '16:00') all.push(['today', 'This evening', today, '18:00']);
  // (after midnight, "tomorrow" is the morning that's coming)
  if (clock < '05:00') all.push(['morning', 'This morning', today, '08:00']); else all.push(['tomorrow', 'Tomorrow morning', addDays(today, 1), '08:00']);
  if (d < 5) all.push(['weekend', 'This weekend', addDays(today, 6 - d), '09:00']); if (d !== 7) all.push(['week', 'Next week', addDays(today, 8 - d), '08:00']);
  return all.map(([id, label, day, time]) => ({ id, label, at: instantOn(zone, day, time), say: whenIs(instantOn(zone, day, time), now, zone) })).filter((x) => Date.parse(x.at) > now + 60e3).sort((a, b) => a.at < b.at ? -1 : 1);
}
/** When to say that nobody's answered: a morning, since that's when something's done about it. */
export const chases = (now: number, zone: string): Later[] => ([['day', 'Tomorrow', 1], ['days', 'In 3 days', 3], ['week', 'In a week', 7]] as const).map(([id, label, n]) => { const at = instantOn(zone, addDays(dayAt(zone, now), n), MORNING); return { id, label, at, say: whenIs(at, now, zone) }; });
const MORNING = '08:00';
/** "on Friday", "tomorrow", "on 4 January at 18:00": when they'll be told, in a sentence. A morning goes without saying. */
export const toldSaid = (at: string, now: number, zone: string) => { const day = dayShort(dayAt(zone, at), dayAt(zone, now)), time = timeAt(zone, at); return `${/^to/.test(day) ? '' : 'on '}${day}${time === MORNING ? '' : ` at ${time}`}`; };
/** Under a name like "Tomorrow morning", the day it is: "Thursday at 08:00", "30 December at 08:00", or for today only "At 18:00". */
const whenIs = (at: string, now: number, zone: string) => { const day = dayAt(zone, at), today = dayAt(zone, now), n = daysFrom(today, day), time = timeAt(zone, at); return n < 1 ? `At ${time}` : `${n < 7 ? weekdayName(day) : dayShort(day, today)} at ${time}`; };
/** "tomorrow at 08:00" */
export const laterSaid = (at: string, now: number, zone: string) => `${dayShort(dayAt(zone, at), dayAt(zone, now))} at ${timeAt(zone, at)}`;

/* ---- names and addresses ---- */
// (marks that turn the writing round, or can't be seen: a name made with them reads as one it isn't)
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g, RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
/** Someone else's words on one line, with nothing in them that changes how what's round them reads. */
export function plain(s: string): string { const t = s.replace(HIDDEN, ' ').replace(/ {2,}/g, ' ').trim(); return RTL.test(t) ? `\u2068${t}\u2069` : t; }
export const nameOf = (w: Who) => plain(w.name) || plain(w.address) || 'Unknown sender';
/** The first name, for a list of several. */
export const shortName = (w: Who) => plain(w.name).split(' ')[0] || plain(w.address) || 'someone';
// (the contract's own test of an address, so that nothing's sent only to be refused)
const ADDRESS = /^(?!\.)(?!.*\.\.)([a-z0-9_'+\-.]*)[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i;
export const isAddress = (s: string) => s.length <= 320 && ADDRESS.test(s);
/** What someone typed or pasted, as people: `Maya <maya@…>, tom@…`. What isn't an address keeps its words, so that it can be put right. */
export function people(s: string): Who[] {
  const parts = s.match(/(?:"[^"]*"|<[^>]*>|[^,;\n"<])+/g) ?? [], out: Who[] = [];
  for (const p of parts) {
    const t = p.trim(), m = /^(.*?)<([^<>]*)>$/s.exec(t); if (!t) continue;
    if (m) out.push({ name: plain(m[1]!.replaceAll('"', '')), address: m[2]!.trim() }); else if (/\s/.test(t) && t.split(/\s+/).every(isAddress)) out.push(...t.split(/\s+/).map((address) => ({ name: '', address }))); else out.push({ name: '', address: t.replace(/^mailto:/i, '') });
  } return out;
}
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Each address once, the first time it comes. */
export const once = (all: Who[]) => all.filter((w, i) => all.findIndex((x) => same(x.address, w.address)) === i);

/* ---- answering ---- */
const RE = /^(?:re|aw|sv|antw)\s*(?:\[\d+\])?:\s*/i, FWD = /^(?:fwd?|wg|vs|tr)\s*:\s*/i;
export const reSubject = (s: string) => RE.test(s) ? s : `Re: ${s}`.trim(), fwdSubject = (s: string) => FWD.test(s) ? s : `Fwd: ${s}`.trim();
/** Who an answer goes to. Answering your own goes to whoever it was sent to; you're never one of them. */
export function answerTo(m: Pick<Letter, 'from' | 'to' | 'cc' | 'replyTo' | 'state' | 'proved'>, own: string[], all: boolean): { to: Who[]; cc: Who[] } {
  const mine = (w: Who) => own.some((a) => same(a, w.address)), sent = m.state !== 'received' || (mine(m.from) && !!m.proved), first = sent ? m.to : [m.replyTo ? { name: m.replyTo === m.from.address ? m.from.name : '', address: m.replyTo } : m.from];
  const to = once(first.filter((w) => w.address && !mine(w))); if (!to.length) to.push(...first.slice(0, 1));
  const rest = all ? once([...(sent ? [] : m.to), ...m.cc]).filter((w) => w.address && !mine(w) && !to.some((x) => same(x.address, w.address))) : []; return { to, cc: rest };
}
/** Whether answering everyone is any different from answering one. */
export const manyIn = (m: Letter, own: string[]) => { const a = answerTo(m, own, true); return a.to.length + a.cc.length > 1; };

/* ---- what's being written ---- */
export interface Piece { id: string; name: string; mime: string; size: number }
export interface Draft { id: string; from: string; to: Who[]; cc: Who[]; bcc: Who[]; subject: string; html: string; text: string; reply?: string; quote?: 'none' | 'reply' | 'forward'; files: Piece[]; /** when to say that nobody has answered it */ chase?: string; /** false: without the signature */ sign?: false; /** something to come to, that's in it as a card */ plan?: BodyOf<'mail.send'>['plan']; /** what the older Mail calls it, when it waited to be sent there. InFlite keeps that itself */ older?: string; /** which version InFlite had when this was written over it: when that was kept. None, for one it hasn't had */ was?: string; /** this piece of writing's own name on this device, which it's followed by (post.ts) */ line?: string }
export const MOST = 18 * 1024 * 1024;
export const blank = (id: string, over: Partial<Draft> = {}): Draft => ({ id, from: '', to: [], cc: [], bcc: [], subject: '', html: '', text: '', files: [], ...over });
/** An answer to a message, or the message passed on: its files go with it then. */
export function answer(id: string, m: Letter, how: 'reply' | 'all' | 'forward', subject: string, own: string[]): Draft {
  // (from the address it came to, where that's known: it may be in neither To nor Cc)
  const from = own.find((a) => m.came && same(a, m.came)) ?? [...m.to, ...m.cc].find((w) => own.some((a) => same(a, w.address)))?.address ?? (own.some((a) => same(a, m.from.address)) ? m.from.address : '');
  if (how === 'forward') return blank(id, { from, subject: fwdSubject(subject), reply: m.id, quote: 'forward', files: m.files.map(({ id: f, name, mime, size }) => ({ id: f, name, mime, size })) });
  return blank(id, { from, ...answerTo(m, own, how === 'all'), subject: reSubject(subject), reply: m.id, quote: 'reply' });
}
/** One that was kept, taken back, or begun on another device. */
export const reopened = (m: Letter): Draft => ({ id: m.id, was: m.at, from: m.from.address, to: m.to, cc: m.cc, bcc: m.bcc ?? [], subject: m.subject ?? '', html: m.html ?? '', text: m.text, ...(m.reply ? { reply: m.reply, quote: m.quote ?? 'reply' } : {}), files: m.files, ...(m.chase ? { chase: m.chase } : {}), ...(m.sign === false ? { sign: false as const } : {}), ...(m.plan ? { plan: m.plan } : {}), ...(m.older ? { older: m.older } : {}) });
/** Something to write to, from an address: `mailto:` and a person's Email both come here. */
export const asked = (id: string, q: Record<string, string>): Draft => blank(id, { to: once(people(q.to ?? '')), cc: once(people(q.cc ?? '')), bcc: once(people(q.bcc ?? '')), subject: plain(q.subject ?? '').slice(0, 500), text: (q.body ?? '').slice(0, 20_000), html: (q.body ?? '').slice(0, 20_000).split('\n').map((l) => `<p>${escaped(l) || '<br>'}</p>`).join('') });
export const escaped = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Formatting worth sending as it is. Words alone are laid out by InFlite, which does it better. */
export const formatted = (html: string) => /<(?:b|i|u|a|ul|ol|blockquote)[\s>]/i.test(html);
/** Nothing in it yet that anyone would miss. */
export const untouched = (d: Draft) => !d.text.trim() && !d.plan && !d.files.length && !formatted(d.html);
/** What's sent, or kept. A draft can have half an address in it; that's left on this device. */
export function bodyOf(d: Draft): BodyOf<'mail.send'> {
  const list = (all: Who[]) => once(all).map((w) => w.address).filter(isAddress);
  return { id: d.id, ...(d.from ? { from: d.from } : {}), to: list(d.to), cc: list(d.cc), bcc: list(d.bcc), subject: d.subject.slice(0, 500), text: d.text.slice(0, 400_000), ...(formatted(d.html) ? { html: d.html.slice(0, 800_000) } : {}), ...(d.reply ? { reply: d.reply, quote: d.quote ?? 'reply' } : {}), files: d.files.map((f) => f.id), ...(d.chase ? { chase: d.chase } : {}), ...(d.sign === false ? { sign: false } : {}), ...(d.plan ? { plan: d.plan } : {}), ...(d.was ? { was: d.was } : {}) };
}
export interface Wrong { to?: string; files?: string; words?: string }
/** Why it can't be sent as it is, where it can be put right. Empty when it can. */
export function check(d: Draft): Wrong {
  const w: Wrong = {}, all = [...d.to, ...d.cc, ...d.bcc], bad = all.find((x) => !isAddress(x.address)), size = d.files.reduce((n, f) => n + f.size, 0);
  if (bad) w.to = `“${plain(bad.address).slice(0, 60)}” isn’t an email address.`; else if (!all.length) w.to = 'Add someone to send it to.'; else if (all.length > 50) w.to = 'A message can go to 50 people at most.';
  if (size > MOST) w.files = `The files come to ${sizeName(size)}. The most that can go by mail is 18 MB.`; else if (d.files.length > 20) w.files = 'A message can have 20 files at most.';
  if (d.text.length > 400_000 || d.html.length > 800_000) w.words = 'It’s too long to send. Put some of it in a file.'; return w;
}
/** Which of these there's room for, and why the rest were left out. */
export function room<T extends { name: string; size: number }>(had: { size: number }[], files: T[]): { fit: T[]; why: string } {
  let left = MOST - had.reduce((n, f) => n + f.size, 0), n = had.length; const fit: T[] = [], out: string[] = [];
  for (const f of files) if (!f.size) out.push(`“${plain(f.name)}” is empty.`); else if (f.size > MOST) out.push(`“${plain(f.name)}” is ${sizeName(f.size)}. The most that can go by mail is 18 MB, so share it from your Library.`); else if (f.size > left || n >= 20) out.push(n >= 20 ? 'A message can have 20 files at most.' : `There isn’t room for “${plain(f.name)}”. All the files together can be 18 MB.`); else { fit.push(f); left -= f.size; n++; }
  return { fit, why: [...new Set(out)].slice(0, 2).join(' ') };
}

/* ---- reading plain words ---- */
/** What someone wrote, and what they were answering under it. */
export function said(text: string): { words: string; quoted: string } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n'); let end = lines.length; while (end && !lines[end - 1]!.trim()) end--;
  let i = end; while (i && (/^>/.test(lines[i - 1]!) || !lines[i - 1]!.trim())) i--; if (!lines.slice(i, end).some((l) => /^>/.test(l))) return { words: lines.slice(0, end).join('\n'), quoted: '' };
  // ("On 3 November Maya wrote:", which some programs break in two)
  for (const n of [1, 2]) if (i >= n && /^On\b[\s\S]{4,400}\bwrote:\s*$/.test(lines.slice(i - n, i).join('\n').trim())) { i -= n; break; }
  const words = lines.slice(0, i).join('\n').trimEnd(); return words ? { words, quoted: lines.slice(i, end).join('\n') } : { words: lines.slice(0, end).join('\n'), quoted: '' };
}
/** Why a sender should be looked at twice; null when there's nothing to say. */
/** Who it's from, as far as that's true: one that borrowed a name has the place it came from instead. */
export const siteIn = (address: string) => plain(address.split('@').at(-1) ?? '') || 'Unknown sender';
type Wary = NonNullable<Letter['wary']>;
/** What's wrong with it, under its sender: one short line. Nothing for someone new, or a name that's only the same as somebody else's. */
export const waryOf = (m: Pick<Letter, 'wary'>): Wary | null => m.wary && m.wary.is !== 'namesake' ? m.wary : null;
export const warySaid = (w: Wary): string => w.is === 'borrowed' ? `Not ${plain(w.who ?? 'who it says')}, though it says so` : w.is === 'alike' ? `Not ${plain(w.who ?? 'who it says')}, though it looks like it` : w.is === 'unproved' ? 'It may not be from them at all' : w.is === 'file' ? 'There’s a program hidden in this' : 'Nobody you know, asking for money or a sign-in';
export const newSaid = (m: Pick<Letter, 'wary'>): string => m.wary?.is === 'namesake' ? `New to you. Not the address ${plain(m.wary.who ?? 'they')} uses` : 'New to you';
/** A letter in one line, wherever it's found among other things: who it's from, and what the guard makes of it before what it's about. One that isn't who it says is called by where it came from. */
export const foundAs = (r: Pick<Row, 'from' | 'address' | 'subject' | 'preview' | 'labels' | 'wary'>): { from: string; says: string } => ({ from: r.wary ? siteIn(r.address) : plain(r.from) || plain(r.address) || 'Mail', says: `${r.wary ? 'Not who it says: ' : r.labels.includes('Unverified') ? 'Unverified: ' : ''}${plain(r.subject) || plain(r.preview)}` });
export const doubt = (row: Pick<Row, 'labels'>, m: Pick<Letter, 'from'>) => row.labels.includes('Unverified') ? `InFlite couldn’t prove this came from ${plain(m.from.address) || 'who it says'}. Don’t open its links or pay anything until you’ve checked with them another way.` : null;

/* ---- a list, while changes are on their way ---- */
export interface Moving { thread: string; body: Changes }
/** Many marked as read at once, or some of them unread again. `until`: when they looked, so that what's come since is left alone. */
export type Reading = BodyOf<'mail.read'>;
const readBy = (x: Reading, r: Row, box: Box, at?: string) => x.threads ? x.threads.includes(r.id) : box === 'inbox' && (!x.mailbox || x.mailbox === at) && Date.parse(r.at) <= Date.parse(x.until) && (!x.sort || !!r.news === (x.sort === 'updates'));
/** The list as it'll be once what's been asked for is done, in the order it was asked. `at`: whose list, when it's one address's. */
export function settled(rows: Row[], box: Box, moving: (Moving | { body: Reading })[], now: number, at?: string): Row[] {
  if (!moving.length) return rows; const by = new Map<string, Changes>(), all = moving.some((m) => !('thread' in m));
  if (!all) for (const m of moving as Moving[]) by.set(m.thread, { ...by.get(m.thread), ...m.body });
  else for (const r of rows) { let b: Changes | undefined; for (const m of moving) if ('thread' in m ? m.thread === r.id : readBy(m.body, r, box, at)) b = { ...b, ...('thread' in m ? m.body : { unread: !!m.body.unread }) }; if (b) by.set(r.id, b); }
  return rows.flatMap((r) => {
    const b = by.get(r.id); if (!b) return [r]; const later = b.later === undefined ? r.later : b.later ?? undefined, waits = !!later && Date.parse(later) > now;
    if (b.box && b.box !== box && !(box === 'later' && b.box === 'inbox' && waits)) return []; if (box === 'inbox' && waits) return []; if (box === 'later' && !waits) return [];
    const { later: _, waits: __, ...rest } = r, asks = b.chase === undefined ? r.waits : b.chase ?? undefined; return [{ ...rest, unread: b.unread ?? r.unread, ...(b.flag === undefined ? {} : { flag: b.flag }), ...(later ? { later } : {}), ...(asks ? { waits: asks } : {}) }];
  });
}
/** How much is unread among people's and among updates, once what's on its way is done. `rows`: those listed, as InFlite has them. All of a list being marked is all but what's come since, which is on it. */
export function unreadLeft(split: { people: number; updates: number }, rows: Row[], moving: (Moving | { body: Reading })[], now: number): { people: number; updates: number } {
  const of = (sort: 'people' | 'updates') => { const mine = rows.filter((r) => !!r.news === (sort === 'updates')), n = (all: Row[]) => all.filter((r) => r.unread).length, left = n(settled(mine, 'inbox', moving, now)); return moving.some((m) => !('thread' in m) && !m.body.unread && !m.body.threads && !m.body.mailbox && (m.body.sort ?? sort) === sort) ? left : Math.max(0, split[sort] - n(mine) + left); };
  return { people: of('people'), updates: of('updates') };
}
/** What to show once some have gone: the one after, or the one before when there's none. */
export function nextAfter(ids: string[], gone: string[], at: string): string | null {
  const i = ids.indexOf(at); if (i < 0) return null; const left = (all: string[]) => all.find((x) => !gone.includes(x) && x !== at) ?? null; return left(ids.slice(i + 1)) ?? left(ids.slice(0, i).reverse());
}
/** What puts a conversation back as it was. A time that's gone by since is let go. */
export const backTo = (was: AnswerOf<'mail.change'>['before'], did: Changes, now: number): Changes => ({ ...(did.unread === undefined ? {} : { unread: was.unread }), ...(did.box || did.later !== undefined ? { box: was.box as Changes['box'], later: was.later && Date.parse(was.later) > now ? was.later : null } : {}), ...(did.flag === undefined ? {} : { flag: !!was.flag }), ...(did.chase === undefined ? {} : { chase: was.chase && Date.parse(was.chase) > now ? was.chase : null }) });
export const doneSaid = (d: Changes, n: number, when = ''): string => { const it = n === 1 ? '' : `${n} `; return d.later ? `${it ? `${it}put off` : 'Put off'} until ${when}` : d.box === 'archive' ? (it ? `${it}archived` : 'Archived') : d.box === 'bin' ? removedSaid(it ? `${it}messages` : 'The message', n) : d.box === 'spam' ? (it ? `${it}marked as spam` : 'Marked as spam') : d.box === 'back' ? (it ? `${it}put back` : 'Put back') : d.box === 'inbox' || d.later === null ? (it ? `${it}back in your inbox` : 'Back in your inbox') : d.flag !== undefined ? (d.flag ? (it ? `${it}flagged` : 'Flagged') : it ? `${it}no longer flagged` : 'Flag taken off') : d.chase !== undefined ? (d.chase ? `You’ll be told ${when} if nobody answers` : 'You won’t be told') : d.unread ? (it ? `${it}marked as unread` : 'Marked as unread') : (it ? `${it}marked as read` : 'Marked as read'); };

/* ---- the keyboard ---- */
export type Key = 'next' | 'before' | 'open' | 'archive' | 'later' | 'bin' | 'spam' | 'unread' | 'reply' | 'all' | 'forward' | 'new' | 'search' | 'choose' | 'help' | 'flag' | 'readall';
export const KEYS: [string, Key, string][] = [['j', 'next', 'Next message'], ['k', 'before', 'Message before'], ['e', 'archive', 'Archive'], ['l', 'later', 'Later'], ['#', 'bin', 'Bin'], ['!', 'spam', 'Spam'], ['u', 'unread', 'Read or unread'], ['s', 'flag', 'Flag, or take it off'], ['r', 'reply', 'Reply'], ['a', 'all', 'Reply to everyone'], ['f', 'forward', 'Forward'], ['c', 'new', 'New message'], ['x', 'choose', 'Choose several'], ['i', 'readall', 'Mark all as read'], ['/', 'search', 'Search'], ['?', 'help', 'These keys']];
/** What a key asks for, when nothing else wants it. */
export const keyOf = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; isComposing?: boolean }): Key | null => e.ctrlKey || e.metaKey || e.altKey || e.isComposing ? null : e.key === 'Delete' ? 'bin' : KEYS.find(([k]) => k === (e.key.length === 1 ? e.key.toLowerCase() : e.key))?.[1] ?? null;

/* ---- the first address ---- */
/** The name in what's been typed, which may be the whole address. */
export const claimed = (s: string): string => s.trim().toLowerCase().replace(/@.*$/, '');
/** Why it can't be one, before anyone's asked. */
export const claimable = (s: string): string => { const t = claimed(s); return !t ? 'Choose a name.' : !/^[a-z0-9.-]+$/.test(t) ? 'Use letters, numbers, dots and dashes.' : t.length < 3 ? 'Use at least three letters or numbers.' : t.length > 30 ? 'Use 30 letters at most.' : !/^[a-z0-9].*[a-z0-9]$/.test(t) ? 'Begin and end with a letter or a number.' : ''; };

/* ---- what became of what was found ---- */
interface Thing { id: string; type: string; ref?: string; data: unknown }
/** The item a finding became: itself, one time of something that repeats, or the trip it's part of. */
export function itemOf<T extends Thing>(all: T[], f: Pick<Found, 'ref'>): T | null {
  const { ref } = f; if (!ref) return null; const id = ref.slice(ref.indexOf(':') + 1).slice(0, 40);
  return all.find((i) => i.ref === ref) ?? all.find((i) => i.ref?.startsWith(`${ref}~`)) ?? all.find((i) => i.type === 'trip' && ((i.data as { parts?: { id: string }[] }).parts ?? []).some((p) => p.id === id)) ?? null;
}
