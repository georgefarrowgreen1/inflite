// The weather a day at a time, for the app to draw: the days, the hours of the one that's picked, and what's worth a picture of its own about it.
// Every figure's from the forecast that's on the page, and every sentence is one the web's page says of it, or a shorter one. Pure.
import { airSays, airWord, chanceOf, dampWord, far, glyphFor, inSpeed, lower, modelsSay, moonAt, moonOn, pressure, rainSays, seenWord, speed, sureWord, trendWord, uvSays, uvWord, warmth, waves, wayOf, wet, windSays, type Day, type Fcast, type Hour, type Units } from '../parts/sky.ts';
import { wearAt } from '../parts/weather/tips.ts';
import { DAY, HOUR, addDays, cap, dayAt, daysFrom, instantOn, lengthName, listOf, timeAt, weekdayName } from '../parts/words.ts';
import { usualSays, type More } from '../screens/weather/outings.ts';
import type { Dial, DialMore, Part, Scene, SkyHour } from './paper.ts';
import { skyOf } from './scene.ts';

export interface Picked {
  f: Fcast; now: number; u: Units; /** the day that's picked: today, where it's none of those there are */ day: string;
  /** all of that day's hours, once they've come */ its?: Hour[]; /** they're being asked for */ waiting: boolean; /** what's said when they can't be had */ none?: string;
  /** what it's doing now, by whoever knows best (weather-paper.ts) */ word: string; line: string; where?: string;
}
const within = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000, clock = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60, feels = (h: Hour) => h.feels ?? h.temp;
/** How warm that is to anyone: none of it at -5°, and all of it at 30°. */
const heat = (t: number) => within((t + 5) / 35), short = (day: string, today: string) => day === today ? 'Today' : weekdayName(day).slice(0, 3);
/** A figure by itself, and what it's in: "14 km/h" is two. */
const apart = (said: string): [string, string] => { const i = said.indexOf(' '); return i < 0 ? [said, ''] : [said.slice(0, i), said.slice(i + 1)]; };

/** How windy that is to be out in, in two words. */
const windWord = (kmh: number) => kmh < 5 ? 'hardly any wind' : kmh < 20 ? 'light wind' : kmh < 39 ? 'a fair wind' : kmh < 62 ? 'strong wind' : 'a gale';
/** The day that's asked for, or today where it isn't one there's a forecast for. */
export const dayOf = (f: Fcast, asked: string | null, now: number): string => { const today = dayAt(f.zone, now); return asked && f.days.some((d) => d.date === asked) ? asked : today; };
/** Its hours as far as they're known: all of them once they've come, and until then what the next two days have of it. */
function hoursIn({ f, day, its }: Picked): Hour[] { const all = new Map(f.hours.map((h) => [Date.parse(h.at), h])); for (const h of its ?? []) if (!all.has(Date.parse(h.at))) all.set(Date.parse(h.at), h); return [...all.values()].filter((h) => dayAt(f.zone, h.at) >= day).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); }

