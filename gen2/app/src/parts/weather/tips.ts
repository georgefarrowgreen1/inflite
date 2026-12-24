// Weather's own warnings and tips: what's in the next two days that's worth knowing, and what to do about it. They're read from the forecast that's on the
// screen, so they cost nothing and are there with no connection. One that an official warning is about is left to it. Pure.
import type { AnswerOf } from '@inflite/contract';
import type { GlyphName } from '@inflite/ui';
import { DAY, HOUR, addDays, cap, dayAt, dayName, instantOn, listOf, timeAt, weekday } from '../words.ts';
import { speed, warmth, wayOf, wet, type Fcast, type Hour, type Units } from '../sky.ts';

export type Commute = NonNullable<AnswerOf<'weather.choices'>['choices']['commute']>;
export interface Tip { id: string; level: 'warn' | 'tip'; glyph: GlyphName; title: string; text: string }
/** Gusts in km/h, rain in mm, how it feels in °C, and how warm it may be for snow to settle. */
const WINDY = 50, GALE = 62, DAMAGING = 80, POURING = 8, SOAKING = 20, HOT = 27, VERY_HOT = 32, BITTER = -5, SETTLES = 3, UV_HIGH = 6;
const top = (all: Hour[], of: (h: Hour) => number | undefined, way = 1) => all.reduce<Hour | undefined>((a, h) => { const v = of(h); return v === undefined ? a : a === undefined || way * v > way * of(a)! ? h : a; }, undefined);
/** "a 20% chance", "an 80% chance" */
const chanceOf = (n: number) => `${/^(8|11$|18$)/.test(String(n)) ? 'an' : 'a'} ${n}% chance`;
const feels = (h: Hour) => h.feels ?? h.temp, sum = (all: Hour[]) => all.reduce((n, h) => n + h.mm, 0), /** As the page has it: core says which hours are wet, and a trace isn't. */ isWet = (h: Hour) => h.rain;
/** "this afternoon", "tonight", "tomorrow morning", "overnight", "on Friday evening" */
function when(h: { at: string }, zone: string, now: number): string {
  const day = dayAt(zone, h.at), today = dayAt(zone, now), n = Number(timeAt(zone, h.at).slice(0, 2)), part = n < 6 ? 'night' : n < 12 ? 'morning' : n < 17 ? 'afternoon' : n < 21 ? 'evening' : 'night', small = n < 6;
  if (day === today) return part === 'night' ? 'tonight' : `this ${part}`; if (day === addDays(today, 1)) return small ? 'overnight' : `tomorrow ${part}`; return small ? `in the early hours of ${dayName(day, today).split(' ')[0]}` : `on ${dayName(day, today).split(' ')[0]} ${part}`;
}
const WEAR: [number, string][] = [[0, 'a heavy coat, hat and gloves'], [6, 'a warm coat'], [11, 'a jacket or a warm jumper'], [16, 'a light jacket or a jumper'], [21, 'a light layer'], [25, 'a T-shirt'], [Infinity, 'shorts and something cool']], wearAt = (t: number) => WEAR.find(([most]) => t < most)![1];
/** What each is called in an official warning's title. */
const SAME: Record<string, RegExp> = { storm: /thunder|storm|lightning/i, heavyrain: /rain|flood|precip/i, wind: /wind|gale|gust|storm/i, snow: /snow|blizzard/i, ice: /\bic[ey]|snow|frost|cold|low.temp/i, frost: /frost|\bic[ey]|cold|low.temp/i, fog: /fog/i, heat: /heat|hot|high.temp/i, cold: /cold|frost|low.temp|chill/i };

