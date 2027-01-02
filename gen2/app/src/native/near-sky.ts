// One day of weather, and one official warning, as pages of the app's own (from 14). Every figure's from the forecast, and every sentence is the forecast's or the web page's own (../screens/weather/day.tsx, warnings.tsx). Pure.
import { LEVELS, airWord, modelsSay, moonOn, rainSays, speed, spanOf, spotHref, sureWord, uvSays, uvWord, warmth, wayOf, wet, windSays, type Fcast, type Hour, type Spot, type Units } from '../parts/sky.ts';
import { HOUR, addDays, cap, dayAt, dayShort, daysFrom, instantOn, lengthName, monthName, timeAt, weekdayName } from '../parts/words.ts';
import type { Warning } from '../parts/rain-map.ts';
import { AGAIN, acts, over, type Page } from './page-bits.ts';
import type { Act, Part, Row, Scene } from './paper.ts';
import type { NearDay, NearWarn } from './parts-near.ts';
import { areasOf } from './rain-paper.ts';
import { skyPart } from './sky-paper.ts';

const clock = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60, r3 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
const named = (day: string, today: string) => day === today ? 'Today' : Math.abs(daysFrom(today, day)) < 7 ? weekdayName(day) : cap(dayShort(day, today));

/* ---- a day ---- */
export interface DayAsked { f: Fcast; now: number; u: Units; day: string; /** all of its hours, once they've come */ its?: Hour[]; waiting: boolean; /** they can't be had */ none?: string; spot: Spot | null; scene?: Scene; notes: Part[] }
/** What the forecast says of a day, large and then under that: "Dry until 18:00", "Then rain. High 9°." */
export function sayApart(say: string): { title: string; text: string } {
  const [first = '', ...rest] = say.split(/(?<=\.)\s+/), cut = /^(.{4,40}?), then (.+)$/.exec(first); return cut ? { title: cut[1]!, text: [`Then ${cut[2]!}`, ...rest].join(' ') } : { title: first.replace(/\.$/, ''), text: rest.join(' ') };
}
/** The hour a day's picture opens at: this one, or the wettest of a wet day, or the middle of a dry one. */
export function restOf(stops: NearDay['stops'], now?: number): number { if (!stops.length) return 0; const near = (h: number) => stops.reduce((a, s, i) => Math.abs(s.at - h) < Math.abs(stops[a]!.at - h) ? i : a, 0); if (now !== undefined) return near(now); const most = stops.reduce((a, s, i) => s.at >= 8 && s.at <= 20 && s.r > stops[a]!.r ? i : a, near(13)); return stops[most]!.r > 0 ? most : near(13); }
export function dayPage(a: DayAsked): { page: Page; turns: Record<string, string> } {
  const { f, now, u, day, spot } = a, zone = f.zone, today = dayAt(zone, now), isToday = day === today, n = daysFrom(today, day), d = f.days.find((x) => x.date === day), up = { href: spotHref(spot ?? {}), label: 'Weather' };
  if (!d) return { turns: {}, page: { title: named(day, today), look: 'plain', up, parts: [...a.notes, { id: 'gone', k: 'deepSay', title: day < today ? 'That day has passed' : 'That’s further off than a forecast goes', text: day < today ? 'The days ahead are with the weather.' : 'It covers about two weeks.' }, { id: 'see', k: 'acts', acts: [{ id: 'days', label: 'See the days there are', kind: 'go', href: up.href }] }] } };
  const turn = (by: number, id: string): [string, Act] | null => { const to = addDays(day, by); return f.days.some((x) => x.date === to) ? [to, { id, label: named(to, today) }] : null; }, before = turn(-1, 'before'), after = turn(1, 'after');
  const sky = skyPart({ f, now, u, day, ...(a.its ? { its: a.its } : {}), waiting: a.waiting, ...(a.none ? { none: a.none } : {}), word: f.now.label, line: '' }), stops = (sky.hours ?? []).map((h) => ({ at: Math.round((h.at - n * 24) * 100) / 100, time: h.time, t: h.t, r: h.r, w: h.w, warm: h.warm, says: { temp: bare(h.says.temp), rain: bare(h.says.rain), wind: bare(h.says.wind) } })).filter((s) => s.at >= 0 && s.at <= 24);
  const said = sayApart(d.say), sure = d.sure ? [`${sureWord(d.sure)}. ${modelsSay(d.sure, u)}`] : [], facts: NearDay['facts'] = [
    { id: 'wind', label: 'Wind', value: speed(d.wind, u), text: [d.dir === undefined ? '' : `mostly from ${wayOf(d.dir)}`, d.gust === undefined ? '' : `gusts of ${speed(d.gust, u)}`].filter(Boolean).join(', ') },
    { id: 'rain', label: 'Rain', value: d.mm > 0 ? wet(d.mm, u) : 'None', ...(d.chance === undefined ? {} : { text: `${d.chance}% chance` }) },
    ...(d.uv === undefined ? [] : [{ id: 'uv', label: 'UV', value: `Up to ${Math.round(d.uv)}`, text: uvWord(d.uv) }]), ...(d.sun === undefined ? [] : [{ id: 'sunny', label: 'Sunshine', value: d.sun < 10 ? 'Hardly any' : lengthName(Math.round(d.sun / 15) * 15 || 15) }]),
  ].map((x) => ('text' in x && !x.text ? { id: x.id, label: x.label, value: x.value } : x));
  const moon = moonOn(day), sun = d.sunrise && d.sunset ? { up: clock(timeAt(zone, d.sunrise)), down: clock(timeAt(zone, d.sunset)), ...(isToday ? { now: clock(timeAt(zone, now)) } : {}), upSays: timeAt(zone, d.sunrise), downSays: timeAt(zone, d.sunset), text: `${lengthName((Date.parse(d.sunset) - Date.parse(d.sunrise)) / 60e3)} of daylight` } : undefined;
  const rows: Row[] = [{ id: 'moon', title: 'Moon', glyph: 'moon', end: moon.name, detail: `${moon.lit}% lit` }, ...(d.uv !== undefined && Math.round(d.uv) >= 3 ? [{ id: 'sunscreen', title: 'In the sun', glyph: 'sun', detail: uvSays(d.uv) }] : []), ...(isToday && f.air ? [{ id: 'air', title: 'Air', glyph: 'cloud', end: cap(airWord(f.air.index)) }] : []), { id: 'whose', title: 'Where the weather comes from', press: 'whose' }];
  const part: NearDay = { turn: { label: isToday ? 'Today' : weekdayName(day), text: f.place, ...(before ? { before: before[1] } : {}), ...(after ? { after: after[1] } : {}) }, high: warmth(d.high, u), low: warmth(d.low, u), title: said.title, ...([said.text, ...sure].some(Boolean) ? { text: [said.text, ...sure].filter(Boolean).join(' ') } : {}),
    stops, lake: n * 24, rest: restOf(stops, isToday ? clock(timeAt(zone, now)) : undefined), ...(a.waiting && !stops.length ? { wait: true as const } : {}), ...(a.none ? { none: a.none, again: { id: AGAIN, label: 'Try again' } } : !stops.length && !a.waiting ? { none: 'The hours of this day aren’t known yet.' } : {}), facts, ...(sun ? { sun } : {}) };
  return { turns: { ...(before ? { before: before[0] } : {}), ...(after ? { after: after[0] } : {}) }, page: { title: `${isToday ? 'Today' : weekdayName(day)} ${Number(day.slice(8))} ${monthName(day)}`, says: f.place, ...over(a.scene), up, parts: [...a.notes, { id: 'day', k: 'nearDay', ...part }, { id: 'more', k: 'list', rows }] } };
}
const bare = (s: string) => s.replace(/\.$/, '');