export function skyPart(p: Picked): Extract<Part, { k: 'sky' }> {
  const { f, now, u, day } = p, zone = f.zone, today = dayAt(zone, now), n = daysFrom(today, day), isToday = !n, d = f.days.find((x) => x.date === day) ?? f.days[0]!, least = Math.min(...f.days.map((x) => x.low)), most = Math.max(...f.days.map((x) => x.high)), share = (t: number) => most > least ? within((t - least) / (most - least)) : .5;
  const at = (iso: string) => daysFrom(today, dayAt(zone, iso)) * 24 + clock(timeAt(zone, iso)), light = f.days.flatMap((x) => x.sunrise && x.sunset ? [[at(x.sunrise), at(x.sunset)] as [number, number]] : []), sunset = light[0]?.[1];
  // (once the sun's down there's more of tonight to come than of today: it's from midday to midday)
  const late = isToday && sunset !== undefined && at(new Date(now).toISOString()) >= sunset, all = hoursIn(p), first = all[0] ? at(all[0].at) : 0, from = Math.max(n * 24 + (late ? 12 : 0), first), shown = all.filter((h) => { const t = at(h.at); return t >= from && t <= Math.max(n * 24 + 24, Math.min(from + 24, late ? 36 : isToday ? 48 : n * 24 + 24)); }), some = shown.length > 2 ? shown : [];
  const temps = some.map((h) => h.temp), lo = Math.min(...temps), hi = Math.max(...temps), room = Math.max(6, hi - lo), under = (lo + hi - room) / 2, rain = Math.max(2, ...some.map((h) => h.mm)), wind = Math.max(20, ...some.map((h) => Math.max(h.wind, h.gust ?? 0)));
  const hours = some.map((h): SkyHour => ({ at: at(h.at), time: h.time, temp: warmth(h.temp, u), word: h.label, t: within((h.temp - under) / room), warm: heat(h.temp), r: within(h.mm / rain), w: within(h.wind / wind), ...(h.gust === undefined ? {} : { g: within(h.gust / wind) }),
    says: { temp: `${warmth(h.temp, u)} and ${h.mm > 0 ? `${lower(h.label)}, ${wet(h.mm, u)}` : `${['fog', 'snow', 'storm'].includes(h.sky) ? lower(h.label) : 'dry'}, ${windWord(h.wind)}`}.`, rain: `${rainSays(h, u)}.`, wind: `${windSays(h, u)}.` } }));
  const begins = hours[0]?.at ?? 0, ends = hours.at(-1)?.at ?? 0, nights = hours.length && light.length ? dark(light, begins, ends) : [];
  // another day's looked at when most is falling in its daylight, or at midday when it's dry
  const lit = light.find(([a]) => a >= n * 24 && a < n * 24 + 24), worst = some.filter((h) => { const t = at(h.at); return h.mm > 0 && h.rain && (!lit || t >= lit[0] && t <= lit[1]); }).sort((a, b) => b.mm - a.mm)[0], look = isToday ? undefined : worst ? at(worst.at) : n * 24 + 13;
  return { id: 'sky', k: 'sky', ...(p.where ? { where: p.where } : {}), big: warmth(isToday ? f.now.temp : d.high, u), word: isToday ? p.word : weekdayName(day), line: isToday ? p.line : `${d.say} Down to ${warmth(d.low, u)}.`, on: day, name: late ? 'Tonight' : isToday ? 'Today' : weekdayName(day),
    days: f.days.map((x) => ({ day: x.date, short: short(x.date, today), says: `${x.date === today ? 'Today' : weekdayName(x.date)}. ${x.say}${x.sure?.level === 'low' ? ' Not sure yet.' : ''}`, glyph: late && x.date === today && ['sun', 'part'].includes(x.sky) ? 'moon' : glyphFor(x.sky), ...(x.chance !== undefined && x.chance >= 30 ? { chance: `${x.chance}%` } : {}), low: warmth(x.low, u), high: warmth(x.high, u), from: share(x.low), to: share(x.high), cool: heat(x.low), warm: heat(x.high) })),
    ...(hours.length ? { hours } : {}), ...(p.waiting ? { waiting: true } : {}), ...(!hours.length && !p.waiting ? { none: p.none ?? 'The hours of this day aren’t known yet.' } : {}), ...(look !== undefined && look >= begins && look <= ends ? { at: look } : {}), ...(nights.length ? { nights } : {}) };
}
/** Where it's dark between two times, from when the sun's up. */
function dark(light: [number, number][], from: number, to: number): [number, number][] { const out: [number, number][] = []; let t = from; for (const [up, down] of light) { if (up > t) out.push([t, Math.min(up, to)]); t = Math.max(t, down); if (t >= to) break; } if (t < to && light.at(-1)![1] >= from) out.push([t, to]); return out.filter(([a, b]) => b > a); }

