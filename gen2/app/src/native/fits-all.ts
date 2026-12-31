// All: today's one answer and what's next, their week and their shape as pictures, and further down a way to everything else there is. Pure.
import type { FitBrief } from '@inflite/contract';
import { usedOf } from '../parts/fit/workout.ts';
import { cap, count, daysFrom, timeAt } from '../parts/words.ts';
import { bestFor } from '../screens/fitness/season-words.ts';
import { list } from './bits.ts';
import type { Answered, FitsAsk, FitsMade } from './fits-paper.ts';
import { askedSaid, fitBits, onDay, short, shorter, word } from './fits-week.ts';
import { doorsOf, outsOf } from './front-bits.ts';
import { acts } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { FitsAll } from './parts-fits.ts';
import type { Door } from './parts-front.ts';

/** What's behind Change, beside today's session. None where there's nothing about the session to change: saying how they feel is on Ready then. */
export function changesOf(day: Answered): Act[] {
  if (!day.next || day.next.over) return []; const all = [...day.can, ...day.corner], of = (id: string) => all.find((x) => x.id === id), its = [of('change'), of('move'), of('send')].filter((x) => !!x).map((x) => x.id === 'change' ? { ...x, label: 'Change it' } : x), say = sayOf(day); return its.length && say ? [...its, say] : its;
}
/** A way to say how they are, or to say it again: only where it can be said, and while they aren't already. */
export const sayOf = (day: Answered): Act | undefined => { const x = day.corner.find((c) => c.id === 'say'); return x && { ...x, label: x.label === 'Change it' ? 'Change how you feel' : 'Say how you feel' }; };