/* ---- a warning ---- */
/** By its own id, or by what it's called and when it begins. */
export const keyOf = (w: { id?: string; title: string; from: string }): string => w.id ?? `${w.title}${w.from}`;
export const warnedHref = (spot: Spot | null, w: Parameters<typeof keyOf>[0]): string => { const at = spotHref(spot ?? {}); return `${at}${at.includes('?') ? '&' : '?'}warning=${encodeURIComponent(keyOf(w))}`; };
/** "Yellow warning of wind", "Amber rain warning", "Wind": what it's for, without its colour, which is beside it. */
export const forWhat = (title: string): string => { const t = title.replace(/[.\s]+$/, '').replace(/^(?:yellow|amber|orange|red|moderate|severe|extreme)\s+/i, ''), m = /^(?:weather\s+)?warning\s+(?:of|for)\s+(.+)$/i.exec(t) ?? /^(.+?)\s+warning$/i.exec(t); return cap((m ? m[1]! : t).trim()); };
/** Where the first sentence of it ends, and what follows starts: never in the middle of "60.5 mph", "9 a.m. on Friday" or "No. 12". */
function endOf(x: string): [number, number] { for (const m of x.matchAll(/[.!?]+(?=\s|$)|\n/g)) { const at = m.index, rest = x.slice(at + m[0].length); if (m[0] === '.' && rest.trim() && (/^\s+[a-z\d]/.test(rest) || /(?:^|\s)\S*\.\S*$/.test(x.slice(Math.max(0, at - 12), at)))) continue; return [at, at + m[0].length]; } return [x.length, x.length]; }
/** The issuer's own first sentence where it's short enough to be large, and the rest of theirs under that. Nothing in either is ours, and no word of theirs is lost. */
export function theirWords(text?: string, advice?: string): { title: string; text: string[] } {
  const all = [advice, text].map((x) => x?.trim()).filter((x): x is string => !!x), ends = all.map(endOf), from = ends.findIndex(([n]) => n >= 6 && n <= 60), apart = (x: string[]) => x.flatMap((y) => y.split(/\n{2,}/)).map((y) => y.trim()).filter(Boolean); if (from < 0) return { title: '', text: apart(all) };
  const it = all[from]!, [end, next] = ends[from]!; return { title: it.slice(0, end).trim(), text: apart([it.slice(next), ...all.filter((_, i) => i !== from)]) };
}
export interface WarnAsked { f: Fcast; w: Fcast['warnings'][number]; /** the same one as the map has it, with where it covers */ on?: Warning; now: number; u: Units; spot: Spot | null; /** what of theirs is in it, when they've said they want that known */ mine: Row[]; notes: Part[] }
/** The bar along its days: as much of it as there are hours for, and never less than a day. One that began days ago starts at today, as what's gone of it is over. */
export function barOf(f: Fcast, w: { title: string; from: string; to?: string }, now: number, u: Units): { bar: NearWarn['bar']; days: string[] } {
  const zone = f.zone, last = f.hours.at(-1), from = Date.parse(w.from), ends = w.to ? Date.parse(w.to) : Math.max(from, last ? Date.parse(last.at) + HOUR : from + 12 * HOUR), today = dayAt(zone, now), began = dayAt(zone, from), first = began < today && ends > now ? today : began, until = dayAt(zone, Math.max(from, ends - 1)), count = Math.min(4, Math.max(1, daysFrom(first, until) + 1)), start = Date.parse(instantOn(zone, first, '00:00')), end = Date.parse(instantOn(zone, addDays(first, count), '00:00')), long = end - start, part = (t: number) => r3((t - start) / long);
  const isRain = /rain|flood|thunder|storm|snow/i.test(w.title) && !/wind/i.test(w.title), say = (h: Hour) => isRain ? rainSays(h, u) : h.gust !== undefined ? `Gusts to ${speed(h.gust, u)}` : windSays(h, u), much = (h: Hour) => isRain ? h.mm : h.gust ?? h.wind;
  const its = f.hours.filter((h) => { const t = Date.parse(h.at); return t >= start && t < end; }), inForce = its.filter((h) => { const t = Date.parse(h.at); return t + HOUR > from && t < ends; }), worst = inForce.reduce<Hour | undefined>((m, h) => !m || much(h) > much(m) ? h : m, undefined), stops = its.map((h) => ({ at: part(Date.parse(h.at) + HOUR / 2), says: `${count > 1 ? `${weekdayName(dayAt(zone, h.at)).slice(0, 3)} ` : ''}${h.time}, ${h === worst && much(h) > 0 ? `${isRain ? 'the most, ' : 'the strongest, '}` : ''}${say(h).replace(/^[A-Z]/, (c) => c.toLowerCase())}` }));
  const rest = worst ? its.indexOf(worst) : 0, tick = (t: number, label: string) => ({ at: part(t), label }), all = count > 1 ? Array.from({ length: count }, (_, i) => tick(Date.parse(instantOn(zone, addDays(first, i), '00:00')), weekdayName(addDays(first, i)).slice(0, 3))) : [tick(start, '00:00'), ...(part(from) > .1 && part(from) < .9 ? [tick(from, timeAt(zone, from))] : []), ...(w.to && part(ends) < .9 && part(ends) - part(from) > .14 ? [tick(ends, timeAt(zone, ends))] : []), tick(end, '24:00')];
  const a = Math.min(.98, Math.max(0, part(from))), b = Math.min(1, Math.max(a + .02, part(ends))); return { bar: { from: a, to: r3(b), ticks: all, stops, rest: Math.max(0, rest) }, days: Array.from({ length: count }, (_, i) => addDays(first, i)) };
}
export function warnPage(a: WarnAsked): Page {
  const { f, w, now, u, spot } = a, zone = f.zone, today = dayAt(zone, now), { bar } = barOf(f, w, now, u), day = dayAt(zone, w.from) < today && (!w.to || dayAt(zone, w.to) >= today) ? today : dayAt(zone, w.from), areas = a.on ? areasOf([a.on]) : [], theirs = theirWords(w.text, w.advice), up = { href: spotHref(spot ?? {}), label: 'Weather' }, there = f.days.some((d) => d.date === day);
  const level = LEVELS[w.level], mark = (at: string) => `${Number(dayAt(zone, at).slice(8))} ${monthName(dayAt(zone, at))}`, when = !w.to ? spanOf(w, zone, now) : dayAt(zone, w.from) === dayAt(zone, w.to) ? `${mark(w.from)}, ${timeAt(zone, w.from)} to ${timeAt(zone, w.to)}` : `${mark(w.from)}, ${timeAt(zone, w.from)} to ${mark(w.to)}, ${timeAt(zone, w.to)}`;
  const part: NearWarn = { level: w.level, tag: level.name.replace(/ warning$/, ''), day: day === today ? 'Today' : weekdayName(day), when, ...(areas.length ? { map: { areas, lat: f.lat, lon: f.lon, place: f.place, href: mapHref(spot) } } : {}), bar, title: theirs.title, ...(w.issuer ? { by: `From ${/^met office$/i.test(w.issuer) ? 'the ' : ''}${w.issuer}` } : {}), text: theirs.text };
  const rows: Row[] = [...a.mine, ...(w.area ? [{ id: 'where', title: 'Where', detail: w.area, glyph: 'pin' }] : []), { id: 'means', title: level.name, detail: level.means, glyph: 'alert' }, ...(areas.length ? [] : [{ id: 'map', title: 'See it on the map', glyph: 'map', href: mapHref(spot) }]), ...(w.url ? [{ id: 'theirs', title: w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from', href: w.url }] : [])];
  return { title: forWhat(w.title), says: part.tag, look: 'plain', up, parts: [...a.notes, { id: 'warning', k: 'nearWarn', ...part }, { id: 'its', k: 'list', rows }, ...acts('see', [there && { id: 'day', label: `See ${day === today ? 'today' : weekdayName(day)}`, kind: 'go', href: spotHref(spot ?? {}, day) }])] };
}
export const mapHref = (spot: Spot | null): string => spotHref(spot ?? {}, 'map');
/** One that isn't here: it's being looked for, it can't be told, or it's over. */
export function notHere(it: 'wait' | 'unsure' | 'over', others: boolean, spot: Spot | null, notes: Part[] = []): Page {
  const up = { href: spotHref(spot ?? {}), label: 'Weather' }, say = (title: string, text: string): Part[] => [...notes, { id: 'stand:gone', k: 'deepSay', title, text }];
  return it === 'wait' ? { title: 'Official warning', look: 'plain', up, waiting: true, parts: say('Looking for the warning', 'It was in a notice you were sent.') }
    : it === 'unsure' ? { title: 'Official warning', look: 'plain', up, parts: [...say('That warning couldn’t be checked', 'It may still be in force, so go by what you were told until it can be.'), ...acts('try', [{ id: AGAIN, label: 'Try again', kind: 'go' }])] }
      : { title: 'Official warning', look: 'plain', up, parts: [...say('That warning is over', others ? 'It’s no longer in force. What is in force now is with the weather.' : 'It’s no longer in force, and there are no others here.'), ...acts('try', [{ id: 'weather', label: 'See the weather', kind: 'go', href: up.href }])] };
}
