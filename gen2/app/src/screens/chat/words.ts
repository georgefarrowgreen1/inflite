// A conversation in words: whose turn begins where, how the newest of yours stands, what's said in place of a message, and names in what's being
// written. Pure: each is told the zone, the time and who's who. What's inside a message in one line is the client's own (`inShort`).
import { chatDays } from '@inflite/client';
import { MOST, inShort } from '../../chat/body.ts';
import type { Body, Chat, Line, ReadBy, Them, WhoIsHere } from '../../chat/index.ts';
import { aboutNow, typingSaid, type Friend } from '../../parts/talk.ts';
import { calledIn, cap, count, dayAt, dayShort, listOf, timeAt } from '../../parts/words.ts';

type Clock = { zone: string; now: number };
export const first = (name: string) => name.trim().split(/\s+/)[0] || name;
/** To whoever writes to somebody who hasn't come yet. A message goes that long after it's sent, whether or not they've come for it. */
export const notYetSaid = (name: string) => `${first(name)} hasn’t opened the new InFlite yet. What you send will be there if they come within ${chatDays} days.`;
/** The most words a message can have, and the most files. */
export const LETTERS = MOST.words, FILES = MOST.files;

/* ---- the thread ---- */
/** A day's name, the line where they'd left off, something that happened, or what one person said without a stop. */
export type Piece = { is: 'day'; key: string; day: string } | { is: 'new'; key: string } | { is: 'note'; key: string; of: Line } | { is: 'run'; key: string; at: number; lines: Line[] };
const APART = 5 * 60e3;
/** Something of yours that nobody else has yet. */
export const isOut = (l: Line) => !!l.going && !l.got;
/** Lines in the order they're drawn: a run is one person's, each under five minutes after the last, on one day. */
export function pieces(lines: Line[], zone: string, newFrom?: string): Piece[] {
  const out: Piece[] = []; let day = '', was = 0, run: Extract<Piece, { is: 'run' }> | undefined;
  for (const l of lines) {
    // (what's waiting goes last, whatever has come since it was written)
    const at = Math.max(l.at, was), d = dayAt(zone, at); if (d !== day) { day = d; run = undefined; out.push({ is: 'day', key: `day ${d}`, day: d }); }
    if (l.id === newFrom) { run = undefined; out.push({ is: 'new', key: 'new' }); }
    if (l.happened) { run = undefined; out.push({ is: 'note', key: l.id, of: l }); }
    else if (run && run.lines[0]!.by === l.by && at - was < APART) { run.lines.push(l); run.at = at; } else out.push(run = { is: 'run', key: l.id, at, lines: [l] });
    was = at;
  }
  return out;
}