/** Up the side of a drawing: a few round figures, and how high each is. */
function marksOf(most: number): [string, number][] { const step = [1, 2, 5, 10, 20, 50, 100].find((s) => most / s <= 4) ?? 200, out: [string, number][] = []; for (let n = step; n <= most; n += step) out.unshift([String(n), within(n / most)]); return out; }
const by = (hours: Hour[], of: (h: Hour) => number | undefined, more: ((h: Hour) => number | undefined) | null, say: (n: number) => string, least: number): Pick<DialMore, 'hours' | 'marks'> => {
  const known = hours.filter((h) => of(h) !== undefined); if (known.length < 6) return {}; const top = Math.max(least, ...known.map((h) => Math.max(of(h)!, more?.(h) ?? 0))) * 1.05;
  return { hours: known.map((h) => { const x = more?.(h); return { time: h.time, value: say(of(h)!), part: within(of(h)! / top), ...(x === undefined ? {} : { more: within(x / top) }) }; }), marks: marksOf(top) };
};
/** The tiles of the day. What's only known of now (the air, how far you can see) is today's alone. */
export function dialsOf(p: Picked): Dial[] {
  const { f, now, u, day } = p, zone = f.zone, today = dayAt(zone, now), isToday = day === today, d = f.days.find((x) => x.date === day), hours = hoursIn(p).filter((h) => dayAt(zone, h.at) === day), n = f.now, week = f.days.filter((x) => x.date >= day).slice(0, 7), out: Dial[] = []; if (!d) return out;
  const top = (of: (h: Hour) => number) => hours.reduce<Hour | undefined>((a, h) => !a || of(h) > of(a) ? h : a, undefined), days = (of: (x: Day) => { value: string; turn?: number } | null): Pick<DialMore, 'days'> => { const all = week.flatMap((x) => { const v = of(x); return v ? [{ short: short(x.date, today), ...v }] : []; }); return all.length > 2 ? { days: all } : {}; };

  const from = Date.parse(instantOn(zone, day, '07:00')), to = Date.parse(instantOn(zone, day, '22:00')), out2 = hours.filter((h) => { const t = Date.parse(h.at); return t >= from && t < to && t + HOUR > now; });
  if (out2.length > 1) {
    const cool = Math.min(...out2.map(feels)), warm = Math.max(...out2.map(feels)), wets = out2.filter((h) => h.rain), one = wets.sort((a, b) => (b.chance ?? 100) - (a.chance ?? 100))[0], it = wearAt(cool), says = `Feels like ${warmth(cool, u)}${Math.round(warm - cool) >= 3 ? ` to ${warmth(warm, u)}` : ''}${isToday ? ' while you’re out' : ''}.${one ? ` ${one.chance === undefined || one.chance >= 60 ? 'Take' : 'Maybe take'} an umbrella.` : ''}`;
    out.push({ id: 'wear', d: 'wear', title: 'What to wear', value: cap(it), detail: says, says: `${cap(it)}. ${says}`, wears: cool < 11 ? 'coat' : cool < 21 ? 'jacket' : 'top', ...(one ? { wet: true } : {}) });
  }
  const w = isToday ? n : d, [fast, unit] = apart(speed(w.wind, u)), windy = top((h) => h.wind), gusty = top((h) => h.gust ?? 0), turned = (x: { dir?: number }) => x.dir === undefined ? {} : { turn: Math.round(x.dir + 180) % 360 };
  out.push({ id: 'wind', d: 'wind', title: 'Wind', value: fast, unit, ...(w.dir === undefined ? {} : { from: Math.round(w.dir) }), ...(w.gust === undefined ? {} : { detail: `Gusts of ${apart(speed(w.gust, u))[0]}` }), says: `${isToday ? '' : 'Up to '}${windSays(w, u)}.`,
    more: { value: fast, unit: `${unit}${w.dir === undefined ? '' : ` from ${wayOf(w.dir)}`}`, says: windy ? `Strongest at about ${windy.time}: ${speed(windy.wind, u)}${gusty?.gust ? `, with gusts of up to ${speed(gusty.gust, u)} at ${gusty.time}` : ''}.` : `${windSays(w, u)}.`, ...by(hours, (h) => inSpeed(h.wind, u), hours.every((h) => h.gust !== undefined) ? (h) => inSpeed(h.gust!, u) : null, (x) => `${Math.round(x)} ${unit}`, inSpeed(20, u)), ...days((x) => ({ value: apart(speed(x.wind, u))[0], ...turned(x) })) } });
  if (d.sunrise && d.sunset) { const [up, down] = [timeAt(zone, d.sunrise), timeAt(zone, d.sunset)], long = lengthName((Date.parse(d.sunset) - Date.parse(d.sunrise)) / 60e3), much = d.sun === undefined ? '' : d.sun < 10 ? ' Hardly any sunshine.' : ` About ${lengthName(Math.round(d.sun / 15) * 15 || 15)} of sunshine.`; out.push({ id: 'sun', d: 'sun', title: 'Sun', up, down, from: clock(up), to: clock(down), ...(isToday ? { now: clock(timeAt(zone, now)) } : {}), detail: `${long} of light`, says: `Up at ${up}, down at ${down}: ${long} of daylight.${much}`, more: { value: long, unit: 'of light', says: `Up at ${up}, down at ${down}.${much}`, ...days((x) => x.sunset ? { value: timeAt(zone, x.sunset) } : null) } }); }
  if (!isToday) { const much = d.mm > 0 ? wet(d.mm, u) : 'None'; out.push({ id: 'rain', d: 'words', title: 'Rain', value: much, glyph: 'drop', ...(d.chance === undefined ? {} : { detail: `${d.chance}% chance` }), says: `${much}${d.chance === undefined ? '' : `, ${chanceOf(d.chance)}`}.`, more: { value: much, says: `${d.say}`, ...by(hours, (h) => u.rain === 'in' ? h.mm / 25.4 : h.mm, null, (x) => u.rain === 'in' ? `${x.toFixed(2)} in` : `${x.toFixed(1)} mm`, u.rain === 'in' ? .08 : 2), ...days((x) => ({ value: x.chance === undefined ? wet(x.mm, u) : `${x.chance}%` })) } }); }
  if (isToday && f.air) { const { index, pollen } = f.air, word = cap(airWord(index)), grains = pollen && pollen.level !== 'low' ? ` ${pollen.kind} pollen is ${pollen.level}.` : ''; out.push({ id: 'air', d: 'scale', title: 'Air', value: word, part: within(index / 110), detail: `${index} on the European index${grains ? `. ${grains.trim().replace(/\.$/, '')}` : ''}`, says: `${word}, ${index} on the European index. ${airSays(index)}${grains}`, more: { value: word, says: `${index} on the European index. ${airSays(index)}${grains}` } }); }
  const uv = d.uv ?? (isToday ? n.uv : undefined); if (uv !== undefined) { const word = cap(uvWord(uv)); out.push({ id: 'uv', d: 'scale', title: 'UV', value: String(Math.round(uv)), part: within(uv / 12), detail: Math.round(uv) < 3 ? 'No protection needed' : word, says: `Up to ${Math.round(uv)}, ${uvWord(uv)}. ${uvSays(uv)}`, more: { value: String(Math.round(uv)), unit: uvWord(uv), says: uvSays(uv), ...by(hours, (h) => h.uv, null, (x) => String(Math.round(x)), 4), ...days((x) => x.uv === undefined ? null : { value: String(Math.round(x.uv)) }) } }); }
  const moon = moonOn(day); out.push({ id: 'moon', d: 'moon', title: 'Moon', value: `${moon.lit}%`, age: within(moonAt(Date.parse(`${day}T21:00:00Z`))), detail: moon.name, says: `${moon.name}, ${moon.lit}% lit.`, more: { value: `${moon.lit}%`, unit: 'lit', says: `${moon.name}${isToday ? ' tonight' : ' that night'}.`, days: Array.from({ length: 7 }, (_, i) => addDays(day, i)).map((x) => ({ short: short(x, today), value: `${moonOn(x).lit}%` })) } });
  if (isToday && n.pressure !== undefined) { const [value, of] = apart(pressure(n.pressure, u)), says = `${pressure(n.pressure, u)}${n.trend === undefined ? '' : `, ${trendWord(n.trend)}`}.`; out.push({ id: 'pressure', d: 'gauge', title: 'Pressure', value, unit: of, part: within((n.pressure - 960) / 90), ...(n.trend === undefined ? {} : { detail: cap(trendWord(n.trend)) }), says }); }
  if (isToday && n.humidity !== undefined) out.push({ id: 'humidity', d: 'words', title: 'Humidity', value: `${n.humidity}%`, glyph: 'drop', ...(n.dew === undefined ? {} : { detail: `Feels ${dampWord(n.dew)}` }), says: `${n.humidity}%${n.dew === undefined ? '' : `, and a dew point of ${warmth(n.dew, u)}. It feels ${dampWord(n.dew)}`}.`, ...(n.dew === undefined ? {} : { more: { value: `${n.humidity}%`, says: `The dew point’s ${warmth(n.dew, u)}, so it feels ${dampWord(n.dew)}.` } }) });
  if (isToday && n.visibility !== undefined) out.push({ id: 'see', d: 'words', title: 'How far you can see', value: far(n.visibility, u), glyph: 'eye', detail: cap(seenWord(n.visibility)), says: `${far(n.visibility, u)}, ${seenWord(n.visibility)}.` });
  if (!isToday && d.sure) out.push({ id: 'sure', d: 'words', title: 'How sure this is', value: sureWord(d.sure), glyph: 'check', says: `${sureWord(d.sure)}. ${modelsSay(d.sure, u)}`, more: { value: sureWord(d.sure), says: modelsSay(d.sure, u) } });
  const sea = f.sea; if (sea) {
    const start = Date.parse(instantOn(zone, day, '00:00')), tides = sea.tides.map((t) => ({ at: Math.round((Date.parse(t.at) - start) / HOUR * 100) / 100, time: timeAt(zone, t.at), high: t.high })), has = tides.some((t) => t.at >= 0 && t.at < 24), away = sea.km < 1 ? 'close by' : `${far(sea.km * 1000, u)} away`, now2 = isToday ? [...sea.wave === undefined ? [] : [`waves of ${waves(sea.wave, u)}`], ...sea.temp === undefined ? [] : [`${warmth(sea.temp, u)} in the water`]] : [], about = cap(listOf([...now2, away])), said = tides.filter((t) => t.at >= 0 && t.at < 24).map((t) => `${t.high ? 'high' : 'low'} water at about ${t.time}`);
    if (has) out.push({ id: 'sea', d: 'tide', title: 'Sea', detail: about, tides, ...(isToday ? { now: clock(timeAt(zone, now)) } : {}), note: 'Worked out, not measured: check a tide table before you go out.', says: `${about}. ${cap(listOf(said))}. Worked out, not measured: check a tide table before you go out.` });
    else if (isToday && now2.length) out.push({ id: 'sea', d: 'words', title: 'Sea', value: sea.temp === undefined ? waves(sea.wave!, u) : warmth(sea.temp, u), glyph: 'waves', detail: sea.temp === undefined || sea.wave === undefined ? cap(away) : `Waves of ${waves(sea.wave, u)}`, says: `${about}.` });
  }
  return out;
}
/** How the day is beside what's usual, along a line from the coldest there's been to the warmest. */
export function rangeOf(n: NonNullable<More['normal']>, u: Units): Dial {
  const low = Math.min(n.record?.low.temp ?? n.usual.low - 5, n.high, n.usual.low), high = Math.max(n.record?.high.temp ?? n.usual.high + 5, n.high, n.usual.high), at = (t: number) => high > low ? within((t - low) / (high - low)) : .5;
  return { id: 'usual', d: 'range', title: 'This time of year', value: n.say.replace(/\.$/, ''), low: n.record ? `${warmth(n.record.low.temp, u)}, ${n.record.low.year}` : '', high: n.record ? `${warmth(n.record.high.temp, u)}, ${n.record.high.year}` : '', usual: `Usual ${warmth(n.usual.low, u)} to ${warmth(n.usual.high, u)}`, its: `Today ${warmth(n.high, u)}`, from: at(n.usual.low), to: at(n.usual.high), at: at(n.high), says: `${n.say} ${usualSays(n, u)}`, more: { value: warmth(n.high, u), unit: 'today', says: usualSays(n, u) } };
}

