// The look-ups that only read: a day, free time, the weather, somebody, anything by its words, and one thing in full. Each reads through
// the `c` it's given and nothing else, so that the trial and the tests can hand it a made-up life. What it says back is short plain lines,
// each with its own day, time and name in it, as that's what the answer's held against. Anything somebody else wrote goes in as theirs.
import type { Item, ItemOf } from '@inflite/contract';
import type { Block, Find, MindPicture, Pin, Tone } from '../../../native/parts-mind.ts';
import { detailOf, glyphOf, hrefOf } from '../../../parts/kinds.ts';
import { signOf } from './sign.ts';
import { plainOf } from '../../../parts/note.ts';
import { chanceOf, hoursOn } from '../../../parts/sky.ts';
import { addDays, birthdayName, cap, dateName, dayAt, dayShort, daysFrom, degrees, lengthName, listOf, speed, timeAt, weekday } from '../../../parts/words.ts';
import { nextBirthday, onePerson, spotOf } from '../answers.ts';
import { NOUN, USUAL, skySaid, slots } from '../judge.ts';
import { PARTS, best, clockOf as clockAt, firstName, fits, flat, gaps, minutesOf, momentsOf, recordOf, soonest, type Moment, type Placed, type Records } from '../records.ts';
import { keywords, type Sport } from '../read.ts';
import type { Clock } from '../when.ts';
import { ask, called, dated, mailIsTheirs, skyOn } from './change.ts';
import { quoted, told as clean } from './check.ts';
import { clockOf, dayIn, find, numberIn, oneIn, soon, told, wordIn } from './coach-reads.ts';
import { daysPast, findOf, inside, lineOf, toneOf } from './looks-day.ts';
import { what_they_did } from './looks-past.ts';
import { askedPast, doneThen, endsIn, stretchIn, withoutWhen } from './period.ts';
import { litLines } from './letters.ts'; import { toldOf } from './others.ts'; import { handed, readLetter, sizeFor } from '../next/letter.ts'; import { WHOLE } from '../next/whole.ts';
import type { Args, Ctx, Found, Look } from './types.ts';
export { daysPast, findOf, lineOf, toneOf } from './looks-day.ts';

const facts = (c: Ctx) => c.known as string[], recs = (c: Ctx) => c.r as Records;
/** Nothing came of it, said to the model and shown to nobody unless it chooses to say so. */
export const none = (text: string): Found => ({ text, facts: [text] });
/** Something somebody else could have written: it's in a shared space, or came from outside. */
export const others = (i: Item, r: Records) => i.space !== 'me' || i.source !== 'inflite' || i.owner !== r.account;
/* ---- a day ---- */
const pinOf = (m: Placed, c: Clock): Pin => { const time = timeAt(c.zone, m.at!); return { id: m.id, at: Math.round(minutesOf(time) / 60 * 100) / 100, time, glyph: signOf(m), is: 'found' }; };
export async function pictureOf(r: Records, day: string, all: Placed[], says: string): Promise<{ picture: MindPicture; said?: string }> { const s = await skyOn(r, day); return { picture: { p: 'day', pins: all.filter((m) => m.slot === 'timed' && m.at && dayAt(r.clock.zone, m.at) === day).slice(0, 10).map((m) => pinOf(m, r.clock)), ...(s.wet.length ? { wet: s.wet } : {}), ...(s.said ? { wetSaid: s.said } : {}), up: s.up, down: s.down, says }, ...(s.said ? { said: s.said } : {}) }; }
const LONGEST = 31;
const read_day: Look = {
  name: 'read_day', about: 'Everything on a day, or a run of days: what’s booked, with whom, where and when to leave, training, to-dos and bills due, with the weather. Use it first for anything about when they’re busy, what’s on, or how a day looks.',
  takes: [{ name: 'day', about: 'the day: today, Saturday, 2026-12-26', is: 'text' }, { name: 'to', about: 'the last day, for several', is: 'text', may: true }],
  busy: (a) => `Looking at ${wordIn(a, 'day') ? spanSaid(a) : 'the day'}`,
  async run(a, c) {
    const r = recs(c), k = clockOf(c), past = daysPast(c), then = doneThen(c.asked, c.before, k), x = endsIn(wordIn(a, 'day'), wordIn(a, 'to'), k, past || !!then, dayIn);
    // (what they did in some stretch that's been is told whole, whichever day of it was asked for here, or when that was some other day)
    if (then && (!x.from || x.from < then.from || (x.to ?? x.from) > then.to || daysFrom(x.from, x.to ?? x.from) > 6 || x.from === then.from && !x.to)) return what_they_did.run({ when: wordIn(a, 'day'), to: wordIn(a, 'to') }, c); if (x.unread) return none(`“${called(wordIn(a, 'day'))}” isn’t a day that can be read. Give it as a date, or as they said it.`);
    const day = x.from ?? k.today, last = x.to ?? day, to = last < day ? day : daysFrom(day, last) > LONGEST ? addDays(day, LONGEST) : last, all = momentsOf(await r.days(day, to)).filter((m) => m.type !== 'message'), one = day === to, name = one ? dated(day, k.today) : `${dated(day, k.today)} to ${dated(to, k.today)}`;
    if (!all.length) { const s = one ? await pictureOf(r, day, [], `Nothing’s on ${name}`) : null; return { ...told([`Nothing is on ${name}.`, s?.said && `${s.said}, ${name}`]), ...(s ? { picture: s.picture } : {}) }; }
    // (over several days, what's booked says more than what's to do, so that's what's left when there's not the room for both)
    const order = one ? all : [...all.filter((m) => m.slot !== 'to-do'), ...all.filter((m) => m.slot === 'to-do')], timed = all.filter((m) => m.slot === 'timed' && m.at), pic = one ? await pictureOf(r, day, all, `${cap(name)}: ${timed.slice(0, 6).map((m) => `${timeAt(k.zone, m.at!)} ${inside(m)}`).join(', ') || inside(all[0]!)}`) : null, lines = order.map((m) => lineOf(m, k));
    return { ...told([one ? null : `${all.length} things, ${name}`, pic?.said && `${pic.said}, ${name}`, ...lines], { finds: (timed.length ? timed : all).slice(0, 6).map((m) => findOf(m, k)), facts: lines }), ...(pic ? { picture: pic.picture } : {}) };
  },
};
const spanSaid = (a: Args) => { const day = wordIn(a, 'day'), to = wordIn(a, 'to'), say = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) ? dateName(s, s) : s.replace(/^(?:Today|Tomorrow|Yesterday|This|Next|The)\b/, (w) => w.toLowerCase()); return `${say(day).slice(0, 30)}${to && to !== day ? ` to ${say(to).slice(0, 30)}` : ''}`; };