/* ---- what's said ---- */
/** Something that happened, by whoever did it. */
export function happenedSaid({ happened: h, by, name, mine }: Pick<Line, 'happened' | 'by' | 'name' | 'mine'>, me: string | undefined): string {
  if (!h) return ''; const one = mine ? 'You' : first(name), who = listOf(h.who.map((p) => p.account === me ? 'you' : first(p.name))), self = h.who.length === 1 && h.who[0]!.account === by;
  switch (h.is) {
    case 'joined': return self ? `${one} joined` : `${one} added ${who}`; case 'left': return `${one} left`; case 'out': return self ? `${one} left` : `${one} took ${who} out`;
    case 'key': return self ? mine ? 'Your key changed' : `${one}’s key changed` : `${who === 'you' ? 'Your' : `${who}’s`} key changed`; case 'named': return h.name?.trim() ? `${one} changed the name to ${h.name}` : `${one} took the name away`;
    case 'fades': return h.days && h.days < chatDays ? `Messages fade ${h.days === 1 ? 'a day' : `${h.days} days`} after they’re read` : `Messages stay for ${chatDays} days from now on`;
  }
}
/** What there is in place of words, for one that can't be shown. */
export function insteadSaid({ not, mine, name }: Pick<Line, 'not' | 'mine' | 'name'>): string {
  switch (not) { case 'back': return mine ? 'You took this back' : 'Taken back'; case 'locked': return 'This can’t be opened on this device'; case 'newer': return 'Update InFlite to read this'; case 'stranger': return `From ${name}, who nobody here added.`; case 'opening': return 'Opening it'; default: return ''; }
}
/** One in a line: over the box when it's being answered, or beside the list. */
export const lineSaid = (l: Line, me?: string): string => l.happened ? happenedSaid(l, me) : l.body ? l.files.some((f) => f.once && f.seen) && !l.body.t ? 'Photo, seen' : inShort(l.body) : insteadSaid(l);
/** Over the box: whose is being answered, and its words in a line. `lines` are all those it may be among. */
export function answerSaid(re: string, lines: Line[], group: boolean, me?: string): { who: string; text: string } { const l = lines.find((x) => x.id === re); return { who: `Answering ${!l ? 'an earlier message' : l.mine ? 'yourself' : group ? l.name : first(l.name)}`, text: l ? lineSaid(l, me) : '' }; }
/** "14:05", or with its day when that isn't today: "yesterday at 14:05", "12 December at 14:05". */
export function atSaid(at: number, { zone, now }: Clock): string { const day = dayAt(zone, at), today = dayAt(zone, now); return day === today ? timeAt(zone, at) : `${dayShort(day, today)} at ${timeAt(zone, at)}`; }
/** Under the newest of yours: how far it's got. Nothing where the message says so itself. */
export function standsSaid(l: Line, group: boolean, by: Pick<ReadBy, 'read'>, c: Clock): string {
  if (isOut(l)) return l.going!.state === 'sending' ? 'Sending' : l.going!.state === 'waiting' ? 'Waiting to send' : ''; if (!l.got) return '';
  if (group && (by.read.length || l.readBy)) { const n = by.read.length, [a, b] = by.read.map((r) => first(r.who.name)); return !n ? `Read by ${l.readBy}` : n === 1 ? `Read by ${a}` : n === 2 ? `Read by ${a} and ${b}` : `Read by ${a} and ${count(n - 1, 'other')}`; }
  if (l.got === 'read') { const at = by.read[0]?.at; return at ? `Read ${atSaid(at, c)}` : 'Read'; } return l.got === 'delivered' ? 'Delivered' : 'Sent';
}
/** "You, Tom and Ada", or how many when that's too many to say. Those that nobody here added (`who`) aren't among them until they're put right, and once they've left it's only the others. */
export function whoSaid(c: Chat, who?: WhoIsHere): string {
  const all = known(c, who).map((p) => calledIn(c.people, p.account)!); return c.over === 'left' ? all.length > 4 ? `${all.length} people` : cap(listOf(all)) : all.length > 4 ? `You and ${all.length} others` : listOf(['You', ...all]);
}
export const known = (c: Chat, who?: WhoIsHere): Them[] => c.people.filter((p) => !who?.unknown.some((x) => x.account === p.account));
/** Under the name at the top. While who's here isn't right it isn't said to be sealed, as it can't be known for whom. */
export function headSaid(c: Chat, typing: string[], clock: Clock, who?: WhoIsHere): { sealed: boolean; said: string } {
  if (who?.state === 'wrong' && !c.over) return { sealed: false, said: 'Check who’s here' };
  return { sealed: true, said: typing.length && !c.over ? typingSaid(typing) : c.kind === 'group' ? whoSaid(c, who) : c.people[0] && !c.over ? aboutNow(c.people[0] as unknown as Friend, clock) : '' };
}
/** What there is to copy of several, each with who said it. */
export const copied = (lines: Line[], c: Clock): string => { const said = lines.filter((l) => l.body?.t); return said.length === 1 ? said[0]!.body!.t! : said.map((l) => `${l.name}, ${atSaid(l.at, c)}: ${l.body!.t}`).join('\n'); };

