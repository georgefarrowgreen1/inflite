// Sending something to a chat from its own menu, worked out: what goes, who could open it there, and what can't be sent. Pure. What's sent is a copy, sealed
// on this device: when and where, what's written, what's to tick. What's only its owner's to know (a plan's notes, a booking's reference, who's asked) stays.
import type { Item } from '@inflite/contract';
import type { Card, Chat, Put } from '../chat/index.ts';
import { MOST, isFilm } from '../chat/body.ts';
import { onlyThis } from './draft.ts';
import type { Space } from './kinds.ts';
import { plainOf } from './note.ts';
import { mine } from './rights.ts';
import { dateName, dayAt, daysName, listOf, timeAt, weekdayName } from './words.ts';

/** The largest file a chat takes (services/chat/src/files.ts). */
export const BIG = 25 * 1024 * 1024;
/** How a file goes, as one that's chosen in the chat itself does (../screens/chat/photos.tsx). A picture goes smaller and without where it was taken, and one this browser can't draw isn't sent as it is instead. A film InFlite can't look through goes as a file, and is said to. */
export const putKind = (mime: string | undefined): Put['kind'] => { const m = (mime ?? '').trim().toLowerCase(); return /^image\/(?!svg)/.test(m) ? 'photo' : isFilm(m) ? 'video' : 'file'; };
export interface Way { /** 'card': what it says, as a card. 'file': a copy of the file. 'link': the thing itself, for people who are in its space */ is: 'card' | 'file' | 'link'; card?: Card }
/** What a copy is, on the line that sends it. A picture's made again as it goes, and a film loses what's said about it (../chat/film.ts): a file has in it whatever it came with. */
export const copySaid = (w: Way, i: Item) => { const kind = w.is === 'file' && i.type === 'document' ? putKind(i.data.mime) : null; return kind === 'photo' ? 'A smaller picture, without where it was taken.' : kind === 'video' ? 'The film as it is, without where it was taken.' : kind ? 'The file as it is, with any hidden details in it.' : 'What’s done to it afterwards doesn’t come back.'; };
type Around = { zone: string; now: number }; const line = (s: string | undefined, most: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
/** As a date that's still right whenever it's read: never 'tomorrow'. */
const dated = (day: string, a: Around) => `${weekdayName(day)} ${dateName(day, dayAt(a.zone, a.now))}`;
const some = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;

/** What it says, as a card, or null for what isn't sent as one. `on`: the day it was opened at, for something that comes round again. */
export function cardFor(i: Item, a: Around, on?: string): Card | null {
  const title = line(i.title, MOST.title); if (i.sealed) return null;
  switch (i.type) {
    case 'event': {
      const e = i.data.repeat && on ? onlyThis(i, on, a).item : i, poll = i.data.poll && !i.data.poll.settled ? i.data.poll.options.filter((o) => Date.parse(o.starts) > a.now) : [], place = line(i.data.location, MOST.place);
      if (poll.length > 1) return some({ is: 'times' as const, title: title || 'A plan', place, options: poll.slice(0, MOST.options).map((o) => some({ id: o.id, starts: o.starts, ends: o.ends })) });
      return e.starts ? some({ is: 'event' as const, title: title || 'A plan', starts: e.starts, ends: e.ends, zone: i.data.zone ?? a.zone, place }) : e.allDay ? some({ is: 'event' as const, title: title || 'A plan', allDay: e.allDay, zone: i.data.zone, place, notes: e.allDayUntil && e.allDayUntil > e.allDay ? `Until ${dated(e.allDayUntil, a)}` : undefined }) : null;
    }
    case 'task': return { is: 'note', title: 'To do', list: [{ t: line(i.title, MOST.line) || 'Something to do', done: !!i.data.done }] };
    case 'place': return some({ is: 'place' as const, name: title || 'A place', address: line(i.data.address, MOST.place), lat: i.data.lat, lon: i.data.lon });
    case 'document': { if (i.data.kind !== 'note' && i.data.kind !== 'list') return null; const list = (i.data.checks ?? []).map((c) => ({ t: line(c.text, MOST.line), done: c.done })).filter((c) => c.t); return some({ is: 'note' as const, title: title || (i.data.kind === 'list' ? 'A list' : 'A note'), text: plainOf(i.data.body ?? ''), list: list.length ? list : undefined }); }
    case 'trip': {
      const when = (at: string) => `${dated(dayAt(a.zone, at), a)}, ${timeAt(a.zone, at)}`, place = line(i.data.place, MOST.place);
      return some({ is: 'note' as const, title: title || 'A trip', text: [i.allDay && daysName(i.allDay, i.allDayUntil ?? i.allDay, dayAt(a.zone, a.now)), !title.includes(place) && place, ...[...i.data.parts ?? []].sort((x, y) => x.starts.localeCompare(y.starts)).map((p) => `${when(p.starts)}: ${p.title}${p.from && p.to ? `, ${p.from} to ${p.to}` : ''}`)].filter(Boolean).join('\n') });
    }
    default: return null;
  }
}
/** Every way it can go, the copy first. None: there's nothing in its menu. */
export function waysFor(i: Item, spaces: Space[], a: Around, on?: string): Way[] {
  if (i.sealed || i.type === 'message') return []; const card = cardFor(i, a, on), file = i.type === 'document' && i.data.kind === 'file' && !!i.data.file;
  // (a folder, a ride or a bill is only ever shown to those who can see it already)
  const link = !mine(i.space, spaces) && spaces.some((s) => s.id === i.space) && i.id.startsWith('itm_') ? { is: 'link' as const, card: { is: 'item' as const, id: i.id, type: i.type, title: line(i.title, MOST.title) || 'Untitled', space: i.space } } : null;
  return [...file ? [{ is: 'file' as const }] : card ? [{ is: 'card' as const, card }] : [], ...link ? [link] : []];
}
/** Why it can't go as it is, as a sentence, before anyone's chosen a chat. */
export function tooMuch(i: Item, w: Way): string | null {
  if (w.is === 'file') return i.type === 'document' && (i.data.size ?? 0) > BIG && (putKind(i.data.mime) !== 'photo' || i.data.mime === 'image/gif') ? 'A chat takes files of up to 25 MB, and this is bigger. Put it in a space you share instead.' : null;
  if (w.card?.is !== 'note') return null; const { text = '', list = [] } = w.card; return text.length > MOST.note || list.length > MOST.lines ? 'This is too long for a chat. Put it in a space you share instead.' : null;
}
/** The chats, of those chosen, with somebody in them who isn't in the space, so a link would open nothing for them. */
export function shutOut(chosen: Pick<Chat, 'id' | 'name' | 'people'>[], space: string, spaces: Space[]): string | null {
  const s = spaces.find((x) => x.id === space), out = s ? chosen.filter((c) => c.people.some((p) => !s.members.some((m) => m.account === p.account))) : chosen; if (!out.length) return null;
  return `Not everyone in ${listOf(out.map((c) => c.name))} is in ${s?.name ?? 'that space'}, so they couldn’t open it. Leave ${out.length === 1 ? 'that chat' : 'those chats'} out, or send a copy.`;
}
