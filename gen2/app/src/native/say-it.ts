// Adding something by saying it: what's been typed, with its day, its time, where it is, who it's with and how often it comes round lifted out, and what's left is its name. It's all read here,
// on this device, by what Ask and Mail read with (../screens/ask/when.ts, ../parts/spot.ts). Pure: the sheet it's typed in is in ./say-it.tsx.
import { blank, type Draft } from '../parts/draft.ts';
import { doingIn, placeIn } from '../parts/spot.ts';
import { cap, dateName, dayName, listOf, repeatName } from '../parts/words.ts';
import { readWhen, type Clock } from '../screens/ask/when.ts';

export type Sort = 'event' | 'todo' | 'note' | 'list';
export interface Heard { sort: Sort; draft: Draft; /** what was lifted out, each in a few words */ bits: { of: 'when' | 'often' | 'where' | 'who'; text: string }[]; /** the words each was lifted out of, from and up to where in what was typed */ marks: { of: Heard['bits'][number]['of']; at: [number, number] }[]; /** a day there isn't */ wrong?: string }
/** What's begun with one of these is for doing, whatever time it's at. */
const DO = /^(?:call|ring|phone|text|email|message|reply|write|buy|get|order|book|pay|post|send|take|bring|collect|pick up|drop off|return|water|feed|clean|tidy|wash|fix|mend|sort|check|find|finish|do|make|move|put|renew|cancel|remember|remind)\b/i;
const add = (t: string, m: number) => { const x = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; }, safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where in `said` what's no longer in `rest` was, as runs of words without the little ones before them ("on Saturday at one" is "Saturday at one"). */
function gone(said: string, rest: string): [number, number][] {
  const all = [...said.matchAll(/\S+/g)], bare = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(), a = all.map((m) => bare(m[0])), b = (rest.match(/\S+/g) ?? []).map(bare), n = a.length, m = b.length, best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i]![j] = a[i] === b[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
  const out: number[][] = []; let run: number[] = []; for (let i = 0, j = 0; i < n; i++) { if (j < m && a[i] === b[j]) { j++; if (run.length) out.push(run); run = []; } else if (best[i + 1]![j]! >= best[i]![j]!) run.push(i); } if (run.length) out.push(run);
  return out.flatMap((r) => { while (r.length && /^(?:on|at|in|from|for|the|this|,)?$/.test(a[r[0]!]!)) r.shift(); if (!r.length) return []; const last = all[r.at(-1)!]!; return [[all[r[0]!]!.index, last.index + last[0].replace(/[,.;:!?]+$/, '').length] as [number, number]]; });
}
const where = (said: string, words: string): [number, number] | undefined => { const m = new RegExp(`(?<![\\p{L}\\p{N}])${safe(words)}(?![\\p{L}\\p{N}])`, 'iu').exec(said); return m ? [m.index, m.index + words.length] : undefined; };

/** `people`: those they know. `sort`: they've said which it is, so it isn't guessed. `over`: what it was opened from, as the day that's showing. `at`: when it's been moved to since, as what they said runs into something. */
export function heard(said: string, c: Clock, o: { over?: Partial<Draft>; people?: { id: string; name: string }[]; sort?: Sort; at?: { day: string; from: string }; /** when it was said, if that wasn't now: its “tomorrow” is the day after that. What it comes to is still named from today */ read?: Clock } = {}): Heard {
  const text = said.trim(), a = { zone: c.zone, now: c.now }, plain = o.sort === 'note' || o.sort === 'list'; if (plain || !text) return { sort: o.sort ?? 'event', draft: blank(o.sort ?? 'event', a, { ...o.over, title: text }), bits: [], marks: [] };
  const w = readWhen(text, o.read ?? c), sort: Sort = o.sort ?? (DO.test(w.rest) ? 'todo' : w.time || w.day || w.repeat || doingIn(w.rest) ? 'event' : 'todo'), place = sort === 'event' ? placeIn(w.rest) : undefined;
  // (somebody's only meant when there's just the one of that name)
  const known = (o.people ?? []).filter((p) => { const first = p.name.split(' ')[0]!; return first.length > 1 && new RegExp(`(?:(?<![\\p{L}\\p{N}])(?:with|and)|,) (?:${safe(p.name)}|${safe(first)})(?![\\p{L}\\p{N}])`, 'iu').test(w.rest) && (o.people ?? []).filter((x) => x.name.split(' ')[0] === first).length === 1; });
  let title = w.rest; if (place) title = title.replace(new RegExp(`\\s*\\b(?:at|in|from|outside) ${safe(place)}`), '').trim() || w.rest; if (!title) title = text; title = title.charAt(0).toUpperCase() + title.slice(1);
  const day = o.at?.day ?? w.day ?? (w.repeat ? c.today : undefined) ?? (sort === 'event' ? o.over?.day ?? (w.time && o.read ? o.read : c).today : undefined), from = o.at?.from ?? w.time ?? '', long = w.minutes ?? doingIn(w.rest)?.minutes ?? 60, to = !from ? '' : (o.at ? undefined : w.until) ?? add(from, long), whole = sort === 'event' && !from;
  const draft = blank(sort, a, { ...o.over, title, day: day ?? '', until: w.to ?? '', from, to: sort === 'event' ? to : '', allDay: whole, repeat: w.repeat ?? null, place: place ? place.charAt(0).toUpperCase() + place.slice(1) : '', people: sort === 'event' ? known.map((p) => p.id) : [] });
  const names = sort === 'event' ? known.flatMap((p) => where(said, p.name) ?? where(said, p.name.split(' ')[0]!) ?? []) : [], met = names.flatMap((_, i) => i % 2 ? [] : [[names[i]!, names[i + 1]!] as [number, number]]), spot = place ? where(said, place) : undefined;
  const marks: Heard['marks'] = [...(w.day || w.time || w.repeat ? gone(said, w.rest).map((at) => ({ of: w.repeat && !w.time ? 'often' as const : 'when' as const, at })) : []), ...(spot ? [{ of: 'where' as const, at: spot }] : []), ...met.map((at) => ({ of: 'who' as const, at }))].sort((x, y) => x.at[0] - y.at[0]);
  const when = !day ? '' : `${w.to ? `${dateName(day, c.today)} to ${dateName(w.to, c.today)}` : dayName(day, c.today)}${from ? sort === 'event' ? `, ${from} to ${to}` : ` at ${from}` : whole ? ', all day' : ''}`;
  return { sort, draft, marks, ...(w.wrong ? { wrong: w.wrong } : {}), bits: [...(when ? [{ of: 'when' as const, text: when }] : []), ...(w.repeat ? [{ of: 'often' as const, text: repeatName(w.repeat, day!, c.today) }] : []), ...(draft.place ? [{ of: 'where' as const, text: draft.place }] : []), ...(sort === 'event' && known.length ? [{ of: 'who' as const, text: cap(`with ${listOf(known.map((p) => p.name.split(' ')[0]!))}`) }] : [])] };
}