/* ---- free time ---- */
const WAYS = ['ride', 'run', 'swim', 'walk', 'strength', 'other'] as const;
/** What's in the way that day, with the way there, and as long to come back when it isn't known: they can't be free while they're travelling. */
function filled(all: Placed[], day: string, zone: string, room: number): { from: number; to: number; m: Placed }[] {
  return all.flatMap((m) => { if (m.day !== day || m.slot !== 'timed' || !m.at || m.type === 'message') return []; const at = (t: string | number) => { const d = dayAt(zone, t); return d < day ? 0 : d > day ? 1440 : minutesOf(timeAt(zone, t)); }, from = at(m.at), to = m.until ? at(m.until) : Math.min(1440, from + 60), way = m.leave ? Math.max(0, from - at(m.leave)) : 0; return [{ from: Math.max(0, from - way - room), to: Math.min(1440, to + way + room), m }]; }).sort((a, b) => a.from - b.from);
}
const find_time: Look = {
  name: 'find_time', about: 'When they’re free for long enough, best first: it counts getting there and back, when they like to start, rain and daylight. Use it for “when can I”, “is there time for”, or before moving or adding something without a time.',
  takes: [{ name: 'minutes', about: 'how long it takes', is: 'number' }, { name: 'from', about: 'the first day to look at. Today if left out', is: 'text', may: true }, { name: 'to', about: 'the last day. A week on if left out', is: 'text', may: true }, { name: 'part', about: 'part of the day', is: 'choice', of: ['morning', 'afternoon', 'evening'], may: true }, { name: 'outside', about: 'what it is, when it’s done outdoors or is training', is: 'choice', of: WAYS, may: true }],
  busy: () => 'Finding a time that’s free',
  async run(a, c) {
    const r = recs(c), k = clockOf(c), sport = oneIn(a, 'outside', WAYS) as Sport | undefined, long = numberIn(a, 'minutes', 10, 720) ?? (sport ? USUAL[sport] : 60), first = dayIn(wordIn(a, 'from'), k) ?? k.today, from = first < k.today ? k.today : first, last = dayIn(wordIn(a, 'to'), k) ?? (wordIn(a, 'from') ? from : addDays(from, 6)), to = last < from ? from : daysFrom(from, last) > 20 ? addDays(from, 20) : last, part = oneIn(a, 'part', ['morning', 'afternoon', 'evening'] as const);
    const likes = await soon(ask(c, 'likes.get', {})), room = Math.min(60, likes?.times.room ?? 0), early = likes?.times.before ? minutesOf(likes.times.before) : 420, all = momentsOf(await r.days(from, to)), now = minutesOf(timeAt(k.zone, k.now)), sky = sport && sport !== 'strength' && sport !== 'swim' ? await slots(r, { sport, minutes: long, from, to, ...(part ? { part } : {}) }).catch(() => null) : null, lines: string[] = [], finds: Find[] = [];
    // (outside, the best of each day is worked out from the sky and the light. It's told only where getting to what's round it still leaves room)
    const free = (day: string): [number, number][] => { const clear = (likes?.times.clear ?? []).filter((x) => x.days.includes(weekday(day))).map((x) => { const f = minutesOf(x.from), t = minutesOf(x.to); return { from: f, to: t > f ? t : 1440 }; }), [lo, hi] = part ? PARTS[part].map(minutesOf) as [number, number] : [early, 1290], start = Math.max(lo, day === k.today ? Math.ceil((now + 10) / 15) * 15 : lo); return start >= hi ? [] : gaps([...filled(all, day, k.zone, room), ...clear].sort((x, y) => x.from - y.from), start, hi, long); };
    if (sky?.all.length) for (const s of sky.all) { const its = free(s.day), g = its.find(([x, y]) => x <= s.from && y >= s.to) ?? its[0]; if (!g) continue; const at = g[0] <= s.from && g[1] >= s.to ? s.from : g[0], said = at === s.from ? skySaid(s) : ''; if (lines.length < 5) { lines.push(`${dated(s.day, k.today)}, ${clockAt(at)} to ${clockAt(at + long)} for a ${lengthName(long)} ${NOUN[sport!]}${said ? `: ${said}` : ''}. They’re free ${clockAt(g[0])} to ${clockAt(g[1])}`); finds.push(find(`free-${s.day}`, 'clock', 'go', `${cap(dayShort(s.day, k.today))}, ${clockAt(at)}`, said ? cap(said) : `Free until ${clockAt(g[1])}`, `/day/${s.day}`)); } }
    else for (let day = from; day <= to && lines.length < 7; day = addDays(day, 1)) for (const [x, y] of free(day).slice(0, 3)) { const next = filled(all, day, k.zone, room).find((b) => b.from >= y); lines.push(`${dated(day, k.today)}, free ${clockAt(x)} to ${clockAt(y)}, ${lengthName(y - x)}${next && y === next.from ? `, before ${next.m.leave ? 'leaving for ' : ''}${inside(next.m)}` : ''}`); if (finds.length < 4) finds.push(find(`free-${day}-${x}`, 'clock', 'calm', `${cap(dayShort(day, k.today))}, ${clockAt(x)} to ${clockAt(y)}`, lengthName(y - x), `/day/${day}`)); }
    const span = from === to ? dated(from, k.today) : `${dated(from, k.today)} to ${dated(to, k.today)}`; if (!lines.length) return none(`There’s no ${lengthName(long)} free ${part ? `in the ${part} ` : ''}on ${span}.`);
    return told([`Free for ${lengthName(long)}, ${sky?.all.length ? 'best first' : 'in order'}, ${span}:`, ...lines, likes?.times.before && `They like nothing before ${likes.times.before}`], { finds });
  },
};