/** Today's one answer, the same on All, on Ready and in the bar. With something done and more of today's still to come, it isn't today done. */
export function titleOf({ a, day }: Pick<FitsAsk, 'a' | 'day'>): string {
  if (!day.did.length || !day.next || day.next.over) return day.said.title; const to = a.week?.find((d) => d.date === a.today)?.lines.filter((l) => l.state === 'ahead').length; return `${cap(word(day.did.length))} done, ${to ? word(to) : 'more'} to go`;
}
/** Today in a line. A session is its name and when, and what it's like out only where that's when it is: the best hours were found without looking at it. `sky`: nothing of that where it's kept (./fits-kept.ts), as it's soon out of date. */
export function lineOf({ a, day }: FitsAsk, sky = true): string | undefined {
  const { next } = day, said = { ...day.said, says: day.said.says && shorter(day.said.says) }, s = next && !next.over ? next.s : null; if (said.mood === 'race') return a.f.race && said.says && said.says !== a.f.race.name ? `${a.f.race.name}. ${said.says}` : said.says; if (!s) return said.says;
  const { best, session, off } = a.f.today, at = s.starts ? timeAt(a.zone, s.starts) : '', named = `${s.workout.name}${at && ` at ${at}`}.`; if (session?.id === s.id && session.eased) return [said.says, at && `It’s at ${at}.`].filter(Boolean).join(' '); if (off && said.says) return `${said.says} ${named}`;
  const its = sky && session?.id === s.id ? bestFor(a.f, s, a.zone, a.now) : null; if (!its || !best) return named; const from = s.starts ? Date.parse(s.starts) : NaN, inside = from >= Date.parse(best.from) && from + s.is.minutes * 6e4 <= Date.parse(best.to), like = its.say.split(': ').slice(1).join(': '); return `${named} ${cap(inside && like ? like : its.say)}`;
}
function nextOf({ a, day }: FitsAsk): FitsAll['next'] {
  const { next } = day; if (!next) return undefined; const { s, over } = next, n = usedOf(a.f.numbers), start = over ? undefined : day.can.find((x) => x.kind === 'go'), more = changesOf(day), says = askedSaid(s.workout, n, Math.round(s.is.minutes));
  const all: Act[] = [...(start ? [{ ...start, label: start.label === 'Start' ? `Start, ${short(Math.round(s.is.minutes))}` : start.label, glyph: 'play' }] : []), ...(more.length ? [{ id: 'more', label: 'Change', acts: more }] : [])];
  return { ...(over ? { over } : {}), name: s.workout.name, time: short(Math.round(s.is.minutes)), says: over ? `${over}, ${says}` : says, href: `/fitness/session/${s.id}`, bits: fitBits(s.workout, n), ...(all.length ? { acts: all } : {}) };
}
/** What can be done today that isn't beside a session drawn above it. Ill or hurt there's no Start: a gentle one that's still planned is a way to its own page, and a hard one is only to be changed. */
function todayActs({ a, day }: FitsAsk): Act[] {
  const kind = a.f.today.off?.kind, s = a.f.today.session, drawn = day.next && !day.next.over; if (drawn) return day.can.filter((x) => x.kind !== 'go' && x.id !== 'change');
  if (kind !== 'ill' && kind !== 'hurt' || !s) return day.can; const rest = day.can.filter((x) => x.kind !== 'go');
  return s.is.hard ? rest.map((x) => x.id === 'change' ? { ...x, label: 'Change today’s session' } : x) : [{ id: 'open', label: `${s.workout.name}, ${short(Math.round(s.is.minutes))}`, href: `/fitness/session/${s.id}` }, ...rest];
}
const GLYPHS: Record<Door['art'], string> = { race: 'flag', season: 'flag', routes: 'route', astra: 'astra', progress: 'fitness', friends: 'people', bikes: 'bike' };
/** What's behind each is only said where it's more than a word about it. */
function rowsOf({ a, day }: FitsAsk): Part[] {
  const { f, today } = a, race = f.race && f.race.day >= today ? { ...f.race, days: daysFrom(today, f.race.day) } : null, doors = doorsOf({ f, form: a.form, today, astra: a.astra, owner: a.owner, race, behind: a.front ?? {} }), row = (id: string, title: string, glyph: string, href: string, detail?: string): Row => ({ id, title, ...(detail ? { detail } : {}), glyph, href });
  const shoes = a.front?.shoes, to = doors.k !== 'doors' ? [] : doors.items.map((d) => d.art === 'bikes' && shoes ? row(d.id, 'Your shoes', 'shoes', d.href, shoes) : row(d.id, d.title, GLYPHS[d.art], d.href, d.art === 'race' && race!.days > 0 ? count(race!.days, 'day') : d.art === 'season' || d.art === 'progress' || d.art === 'routes' && !a.front?.routes?.count ? undefined : d.says));
  const at = (id: string) => day.corner.find((x) => x.id === id), says = ['ill', 'hurt'].flatMap((id): Row[] => { const x = at(id); return x ? [{ id, title: x.label, glyph: x.glyph!, press: id }] : []; });
  return [...list('to', to[0]?.id === 'race' ? [to[0], row('season', 'Your season', 'flag', '/fitness/season'), ...to.slice(1)] : to, { title: 'More' }), ...list('you', [...says, row('ride', 'Go for a ride', 'bike', '/fitness/ride'), row('heart', 'Your heart', 'heart', '/fitness/heart'), row('numbers', 'You and your numbers', 'gauge', '/fitness/you'), row('sources', 'Where it comes from', 'link', '/fitness/sources')], { title: 'You' })];
}
/** The last few by the day of the week they were on, as Ride has the last of them; and what's older by its date. */
const lately = (parts: Part[], late: readonly FitBrief[], today: string): Part[] => parts.map((p) => p.k !== 'outs' ? p : { ...p, items: p.items.map((x, i) => { const was = x.detail, on = onDay(late[i]!.day, today); return was && x.says.startsWith(was) ? { ...x, detail: on, says: `${on}${x.says.slice(was.length)}` } : x; }) });
/** `week` and `shape`: those pages as they are, since its pictures are of them and say what they do. A page that has nothing to draw has no picture here. */
export function allOf(o: FitsAsk, week: FitsMade & { end?: string }, shape: FitsMade): FitsMade {
  const { a, day } = o, title = titleOf(o), text = lineOf(o), next = nextOf(o), span = shape.part.k === 'fitsShape' ? shape.part.got?.spans[0] : undefined, o_ = { today: a.today, zone: a.zone, blocks: a.blocks ?? new Map<string, never>() }, late = (a.done ?? []).filter((b) => !day.did.includes(b)).slice(0, 8);
  const now: Part[] = [...outsOf(day.did, { id: 'did', big: true, ...o_ }), ...acts('today', todayActs(o)), ...day.felt, ...day.changed, ...day.own, ...day.waits, ...day.begin, ...day.off, ...(day.asks && day.are.length ? list('how', [{ id: 'how', title: 'How are you today?', glyph: 'heart', press: 'page:ready' }]) : [])];
  return { does: day.does, part: { id: 'all', k: 'fitsAll', label: 'All', says: `All, ${heard(title)}`, got: { title, ...(text ? { text } : {}), ...(next ? { next } : {}), ...(week.part.got ? { week: { title: 'This week', ...(week.end ? { end: week.end } : {}) } } : {}), ...(span ? { shape: { title: 'Shape', end: span.title } } : {}) },
    ...(now.length ? { now } : {}), parts: [...day.stopped, ...lately(outsOf(late, { id: 'lately', title: 'Lately', end: { id: 'all:done', label: 'All of them', href: '/fitness/activities' }, ...o_ }), late, a.today), ...rowsOf(o)] } };
}
/** After a name and a comma: "All, good for a hard one". */
const heard = (s: string) => /^[A-Z][a-z’ ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