/** When the sun's up somewhere, by the sun's own clock there: near enough to know day from night, for a picture. Null where it's up or down all day. */
export function sunAt(lat: number, lon: number, when: number): { at: number; up: number | null; down: number | null } {
  const at = (((when % DAY) / HOUR + lon / 15) % 24 + 24) % 24, year = new Date(when).getUTCFullYear(), turn = (when - Date.UTC(year, 0, 1)) / DAY, tilt = -23.44 * Math.cos(2 * Math.PI * (turn + 10) / 365.24), rad = Math.PI / 180, half = -Math.tan(lat * rad) * Math.tan(tilt * rad);
  if (Math.abs(half) >= 1) return { at: Math.round(at * 10) / 10, up: null, down: null }; const long = Math.acos(half) / rad / 15; return { at: Math.round(at * 10) / 10, up: Math.round((12 - long) * 10) / 10, down: Math.round((12 + long) * 10) / 10 };
}
/** One of their places as it is now, as a lake of its own. */
export function lakeOf(p: { lat: number; lon: number; now: { temp: number; label: string; sky: Hour['sky'] } }, when: number): Scene {
  const { at, up, down } = sunAt(p.lat, p.lon, when), month = new Date(when).getUTCMonth() + (new Date(when).getUTCDate() - 1) / 31, falls = p.now.sky === 'rain' || p.now.sky === 'snow' || p.now.sky === 'storm', much = !falls ? 0 : /heavy/i.test(p.now.label) ? 4 : /light|drizzle|shower/i.test(p.now.label) ? .5 : 1.5;
  return { view: 'shore', now: skyOf({ time: '', at: '', temp: p.now.temp, sky: p.now.sky, label: p.now.label, rain: falls, mm: much, wind: 10 }, at), month: Math.round((p.lat < 0 ? (month + 6) % 12 : month) * 100) / 100, up, down, moon: Math.round(moonAt(when) * 100) / 100 % 1 };
}