/* ---- the weather ---- */
const weather: Look = {
  name: 'weather', about: 'The forecast for a day, at home or anywhere: the high and low, when it rains and stops, wind, sunrise and sunset, warnings. Use it for the weather, or before saying whether to go out, what to wear or when to leave.',
  takes: [{ name: 'day', about: 'the day. Today if left out', is: 'text', may: true }, { name: 'place', about: 'a town or somewhere they’ve saved. Home if left out', is: 'text', may: true }],
  busy: (a) => wordIn(a, 'place') ? `Checking the sky over ${wordIn(a, 'place').slice(0, 30)}` : 'Checking the sky',
  async run(a, c) {
    const r = recs(c), k = clockOf(c), day = dayIn(wordIn(a, 'day'), k) ?? k.today, q = wordIn(a, 'place'), at = await spotOf(r, q || undefined); if (!at) return none(q ? `There’s nowhere called ${called(q)} in the forecast’s own list of places.` : 'They haven’t said where home is, so there’s no weather for it.');
    if (day < k.today) return none('That day’s been, and only days still to come have a forecast.'); const f = await r.weather(at, day === k.today ? undefined : day), its = f.days.find((d) => d.date === day), hours = hoursOn(f, day), name = dated(day, k.today), where = called(f.place || at.label); if (!its && !hours.length) return none(`The forecast for ${where} doesn’t reach ${name}.`);
    const wet: [number, number][] = []; for (const h of hours) if (h.rain) { const x = minutesOf(h.time) / 60, last = wet.at(-1); if (last && last[1] === x) last[1] = x + 1; else wet.push([x, x + 1]); } const put = (n: number) => clockAt(n * 60 === 1440 ? 1440 : n * 60).replace(/^00:00$/, n === 24 ? 'midnight' : '00:00'), rain = wet.length ? `Rain ${listOf(wet.slice(0, 4).map(([x, y]) => `${put(x)} to ${put(y)}`))}` : hours.length ? 'No rain in any hour there is' : '';
    const sun = its?.sunrise && its.sunset ? [timeAt(f.zone, its.sunrise), timeAt(f.zone, its.sunset)] : null, some = hours.filter((h, i) => i % 3 === 0 && (day !== k.today || Date.parse(h.at) + 36e5 > k.now)).slice(0, 7), warn = f.warnings?.filter((w) => dayAt(f.zone, w.from) <= day && (!w.to || dayAt(f.zone, w.to) >= day)) ?? [];
    const lines = [its && `${name} in ${where}: ${its.say} ${degrees(its.high)} at the warmest and ${degrees(its.low)} at the coldest, ${its.chance === undefined ? '' : `${chanceOf(its.chance)} of rain, `}wind up to ${speed(its.wind)}`, rain && `${rain}, ${name}`, sun && `The sun’s up at ${sun[0]} and down at ${sun[1]}, ${name}`, ...some.map((h) => `${h.time}, ${h.label.toLowerCase()}, ${degrees(h.temp)}, wind ${speed(h.wind)}`), ...warn.slice(0, 2).map((w) => `A ${w.level} warning: ${called(w.title)}`)];
    const [up, down] = sun ? sun.map((t) => minutesOf(t) / 60) as [number, number] : [7.5, 18.5], href = `/weather?day=${day}`, detail = `${where}, ${dayShort(day, k.today)}`, pins: Pin[] = some.filter((h) => minutesOf(h.time) >= 360).map((h) => ({ id: `w-${h.time}`, at: minutesOf(h.time) / 60, time: h.time, glyph: h.rain ? 'rain' : h.sky === 'sun' ? 'sun' : 'weather', is: 'found' }));
    return { ...told(lines, { finds: [find(`sky-${day}-${flat(where)}`, 'weather', 'rain', its?.say.replace(/\.$/, '') || rain, detail, href)] }), picture: { p: 'day', pins, ...(wet.length ? { wet, wetSaid: rain } : {}), up, down, says: `${cap(name)} in ${where}: ${its?.say ?? rain}` } };
  },
};