export function tipsOf(f: Fcast, now: number, u: Units, commute: Commute | null): Tip[] {
  const { zone, hours: all } = f, first = all[0]; if (!first) return []; const out: Tip[] = [], at = (h: Hour) => when(h, zone, now), day = all.filter((h) => Date.parse(h.at) < Date.parse(first.at) + DAY);
  const add = (id: string, level: Tip['level'], glyph: GlyphName, title: string, text: string) => { if (!f.warnings.some((w) => SAME[id]?.test(w.title))) out.push({ id, level, glyph, title, text }); };

  const storm = all.find((h) => h.sky === 'storm'); if (storm) add('storm', 'warn', 'storm', 'Thunderstorms possible', `${cap(at(storm))}, from about ${timeAt(zone, storm.at)}. Expect lightning, downpours and sudden gusts.`);
  const pours = top(day, (h) => h.sky === 'snow' ? 0 : h.mm), much = sum(day.filter((h) => h.sky !== 'snow')); if (pours && (pours.mm >= POURING || much >= SOAKING)) add('heavyrain', 'warn', 'rain', 'Heavy rain', `${wet(much, u)} in the next 24 hours, heaviest ${at(pours)}. Expect standing water and spray on the roads.`);
  const gusty = top(all, (h) => h.gust), gust = gusty?.gust ?? 0; if (gusty && gust >= WINDY) add('wind', gust >= GALE ? 'warn' : 'tip', 'wind', gust >= DAMAGING ? 'Damaging gusts' : gust >= GALE ? 'Gales' : 'Windy', `Gusts of up to ${speed(gust, u)} ${at(gusty)}${gusty.dir === undefined ? '' : `, from ${wayOf(gusty.dir)}`}.${gust >= GALE ? ' Tie down anything loose outside.' : ''}`);
  const snows = all.filter((h) => h.sky === 'snow' && h.temp <= SETTLES), snow = snows[0]; if (snow && sum(snows) >= .5) add('snow', 'warn', 'snow', 'Snow', `${cap(at(snow))}, from about ${timeAt(zone, snow.at)}. It could settle, so leave more time to travel.`);
  // (freezing, with rain on the ground from the six hours before, or falling)
  const icy = all.find((h, i) => h.temp <= .5 && (isWet(h) || all.slice(Math.max(0, i - 6), i).some((x) => x.mm >= .2))); if (icy) add('ice', 'warn', 'snow', 'Icy patches', `Wet ground, and ${warmth(icy.temp, u)} ${at(icy)}. Pavements and side roads could be slippery.`);
  const dark = all.filter((h) => { const n = Number(timeAt(zone, h.at).slice(0, 2)); return n >= 18 || n < 9; }), cold = top(dark, (h) => h.temp, -1); if (cold && !icy) {
    const round = dark.filter((h) => Math.abs(Date.parse(h.at) - Date.parse(cold.at)) <= 6 * HOUR && h.temp <= cold.temp + 1.5), still = round.every((h) => h.sky === 'moon' || h.sky === 'sun') && round.reduce((n, h) => n + h.wind, 0) / round.length < 10;
    if (cold.temp <= 0) add('frost', 'warn', 'snow', 'Frost', `Down to ${warmth(cold.temp, u)} ${at(cold)}. Leave time to clear the car, and bring tender plants in.`); else if (cold.temp <= 3 && still) add('frost', 'tip', 'snow', 'Frost on the ground', `Down to ${warmth(cold.temp, u)} ${at(cold)}, clear and calm, so grass and car roofs could freeze.`);
  }
  const fog = day.find((h) => h.sky === 'fog'); if (fog) add('fog', 'warn', 'fog', 'Fog', `Likely ${at(fog)}, from about ${timeAt(zone, fog.at)}. Leave more time on the roads.`);
  const hot = top(all, feels); if (hot && feels(hot) >= HOT) { const very = feels(hot) >= VERY_HOT; add('heat', very ? 'warn' : 'tip', 'sun', very ? 'Very hot' : 'Hot', `Feels like ${warmth(feels(hot), u)} ${at(hot)}. Drink plenty, and find shade around midday.${very ? ' Look in on anyone who might struggle with it.' : ''}`); }
  const bitter = top(all, feels, -1); if (bitter && feels(bitter) <= BITTER) add('cold', 'warn', 'snow', 'Bitterly cold', `Feels like ${warmth(feels(bitter), u)} ${at(bitter)}. Wear a hat, gloves and layers.`);
  const uv = top(day.filter((h) => dayAt(zone, h.at) === dayAt(zone, now)), (h) => h.uv); if (uv && Math.round(uv.uv!) >= UV_HIGH) add('uv', 'tip', 'sun', 'Strong sun', `UV ${Math.round(uv.uv!)} at about ${timeAt(zone, uv.at)}. Use sunscreen, and find shade around midday.`);

  // what they'll be out in: from seven to ten at night, and from eight in the evening it's tomorrow's
  const today = dayAt(zone, now), late = timeAt(zone, now) >= '20:00', on = late ? addDays(today, 1) : today, [from, to] = ['07:00', '22:00'].map((t) => Date.parse(instantOn(zone, on, t))), out2 = all.filter((h) => { const t = Date.parse(h.at); return t >= from! && t + HOUR > now && t < to!; });
  if (out2.length) {
    // (a time and a chance are always the same hour's, the likeliest's. What's falling now has no chance: core may have it from what's measured, with the forecast's own beside it)
    const wets = out2.filter(isWet), wetNow = wets.find((h) => Date.parse(h.at) <= now && !/ soon$/.test(f.now.label)), one = wetNow ?? top(wets.length ? wets : out2, (h) => h.chance ?? (wets.length ? 100 : undefined)), odds = wetNow ? undefined : one?.chance, snowing = one?.sky === 'snow', total = sum(wets);
    if (one && (wets.length || odds! >= 50)) add('umbrella', 'tip', 'drop', odds === undefined || odds >= 60 ? 'Take an umbrella' : 'Maybe an umbrella', `${wetNow ? `It’s ${snowing ? 'snowing' : 'raining'} now` : `${snowing ? 'Snow' : 'Rain'} is ${(odds ?? 100) >= 50 ? 'likely' : 'possible'} ${at(one)}${odds === undefined ? '' : `, with ${chanceOf(odds)}`}`}.${wets.length && total ? ` ${cap(wet(total, u))} in all.` : ''}`);
    else if (one && odds! >= 25) add('umbrella', 'tip', 'drop', 'Maybe an umbrella', `There’s ${chanceOf(odds!)} of a shower ${at(one)}. Most of the day stays dry.`);
    const cool = top(out2, feels, -1)!, warm = top(out2, feels)!, [lo, hi] = [feels(cool), feels(warm)], [a, b] = Date.parse(cool.at) < Date.parse(warm.at) ? [wearAt(lo), wearAt(hi)] : [wearAt(hi), wearAt(lo)], proof = [...wets.length ? ['waterproof'] : [], ...out2.some((h) => (h.gust ?? 0) >= 45) ? ['windproof'] : []];
    add('wear', 'tip', 'shoes', late ? 'What to wear tomorrow' : 'What to wear', `Feels like ${warmth(lo, u)}${Math.round(hi - lo) >= 3 ? ` to ${warmth(hi, u)}` : ''}: ${hi - lo < 5 ? wearAt(lo) : a === b ? a : `${a}, then ${b} later`}.${proof.length ? ` Something ${listOf(proof)}.` : ''}`);
  }
  if (commute?.on) next: for (const d of [today, addDays(today, 1)]) if (weekday(d) < 6) for (const t of [commute.am, commute.pm]) {
    const go = Date.parse(instantOn(zone, d, t)), h = all.find((x) => { const s = Date.parse(x.at); return s <= go && go < s + HOUR; }); if (!h || go < now - 9e5 || go > now + 20 * HOUR) continue;
    const says = [isWet(h) ? h.sky === 'snow' ? 'snow' : 'rain' : (h.chance ?? 0) >= 30 ? `${chanceOf(h.chance!)} of rain` : 'dry', ...h.sky === 'fog' ? ['fog'] : [], `${warmth(h.temp, u)}${Math.abs(feels(h) - h.temp) >= 3 ? `, which feels like ${warmth(feels(h), u)}` : ''}`, ...(h.gust ?? 0) >= 45 ? [`gusts of ${speed(h.gust!, u)}`] : []];
    add('commute', 'tip', 'clock', `Going at ${t}${d === today ? '' : ' tomorrow'}`, `${cap(says.length === 2 ? says.join(', and ') : listOf(says))}.`); break next;
  }
  return out.sort((a, b) => Number(b.level === 'warn') - Number(a.level === 'warn'));
}
