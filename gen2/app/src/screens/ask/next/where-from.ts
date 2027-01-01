// Where a figure's from, in rows: what it was worked out from and how long each part was given, in the day's order with every minute accounted for, down to what's in the diary or what somebody wrote. All of it's read off the facts that are on the page already (./facts.ts), so there's nothing to look up, and nothing's here that wasn't found. Held on the page (../../../native/mind-held.ts) and asked in words (./page.ts) it's this same answer. Pure.
import { cap, dayShort } from '../../../parts/words.ts';
import { clockPut, dayWhole, longPut, nameOf, onPut, within, type Fact } from './facts.ts';

/** `at`: minutes from midnight, where it's on the day. `gap`: how many it is to the next. `quote`: `detail` is somebody's own words. `on`: it's the one that was asked about. */
export interface FromRow { id: string; at?: number; title: string; detail?: string; quote?: true; gap?: number; on?: true }
/** `says`: the figure, whole. `spare`: what's left over if it all goes by these. `open`: the thing that it comes down to. */
export interface WhereFrom { says: string; rows: FromRow[]; spare?: string; open?: { label: string; href: string } }
export const ROWS = 8; const NAMES = ROWS - 2;

const minutesIn = (f: Fact): number | undefined => 'minutes' in f.value ? f.value.minutes : undefined, dayOf = (f: Fact): string | undefined => 'day' in f.value ? f.value.day : undefined;
/** Where it is on the day: when it is, or when it begins. */
const atOf = (f: Fact): number | undefined => 'at' in f.value ? f.value.at : 'from' in f.value ? f.value.from : undefined;
/** Which of their things it was found in. (what somebody wrote is said in their words instead) */
const FOUND: Record<string, string> = { read_day: 'In your diary', people: 'In People', weather: 'In the forecast', read_likes: 'In Settings', bin: 'In the Bin', day: 'Where InFlite starts a day', part: 'Where that part of a day starts', now: 'A little after now' };
const source = (f: Fact): Pick<FromRow, 'detail' | 'quote'> => !('look' in f.from) ? {} : f.from.quote ? { detail: `“${f.from.quote}”`, quote: true } : FOUND[f.from.look] ? { detail: FOUND[f.from.look]! } : {};
/** What it is with its time taken out, as that's beside it: “Out by 7:30” is “Out”, and “Leave by 9:30 for Dentist” is “Leave for Dentist”. */
function titled(f: Fact, today: string): string { const d = dayOf(f), day = d ? ` ${onPut(dayShort(d, today))}` : '', s = day && f.says.endsWith(day) ? f.says.slice(0, -day.length) : f.says, i = s.indexOf(f.put); return i < 0 ? cap(f.of ?? s) : cap(`${s.slice(0, i).replace(/ (?:at|by|from|says) $/, '').replace(/ is until $/, ' ends').replace(/[,\s]+$/, '')}${s.slice(i + f.put.length)}`); }
/** One by itself: a name and what's known of it, or all that it says and where that was. */
function alone(f: Fact): FromRow { const name = 'name' in f.value && f.says.startsWith(`${f.value.name}, `) ? f.value.name : undefined, { detail, quote } = source(f); return name ? { id: f.id, title: cap(name), ...(quote ? { detail: detail!, quote } : { detail: cap(f.says.slice(name.length + 2)) }) } : { id: f.id, title: cap(f.says), ...(detail ? { detail } : {}), ...(quote ? { quote } : {}) }; }
/** The one thing that it comes down to: whoever's letter it's out of, or what's in the diary that it's all to be in time for. Two that are as much a part of it as each other are neither. */
function opens(all: readonly Fact[]): WhereFrom['open'] {
  const found = all.flatMap((f) => 'look' in f.from && f.from.href ? [{ f, from: f.from, href: f.from.href }] : []), things = found.filter((x) => x.from.thing), last = things.filter((x) => atOf(x.f) !== undefined).sort((a, b) => atOf(b.f)! - atOf(a.f)!)[0], only = (some: typeof found) => new Set(some.map((x) => x.href)).size === 1 ? some[0] : undefined, x = found.find((y) => y.from.quote) ?? last ?? (things.length ? only(things) : only(found)); if (!x) return undefined;
  const label = x.from.quote || x.from.look === 'read_day' && x.from.thing ? `Open ${nameOf(x.f.of ?? x.f.put, 30)}` : ({ read_day: 'Open your diary', people: 'Open their page', weather: 'Open Weather', read_likes: 'Open Settings', bin: 'Open the Bin' } as Record<string, string>)[x.from.look] ?? 'Open it'; return { label, href: x.href };
}
/** Null: it isn't one of its figures. `today`: the day the page was made on, as “today” on it is that. */
export function whereFrom(p: { day: string; facts: readonly Fact[] }, id: string): WhereFrom | null {
  const f = p.facts.find((x) => x.id === id); if (!f) return null; const all = within(id, p.facts), by = new Map(all.map((x) => [x.id, x])), open = opens(all), its = { says: f.says, ...(open ? { open } : {}) }; if (all.length < 2) return { ...its, rows: [{ ...alone(f), on: true }] };
  // (each length is said beside the time that it begins at, and is how far it is to the next)
  const long = new Map<string, string[]>(), used = new Set<string>(), more: (FromRow & { at: number })[] = []; for (const x of all) {
    if (!('sum' in x.from)) continue; const [a, b] = x.from.of.map((y) => by.get(y)), mins = b && minutesIn(b); if (mins === undefined || x.from.sum !== 'less' && x.from.sum !== 'ends') continue; const from = x.from.sum === 'less' ? x : a!; long.set(from.id, [...long.get(from.id) ?? [], cap(b!.says)]); used.add(b!.id);
    // (down to five minutes as it is, they're there a little sooner than they need be: so when that is is there too)
    const there = (atOf(x) ?? 0) + mins; if (x.from.sum === 'less' && a && !('sum' in a.from) && b!.of === 'Getting there' && there < (atOf(a) ?? 0)) more.push({ id: `${x.id}:there`, at: there, title: 'There' });
  }
  const timed = all.filter((x) => atOf(x) !== undefined).map((x) => { const notes = long.get(x.id) ?? [], { detail, quote } = source(x), to = 'from' in x.value ? x.value.to >= 1440 ? 'Until the end of the day' : `Until ${clockPut(x.value.to)}` : '', was = 'from' in x.value ? cap(x.of ?? x.says) : titled(x, p.day); return { sum: 'sum' in x.from, row: { id: x.id, at: atOf(x)!, title: was, ...(notes.length ? { detail: notes.join('. ') } : to ? { detail: detail ? `${to}, ${detail.charAt(0).toLowerCase()}${detail.slice(1)}` : to } : detail ? { detail } : {}), ...(quote && !notes.length ? { quote } : {}), ...(x === f ? { on: true as const } : {}) } }; });
  // (two at one time are one of them: what was found, with what InFlite made of it)
  const day: (FromRow & { at: number })[] = []; for (const { sum, row } of [...timed, ...more.map((row) => ({ sum: true, row: row as (typeof timed)[number]['row'] }))].sort((a, b) => a.row.at - b.row.at || Number(a.sum) - Number(b.sum))) { const had = sum ? day.find((x) => x.at === row.at) : undefined; if (!had) { day.push(row); continue; } if (row.on) { had.on = true; had.id = row.id; } if (long.has(row.id)) { had.detail = row.detail!; delete had.quote; } }
  day.forEach((x, i) => { const next = day[i + 1]; if (next && next.at > x.at) x.gap = next.at - x.at; });
  // (then days, in their order; then names, and what was counted; and last whatever it came to, where that isn't a time)
  const rest = all.filter((x) => x !== f && atOf(x) === undefined && !used.has(x.id) && !('sum' in x.from)), days = rest.filter((x) => dayOf(x) && !('name' in x.value)).sort((a, b) => dayOf(a)!.localeCompare(dayOf(b)!)).map((x): FromRow => { const d = dayOf(x)!; return { id: x.id, title: titledDay(x), detail: /\d{4}$/.test(x.put) ? x.put : dayWhole(d, p.day) }; }), others = rest.filter((x) => !dayOf(x)).map(alone), n = 'n' in f.value && 'sum' in f.from && f.from.sum === 'count' ? f.value.n : others.length, some = others.length > NAMES || n > others.length ? others.slice(0, NAMES - 1) : others, left = n - some.length;
  const end: FromRow[] = [...days, ...some, ...(left > 0 && others.length ? [{ id: `${f.id}:more`, title: `And ${left} more` }] : []), ...(atOf(f) === undefined ? [{ id: f.id, title: cap(f.says), on: true as const }] : [])], spare = spareOf(f, by);
  return { ...its, rows: [...day, ...end], ...(spare ? { spare: `${longPut(spare)} to spare` } : {}) };
}
/** “Dentist is on Thursday” is “Dentist”, beside its day, and “Jo was born on 3 February 1989” is “Jo was born”. */
const titledDay = (f: Fact): string => { const s = f.says.endsWith(f.put) ? f.says.slice(0, -f.put.length) : f.of ?? f.says; return cap(s.replace(/(?: is)?(?: (?:on|for))? $/, '').trim() || f.put); };
/** Each step back from what's fixed goes down to five minutes, so a few are left over. Undefined: none, or it isn't that sort of sum. */
function spareOf(f: Fact, by: ReadonlyMap<string, Fact>): number | undefined { const from = atOf(f); let at = f, mins = 0, steps = 0; while ('sum' in at.from && (at.from.sum === 'less' || at.from.sum === 'floor')) { const [a, b] = at.from.of.map((x) => by.get(x)); if (!a) return undefined; mins += (b && minutesIn(b)) ?? 0; steps++; at = a; } const to = atOf(at), n = steps && from !== undefined && to !== undefined ? to - from - mins : 0; /* (the night the clocks change, an hour of it is theirs or nobody's) */ return n > 0 && n <= steps * 4 ? n : undefined; }