/* ---- somebody ---- */
/** How old they are, and how old they'll be: the one's asked for as often as the other. */
const ageAt = (b: { day: string; turns?: number }, today: string): string => b.day === today ? `${b.turns!} today` : `${b.turns! - 1} now, turning ${b.turns!}`;
const people: Look = {
  name: 'people', about: 'One person or business they know: how to reach them, their birthday, what’s noted about them, the last time and the next they’re in the diary. Use it before anything about somebody by name.',
  takes: [{ name: 'who', about: 'their name, or what they are: Ada, my mum. “birthdays” for whose are coming up', is: 'text' }], busy: (a) => `Looking up ${wordIn(a, 'who').slice(0, 30) || 'them'}`,
  async run(a, c) {
    const r = recs(c), k = clockOf(c), q = wordIn(a, 'who') || c.asked, all = await r.things();
    if (/\bbirthdays?\b/i.test(q)) { const near = all.filter((i): i is ItemOf<'person'> => i.type === 'person' && !!i.data.birthday && !i.sealed).map((i) => ({ i, ...nextBirthday(i.data.birthday!, k.today) })).sort((x, y) => x.day < y.day ? -1 : 1).slice(0, 8); return near.length ? told(near.map((x) => `${called(x.i.title)}, ${dated(x.day, k.today)}, in ${daysFrom(k.today, x.day)} days${x.turns ? `, ${ageAt(x, k.today)}` : ''}`), { finds: near.slice(0, 4).map((x) => find(x.i.id, 'heart', 'heart', x.i.title, cap(dateName(x.day, k.today)), hrefOf(x.i))) }) : none('Nobody’s birthday is written down.'); }
    const p = await onePerson(r, q, { typed: c.asked, facts: facts(c) }); if ('no' in p) return none([p.no.say, p.no.detail, p.no.choices?.map((x) => x.label).join(', ')].filter(Boolean).join(' ')); const { who } = p, d = recordOf(who, all)?.data, ids = new Set([who.id, who.account, recordOf(who, all)?.id].filter(Boolean)), first = flat(firstName(who.name)), name = called(who.name);
    const theirs = momentsOf(await r.days(addDays(k.today, -61), addDays(k.today, 61))).filter((m) => m.type !== 'message' && !m.sealed && (m.with?.some((x) => ids.has(x.id)) || all.some((i) => i.id === m.item && i.type === 'event' && (i.data.people ?? []).some((x) => ids.has(x))) || flat(m.title).split(' ').includes(first))), next = soonest(theirs).slice(0, 3), was = theirs.filter((m) => m.past).at(-1), b = d?.birthday ? nextBirthday(d.birthday, k.today) : null;
    return told([`${name}${who.kind === 'business' ? ', a business' : ''}${who.account ? ', on InFlite with them' : ''}`, d?.phones.length ? `${name}’s phone: ${d.phones.join(', ')}` : null, d?.emails.length ? `${name}’s email: ${d.emails.join(', ')}` : null, d?.address ? `${name}’s address: ${called(d.address)}` : null, b && `${name}’s birthday is ${birthdayName(d!.birthday!)}: next on ${dated(b.day, k.today)}, in ${daysFrom(k.today, b.day)} days${b.turns ? `, ${ageAt(b, k.today)}` : ''}`, d?.notes ? `Noted about ${name}: ${clean(d.notes).slice(0, 300)}` : null, ...next.map((m) => `Next with ${name}: ${lineOf(m, k)}`), was && `Last with ${name}: ${lineOf(was, k)}`, !next.length && `Nothing with ${name} in the next two months`],
      { finds: [find(who.id, 'people', 'heart', who.name, d?.phones[0] ?? d?.emails[0] ?? (b ? `Birthday ${birthdayName(d!.birthday!)}` : undefined), `/people/${encodeURIComponent(who.id)}`), ...next.slice(0, 2).map((m) => findOf(m, k)), ...(was ? [findOf(was, k)] : [])] });
  },
};