/* ---- what can be done with one ---- */
/** Those of its files that can be put on this device. */
export const keepable = (l: Line) => l.files.filter((f) => !f.once && !f.gone);
/** Whether there are words in it to change, or a picture to put some to. */
export const canEdit = (l: Line) => l.can.edit && !l.body?.card && (!!l.body?.t || l.files.every((f) => f.kind === 'photo' || f.kind === 'video') && !l.files.some((f) => f.once));
/** Whether one that hasn't gone can still be kept from going. (One InFlite wouldn't have says what to do about it itself.) */
export const canStop = (l: Line) => isOut(l) && (l.going!.state === 'waiting' || l.going!.why === 'key' || l.going!.why === 'who');

/* ---- links ---- */
/** A message that's only a link: the site's own name, the rest of it, and where in InFlite it goes when it's one of ours. Null for anything else, and for one that has a name before its site, which is somebody pretending. */
export function bareLink(t: string, home: string): { href: string; site: string; rest: string; path?: string } | null {
  const s = t.trim(); if (!/^https?:\/\/\S+$/i.test(s)) return null; let u: URL; try { u = new URL(s); } catch { return null; } if (u.username || u.password) return null;
  const rest = `${u.port ? `:${u.port}` : ''}${u.pathname === '/' && !u.search && !u.hash ? '' : `${u.pathname}${u.search}${u.hash}`}`; return { href: u.href, site: u.hostname.replace(/^www\./, ''), rest: rest.length > 80 ? `${rest.slice(0, 79)}…` : rest, ...(u.origin === home && !u.pathname.startsWith('//') ? { path: `${u.pathname}${u.search}${u.hash}` } : {}) };
}
/** The item an address in InFlite opens. */
export const itemIn = (path: string | undefined): string | null => /^\/(?:item|note|list|file|trip|people|library\/folder)\/(itm_[\w-]+)\/?(?:[?#]|$)/.exec(path ?? '')?.[1] ?? null;

/* ---- names in what's being written ---- */
export type Named = NonNullable<Body['at']>[number];
/** What's after an @ that's being written, with the cursor at its end. */
export function naming(t: string, at: number): { from: number; q: string } | null { const m = /(?:^|[\s(“"])@([^\s@]{0,30}(?: [^\s@]{1,30})?)$/.exec(t.slice(0, at)); return m ? { from: at - m[1]!.length - 1, q: m[1]!.toLocaleLowerCase('en') } : null; }
/** Whoever that could be. Theirs is any of their names, from its beginning. */
export const couldBe = (all: Them[], q: string): Them[] => all.filter((p) => { const n = p.name.toLocaleLowerCase('en'); return n.startsWith(q) || !q.includes(' ') && n.split(/\s+/).some((w) => w.startsWith(q)) || !!p.handle?.startsWith(q); }).slice(0, 5);
/** Where each name is once the words have changed. One that's been written in isn't a name any more. */
export function moved(at: Named[], was: string, now: string): Named[] {
  if (!at.length || was === now) return at; let a = 0, z = 0; const most = Math.min(was.length, now.length); while (a < most && was[a] === now[a]) a++; while (z < most - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
  const end = was.length - z, by = now.length - was.length; return at.flatMap((n) => n.to <= a ? [n] : n.from >= end ? [{ ...n, from: n.from + by, to: n.to + by }] : []);
}
/** Someone's words, cut where there's a name in them. */
export function parted(t: string, at: Named[] = []): { t: string; who?: string }[] {
  const out: { t: string; who?: string }[] = []; let i = 0; for (const n of at) { if (n.from < i || n.to > t.length) continue; if (n.from > i) out.push({ t: t.slice(i, n.from) }); out.push({ t: t.slice(n.from, n.to), who: n.who }); i = n.to; } if (i < t.length) out.push({ t: t.slice(i) }); return out;
}

/** The first of the newest `unread` of theirs, when they're all here. */
export function newOf(lines: Line[], unread: number): string | undefined { const theirs = lines.filter((l) => !l.mine && !l.happened && l.not !== 'back'); return unread > 0 && theirs.length >= unread ? theirs.at(-unread)!.id : undefined; }