/* ---- anything, by its words ---- */
/** What's only what they were doing, and never the name of anything. */
const DOING = /^(?:did|done|doing|happen(?:ed)?|went|go|gone|been|activit\w+|things?|stuff|everything|anything|rides?|riding|rode|runs?|running|ran|swims?|swimming|swam|train(?:ed|ing)?|sessions?|many|times?|often|last|past|previous|days?|weeks?|months?|years?)$/;
/** It's training they're talking about. */
const TRAINS = /\b(?:rid(?:e|es|ing|den)|rode|cycl(?:e|es|ed|ing)|runs?|ran|running|jog\w*|swims?|swam|swimming|walks?|walked|hikes?|gym|train(?:ing|ed)?|sessions?|workouts?|activit(?:y|ies)|race[sd]?|races|marathon|10k|5k|parkrun|miles?|km|strava|garmin)\b/i;
/** Whether it's the word that was looked for, or that with an ending of its own: "plan" is in "Planning", and "book" isn't in "Booker". */
const isWord = (w: string, h: string): boolean => { if (h === w || /* (as much of a long word as they'd say: "physio") */ w.length > 4 && h.startsWith(w)) return true; const a = w.replace(/(?:ies|y)$/, 'y'), b = h.replace(/(?:ies|y)$/, 'y'); if (a === b) return true; const [s, l] = w.length < h.length ? [w, h] : [h, w], more = l.startsWith(s) ? l.slice(s.length) : s.endsWith('e') && l.startsWith(s.slice(0, -1)) ? l.slice(s.length - 1) : ''; return !!more && s.length > 2 && (/^e?s$/.test(more) || h === l && (/^(?:e?d|ings?)$/.test(more) || more.startsWith(s.at(-1)!) && /^(?:ed|ings?)$/.test(more.slice(1)))); };
const search_everything: Look = {
  name: 'search_everything', about: 'Finds anything by words in it: notes, lists, files, plans, trips, people, bills and mail. Use it when they ask where or when something is and it isn’t clear what kind of thing. Then use read_thing or read_mail for what’s in it.',
  takes: [{ name: 'words', about: 'one to three words that would be in it', is: 'text' }], busy: (a) => `Looking for ${wordIn(a, 'words').slice(0, 40) || 'it'}`,
  async run(a, c) {
    const r = recs(c), k = clockOf(c), span = askedPast(c.asked, c.before, k), given = wordIn(a, 'words') || keywords(withoutWhen(c.asked)).slice(0, 3).join(' '), past = daysPast(c), when = span ?? stretchIn(given, k, past), q = when ? keywords(withoutWhen(given)).filter((w) => !DOING.test(w)).slice(0, 4).join(' ') : given;
    // (words that only say when aren't in anything: what was done then is another look-up's to say, and it's asked here and now)
    if (!q) return when ? span || past ? what_they_did.run({ when: span ? '' : given }, c) : read_day.run({ day: when.from, to: when.to }, c) : none('There’s nothing to look for.');
    // (what's been looked for is whole words, and not the start of some: "art" isn't what "Artisan" has in it, nor is "shop" what "shopping" asked for. And what's long gone is only found when it's what's been, or their training, that they're asking about: with enough years of rides there's one with any word there is in its name)
    const every = await r.things(), by = new Map(every.map((i) => [i.id, i])), shut = new Set(every.filter((i) => i.sealed).map((i) => i.id)), words = keywords(q).flatMap((w) => flat(w).split(' ')), has = (t: string) => { const all = flat(t).split(' '); return words.filter((w) => all.some((h) => isWord(w, h))).length; }, back = !past && !span && !TRAINS.test(`${c.asked} ${given}`), dayOf = (i: Item) => i.starts ? dayAt(k.zone, i.starts) : undefined, long = (i?: Item) => { const d = i && (i.type === 'activity' || i.type === 'event') ? dayOf(i) : undefined; return !!d && !(i!.data as { repeat?: unknown }).repeat && back && !(flat(q).includes(' ') && ` ${flat(i!.title)} `.includes(` ${flat(q)} `)) && d < addDays(k.today, i!.type === 'activity' ? -28 : -365); };
    /** What's to come or has no day first, and then the latest. */
    const far = (i: Item) => { const d = dayOf(i); return !d || d >= k.today ? 0 : daysFrom(d, k.today); }, all = every.filter((i) => !i.sealed && i.title && i.type !== 'message'), of = (its: Item[]) => best(q, its, (i) => i.title).filter((i) => has(i.title) === words.length), late = of(all.filter((i) => !long(i))), /* (with nothing newer, what was in the diary long ago is the answer: when they last had a jab, or where they stayed) */ near = (late.length ? late : of(all.filter((i) => i.type === 'event'))).sort((x, y) => Number(fits(q, y.title) === 1) - Number(fits(q, x.title) === 1) || far(x) - far(y)), then = near.filter((i) => span && i.starts && dayAt(k.zone, i.starts) >= span.from && dayAt(k.zone, i.starts) <= span.to), here = (then.length ? near.filter((i) => !i.starts || then.includes(i)) : near).slice(0, 8), more = r.offline ? [] : await soon(r.search(q)) ?? [], ids = new Set(here.map((i) => i.id)), rest = more.filter((x) => !ids.has(x.id) && !shut.has(x.id) && x.type !== 'message' && !long(by.get(x.id)) && (has(`${x.title} ${x.snippet ?? ''}`) * 2 > words.length || flat(x.title).split(' ').every((h) => words.some((w) => isWord(w, h))))).slice(0, 6), mail = !r.offline && await mailIsTheirs(c) ? await soon(r.mail({ q })) ?? [] : [];
    const lines = [...here.map((i) => { const d = detailOf(i, k.zone, k.now); return `${called(i.title)}${d ? `, ${called(d)}` : ''}${i.starts ? `, ${dated(dayAt(k.zone, i.starts), k.today)} at ${timeAt(k.zone, i.starts)}` : ''}`; }), ...rest.map((x) => `${called(x.title)}${x.snippet ? `. ${quoted(x.snippet, 'It', 160)}` : ''}`), ...mail.slice(0, 5).map((m) => `A letter from ${called(m.from)}, ${dated(dayAt(k.zone, m.at), k.today)}: ${called(m.subject || 'No subject')}`)];
    if (!lines.length) return none(`Nothing they have here has “${called(q)}” in it.`);
    return told([`Found for “${called(q)}”:`, ...lines], { finds: [...here.slice(0, 4).map((i) => find(i.id, glyphOf(i), toneOf(i.type), i.title, detailOf(i, k.zone, k.now) || undefined, hrefOf(i))), ...rest.slice(0, 2).map((x) => ({ ...find(x.id, glyphOf(x), toneOf(x.type), x.title || 'Untitled', undefined, hrefOf(x)), ...(x.snippet ? { detail: x.snippet.slice(0, 160), quote: true as const } : {}) })), ...mail.slice(0, 3).map((m) => find(m.id, 'mail', 'sun', m.subject || 'No subject', `${m.from}, ${dayShort(dayAt(k.zone, m.at), k.today)}`, `/mail/${encodeURIComponent(m.id)}`))].slice(0, 6) });
  },
};

/* ---- one thing in full ---- */
/** The lines of something that have to do with what was asked, lit, with those beside them: enough to see where it came from. */
export function litIn(text: string, about: string, most = 6): { text: string; lit?: true }[] {
  const lines = clean(text).split('\n').map((l) => l.trim()).filter(Boolean), want = keywords(about).map(flat).filter((w) => w.length > 2), on = lines.map((l) => { const f = flat(l); return want.filter((w) => f.includes(w)).length; }), top = Math.max(0, ...on), hit = on.findIndex((n) => n === top && n > 0), from = hit < 0 ? 0 : Math.max(0, Math.min(hit - 1, lines.length - most)); return lines.slice(from, from + most).map((l, i) => ({ text: l.length > 240 ? `${l.slice(0, 239).replace(/\s+\S*$/, '')}…` : l, ...(top > 0 && on[from + i]! === top ? { lit: true as const } : {}) }));
}
/** What a file says, as far as InFlite's search has it: the words round its name, and round each word that was asked about. */
async function pieces(r: Records, i: Item, want: string): Promise<string> { const of = [i.title, ...new Set(keywords(want).filter((w) => w.length > 2 && !flat(i.title).includes(flat(w))))].slice(0, 6), got = (await Promise.all(of.map((q) => soon(r.search(q))))).map((x) => x?.find((y) => y.id === i.id)?.snippet?.trim()).filter((x): x is string => !!x), out: string[] = []; for (const g of got) if (!out.some((o) => flat(o).includes(flat(g)))) out.push(g); return out.join('\n'); }
const read_thing: Look = {
  name: 'read_thing', about: 'The whole of one thing they keep, by its name: what a note says, what’s on a list, an event’s details, a trip’s bookings and references, what a file says. Use it once you know what it’s called.',
  takes: [{ name: 'name', about: 'what it’s called, or most of it', is: 'text' }, { name: 'about', about: 'what you want from it', is: 'text', may: true }], busy: (a) => `Reading ${wordIn(a, 'name').slice(0, 40) || 'it'}`,
  async run(a, c) {
    const r = recs(c), k = clockOf(c), q = wordIn(a, 'name'), id = /\b(?:itm|per|plc)_[\w-]+/.exec(`${q} ${c.on}`)?.[0], all = (await r.things()).filter((i) => i.title && i.type !== 'message'), hits = q ? best(q, all, (i) => i.title) : [], i = (q ? undefined : all.find((x) => x.id === id)) ?? all.find((x) => x.id === q) ?? hits[0]; if (!i) return none(`There’s nothing here called “${called(q)}”.`); if (i.sealed) return none(`${called(i.title)} is sealed, so only they can open it.`);
    const name = called(i.title), want = `${wordIn(a, 'about')} ${c.asked}`, theirs = others(i, r) || i.type === 'document' && i.data.kind === 'file', rows: (string | null | undefined)[] = [], near = hits.filter((x) => x !== i && fits(q, x.title) >= fits(q, i.title) - .05).slice(0, 3); let words = '', alone: ReturnType<typeof handed> | undefined;
    /** What's written in it. Somebody else's words, or more of their own than goes in one answer, are read by themselves first, and only the pieces of them are handed on. */
    const read = async (text: string, most = 900): Promise<string> => { if (WHOLE.on && (theirs || text.length > 900)) { const its = { text: toldOf(text, '\n\n').text, name: theirs ? 'Somebody' : 'They' }; alone = handed(await readLetter({ ...its, asked: c.asked, want, asks: c.small, size: sizeFor(c) }), { ...its, clock: k, most }); return alone.text; } return theirs ? quoted(text, 'Somebody', most) : clean(text).replace(/\n+/g, ' / ').slice(0, most); };
    /** What somebody else has put on it, a word or two at a time: in quotes, as all that they've written is, so that it's only ever something that was said. */
    const put_ = (x: string, most = 900): string => WHOLE.on && theirs ? `“${x.replace(/[“”"]/g, '’').slice(0, most)}” (as somebody wrote it)` : x;
    switch (i.type) {
      case 'document': { const d = i.data; if (d.kind === 'list') { const left = (d.checks ?? []).filter((x) => !x.done), done = (d.checks ?? []).filter((x) => x.done); words = left.map((x) => x.text).join('\n'); rows.push(`The list ${name} has ${left.length} still to do and ${done.length} done`, left.length ? `Still to do on ${name}: ${put_(left.slice(0, 40).map((x) => called(x.text)).join(', '))}` : null, done.length ? `Done on ${name}: ${put_(done.slice(0, 15).map((x) => called(x.text)).join(', '))}` : null); }
        else if (d.kind === 'note') { words = plainOf(d.body ?? ''); rows.push(words ? `The note ${name} says: ${await read(words)}` : `The note ${name} is empty`); if (d.checks?.length) rows.push(`On ${name}: ${put_(d.checks.map((x) => `${called(x.text)}${x.done ? ' (done)' : ''}`).join(', '))}`); }
        else { if (d.kind === 'file' && !r.offline) words = await pieces(r, i, want); rows.push(`${name}, ${called(detailOf(i, k.zone, k.now))}`, d.expires ? `${name} runs out on ${dated(d.expires, k.today)}` : null, words ? `${name} says: ${await read(words)}` : d.kind === 'file' ? `What’s inside ${name} can’t be read here, only its name` : null); } break; }
      case 'trip': rows.push(`${name}${i.data.place ? `, in ${called(i.data.place)}` : ''}${i.allDay ? `, ${dated(i.allDay, k.today)}${i.allDayUntil ? ` to ${dated(i.allDayUntil, k.today)}` : ''}` : ''}`, ...i.data.parts.map((p) => `${dated(dayAt(k.zone, p.starts), k.today)}, ${timeAt(k.zone, p.starts)}${p.ends ? ` to ${dayAt(k.zone, p.ends) === dayAt(k.zone, p.starts) ? '' : `${dated(dayAt(k.zone, p.ends), k.today)}, `}${timeAt(k.zone, p.ends)}` : ''}: ${put_(called(p.title))}, a ${p.kind === 'other' ? 'booking' : p.kind}${p.from ? `, from ${called(p.from)}` : ''}${p.to ? ` to ${called(p.to)}` : ''}${p.reference ? `, reference ${put_(called(p.reference), 40)}` : ''}`)); words = i.data.notes ?? ''; if (words) rows.push(`Notes on ${name}: ${await read(words, 400)}`); break;
      default: { const notes = (i.data as { notes?: string }).notes, m = i.starts ? momentsOf(await r.days(dayAt(k.zone, i.starts), dayAt(k.zone, i.starts))).find((x) => x.item === i.id) : undefined; rows.push(m ? lineOf(m, k) : `${name}, ${called(detailOf(i, k.zone, k.now) || 'with nothing more written about it')}${i.starts ? `, ${dated(dayAt(k.zone, i.starts), k.today)} at ${timeAt(k.zone, i.starts)}` : ''}`); words = notes ? plainOf(notes) : ''; if (words) rows.push(`Notes on ${name}: ${await read(words, 600)}`); }
    }
    if (near.length) rows.push(`There’s also ${listOf(near.map((x) => called(x.title)))}`); const lines = !words ? [] : alone?.lit.length ? litLines(words, want, c.asked, 6, alone.lit) : litIn(words, want), block: Block | null = lines.length ? { id: `src-${i.id}`, b: 'source', who: i.title, glyph: glyphOf(i), href: hrefOf(i), lines } : null;
    return told(rows, { finds: [find(i.id, glyphOf(i), toneOf(i.type), i.title, detailOf(i, k.zone, k.now) || undefined, hrefOf(i))], ...(words ? { facts: alone ? alone.facts.map((l) => `${name}: ${l.replace(/^(?:Somebody|They): /, '')}`) : clean(words).split('\n').map((l) => `${name}: ${l}`) } : {}), ...(block ? { blocks: [block] } : {}) });
  },
};
export const READS: readonly Look[] = [read_day, what_they_did, find_time, weather, people, search_everything, read_thing];
