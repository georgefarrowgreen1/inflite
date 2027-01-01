// Whether something can be done, or still be done, around what's there on a day: as it is, if they're out by some time, from some time on, or not. What there is to be in time for is in the diary, or somebody's said when they're coming in a letter. Whatever's in the way is gone round by the same sum.
import type { ItemOf } from '@inflite/contract';
import { dayShort, weekday } from '../../../parts/words.ts';
import { NOUN, USUAL } from '../judge.ts';
import { PARTS, minutesOf, type Listed, type Placed } from '../records.ts';
import { ask } from '../mind/change.ts';
import { lineOf } from '../mind/looks-day.ts';
import { everyLook } from '../mind/looks.ts';
import type { Change } from '../mind/types.ts';
import { clockPut, longPut, onPut, type Fact } from './facts.ts';
import { ALLOWED, EARLY, LATE, at, busy, clocked, coming, dayOf, forDays, idOf, isWith, mins, momentsOn, moreThanRead, spanPut, through, timeIn, told, up, type Finding, type Gathered, type Gathering, type Span, type Timed } from './finding.ts';
import type { DayIn, Thing } from './lines-day.ts';
import type { DayAsk } from './sort.ts';
import { freeOf, gap, latest } from './sums.ts';

/** Something else on the day, and the time it takes up with the way there. */
interface Other { m: Placed; t: Thing; s: Fact }
/** What there is to be in time for. `way`: getting there, where there's any way to go. */
interface Aim { at: Fact; way?: Fact; x?: Other }
const spanOf = (x: Other): Span => x.s.value as Span, atClock = (f: Fact): string => f.put.padStart(5, '0');

export async function fits(a: DayAsk, g: Gathering, f: Finding, made: (o?: Partial<DayIn>, more?: Partial<Gathered>) => Gathered): Promise<Gathered | null> {
  const { r, c } = g, k = r.clock, day = a.from; if (day < k.today) return null; g.busy?.(`Looking at ${dayShort(day, k.today)}`);
  const all = (await momentsOn(r, day, day)).filter((m) => m.type !== 'message'), timed = all.filter(clocked); f.looks('read_day', { day }, all.map((m) => lineOf(m, k)));

  // (they're away, or at something that goes on for days: whether there's room in that is more than a sum can say. Somebody's birthday takes none of it, and what's only for the day is said beside the answer)
  const whole = all.filter((m) => m.slot === 'all-day' && !clocked(m) && m.type !== 'person'); if (all.some((m) => through(m, k.zone)) || whole.some((m) => forDays(m, f))) return null;

  /* ---- what's to be done ---- */
  const ride = a.q ? timed.find((m) => { const i = m.item ? f.things.get(m.item) : undefined; return i?.type === 'activity' && i.data.planned && idOf(m) === a.on?.[0]; }) : undefined, its = ride?.item ? f.things.get(ride.item) as ItemOf<'activity'> : undefined, me = ride && f.thing(ride, false); if (a.q && !ride || ride && (ride.past || Date.parse(ride.at!) <= k.now || !me?.at || !me.ends || dayOf(me.ends) !== day)) return null; if (me && a.minutes && Math.abs(a.minutes - mins(me.long!)) > 5) return null;
  const own = its?.data.sport, sport = a.sport ?? (own === 'row' ? 'other' : own) ?? 'other', long = me?.long ?? (a.minutes ? f.add({ kind: 'length', value: { minutes: a.minutes }, of: 'How long', put: longPut(a.minutes), says: `${longPut(a.minutes)}, as you’ve said`, from: { set: 'words' }, use: 4 }) : a.sport ? f.allowed(USUAL[a.sport], 'How long it takes') : undefined); if (!long) return null; f.of.lasts = long;
  const others = timed.filter((m) => m !== ride).map((m): Other => { const t = f.thing(m, false); return { m, t, s: busy(f, m, t) }; }), over = (from: number, to: number, not?: Other): Other | undefined => others.filter((x) => x !== not && spanOf(x).from < to && spanOf(x).to > from).sort((x, y) => spanOf(x).from - spanOf(y).from)[0];
  const likes = await ask(c, 'likes.get', {}).catch(() => null), before = likes?.times.before ? minutesOf(likes.times.before) : EARLY, soonest = Math.max(day === k.today ? up(at(f.clock) + 10, 5) : 0, Math.min(before, me?.at ? at(me.at) : before));
  const clear = (likes?.times.clear ?? []).filter((x) => x.days.includes(weekday(day))).map((x) => { const from = minutesOf(x.from), to = minutesOf(x.to) > from ? minutesOf(x.to) : 1440, put = `${clockPut(from)} to ${clockPut(to)}`; return f.add({ kind: 'span', value: { from, to, day }, of: 'Kept clear', put, says: `You like to keep ${put} clear`, from: { look: 'read_likes', href: '/settings' }, use: 1 }); });

  /* ---- what there is to be in time for ---- */
  const who = a.names.length ? (await r.people()).filter((p) => a.names.includes(p.name)) : [], withThem = (x: Other) => who.some((p) => isWith(x.m, p)), met = others.filter((x) => x.t.at && (withThem(x) || !!a.on?.includes(idOf(x.m)))).sort((x, y) => at(x.t.at!) - at(y.t.at!))[0]; let mail: Timed | null = null, whose: Listed | undefined, may = false;
  if (who.length && !(met && withThem(met) && (!me?.ends || at(met.t.at!) < at(me.ends)))) {
    const read = (await everyLook()).letters.find((l) => l.name === 'read_mail'); for (const p of who) {
      if (!read || g.left() < 800) break; const look = async (args: { who: string; since?: string }) => { const got = await read.run(args, c).catch(() => null); if (got) f.looks('read_mail', args, got.facts); return got; }; let got = await look({ who: p.name }); if (!got) continue; let x = timeIn(got, p, day, f); if (x === 'two') return null;
      // (they've written more than was read: so whatever they've sent since is read too, as it may not stand any more)
      if (x && moreThanRead(got)) { got = await look({ who: p.name, since: x.sent }); if (!got || moreThanRead(got)) return null; x = timeIn(got, p, day, f); if (!x || x === 'two') return null; } if (x && (!mail || at(x.at) < at(mail.at))) { mail = x; whose = p; }
    } if (!mail && !met) return null; if (mail && met && at(mail.at) > at(met.t.at!)) mail = null;
    // (a time in a letter isn't when somebody's coming until whoever's read it says so. Without that it's only what the letter says, and nothing's put forward on the strength of it. Where they've written since it takes both: with nobody to say so nothing's made of it, and with somebody it's still to be checked, as that's the one letter that would undo it)
    if (mail && whose) { const is = await coming(g, mail, whose, day); if (is === 'no' || !is && mail.since) return null; may = !is || mail.since; }
  }
  const letter = mail, far = (x: Other) => !x.t.leave && !!x.t.where, goes = (x: Other) => `${x.m.title} ${x.m.where ?? ''} ${x.t.where ? (x.t.where.value as { text: string }).text : ''} ${x.t.who.map((w) => (w.value as { name: string }).name).join(' ')}`, set = met || letter || me ? await told(g, f, { ...(letter ? { way: letter.all } : met && far(met) ? { way: goes(met) } : {}), after: its?.title ?? '', sport }) : {};
  let allowed: Fact | undefined; const wayTo = (x: Other): Fact | undefined => x.t.leave && x.t.at ? gap(f.facts, x.t.leave, x.t.at!, { of: 'Getting there', says: (p) => `${p} to get to ${x.t.name.put}` }) ?? undefined : x.t.where ? set.way ?? (allowed ??= f.allowed(ALLOWED, 'Getting there')) : undefined, aimAt = (x: Other): Aim => { const way = wayTo(x); /* (what began the day before has been on since it started) */ return { at: x.t.at ?? f.time(spanOf(x).from, day, x.t.name.put, x.t.name.from), ...(way ? { way } : {}), x }; };
  const by: Aim | undefined = letter ? { at: letter.at, way: set.way ?? (allowed ??= f.allowed(ALLOWED, 'Getting there')) } : met ? aimAt(met) : undefined, after = set.after ?? f.allowed(ALLOWED, 'Afterwards'); if (letter) f.more.push(letter.block);

  /* ---- what comes of it ---- */
  const part = a.part && !by && !me ? PARTS[a.part].map(minutesOf) as [number, number] : undefined; if (a.part && !by && me && (at(me.at!) < minutesOf(PARTS[a.part][0]) || at(me.at!) >= minutesOf(PARTS[a.part][1]))) return null;
  const name = spanPut({ ...a, from: day, to: day, ...(part ? {} : { part: undefined }) } as DayAsk, k.today); f.of.day = f.add({ kind: 'day', value: { day }, of: 'The day', put: name, says: `How ${name} looks`, from: { look: 'read_day', href: `/day/${day}` }, use: 5 });
  const uses = (aim: Aim) => { if (aim.way) f.of.way = aim.way; f.of.after = after; f.of.fixed = aim.at; if (letter && aim.at === letter.at) f.of.by = letter.by; }, page = (o: Partial<DayIn>, more: Partial<Gathered> = {}, not?: Placed) => { for (const m of all) if (m !== not && m.slot !== 'to-do') f.rows.push({ m, f: (m === ride ? me! : others.find((x) => x.m === m)?.t ?? f.thing(m, false)).name.id }); return made({ timed: others.map((x) => x.t), whole: whole.map((m) => f.thing(m, false)), ...(may ? { may: true as const } : {}), ...(me ? { it: me } : {}), ask: { ...a, from: day, to: day, sport }, ...o }, { day, ...more }); };
  /** What they'd say to have it put in, where it's known what it is. */
  const adds = (to?: Fact): { next?: string[] } => a.sport ? { next: [`Add a ${NOUN[sport]} ${onPut(name)}${to ? ` at ${atClock(to)}` : ''} for ${long.put}`] } : {};
  /** Moved to then, by the look-up that moves anything: what it would change is that, and waits for gold. Something new is only offered to be asked for. */
  const to = async (x: Fact, o: Partial<DayIn>): Promise<Gathered | null> => {
    if (!its) return page(o, adds(x)); /* (nobody's sure that it's what it's to be in time for: so it's theirs to ask for) */ if (may) return page(o, { next: [`Move my ${its.title.charAt(0).toLowerCase()}${its.title.slice(1)} to ${atClock(x)} ${onPut(name)}`] }); const look = (await everyLook()).changes.find((l) => l.name === 'move_thing'), args = { what: its.title, on: day, to: `${day} ${atClock(x)}` }, got = await look?.run(args, c).catch(() => null); if (!got) return null; f.looks('move_thing', args, got.facts); const change: Change | undefined = got.change; if (!change) return page(o, { notes: [got.no ?? 'It couldn’t be moved just now.'] }); if (!change.steps.length || change.steps.some((s) => s.target !== its.id)) return null;
    return page(o, { change, notes: change.notes ?? [], ...(change.picture ? { picture: change.picture } : {}) }, ride);
  };
  // (as it is: it's over in time, and nothing else is on)
  if (me && !over(at(me.at!), at(me.ends!)) && (!by || at(me.ends!) + mins(after) + (by.way ? mins(by.way) : 0) <= at(by.at))) { if (by) uses(by); const next = by?.x ?? (by ? undefined : others.filter((x) => spanOf(x).from >= at(me.ends!)).sort((x, y) => spanOf(x).from - spanOf(y).from)[0]); return page({ can: 'is', ...(next ? { over: next.t } : {}) }); }
  // (something new, with nothing to be in time for: the longest gap there is)
  const inWay = me && over(at(me.at!), at(me.ends!)); let aim: Aim | undefined = by ?? (inWay && aimAt(inWay));
  if (!aim) { const free = freeOf(f.facts, day, [...others.map((x) => x.s), ...clear], [Math.max(soonest, part?.[0] ?? 0), part?.[1] ?? LATE], mins(long)).sort((x, y) => y.minutes - x.minutes)[0]; if (!free) return page({ can: 'not', ...(others[0] ? { over: others[0].t } : {}) }); if (free.opens && free.shuts) return page({ can: 'free' }, adds()); if (!free.opens) { f.of.from = free.from; if (!free.shuts) f.of.home = free.to; const x = others.find((o) => spanOf(o).to === at(free.from)); return page({ can: 'after', ...(x ? { over: x.t } : {}) }, adds(free.from)); } const x = others.find((o) => spanOf(o).from === at(free.to)); aim = x ? aimAt(x) : { at: free.to }; }
  // (before: as late as that can be, and going round whatever's in the way of it)
  const been = new Set<Other>(); for (let i = 0; i < 8; i++) { const got = latest(f.facts, { fixed: aim.at, long, after, ...(aim.way ? { way: aim.way } : {}) }); if (!got || at(got.out) < soonest) break; const hit = over(at(got.out), at(got.home) + mins(after), aim.x); if (hit) { if (been.has(hit)) break; been.add(hit); aim = aimAt(hit); continue; }
    uses(aim); f.of.out = got.out; f.of.home = got.home; const knows = (x: Fact | undefined) => !x || !('idea' in x.from); return await to(got.out, { can: 'by', ...(at(got.out) - soonest < 20 ? { tight: true as const } : {}), ...(knows(aim.way) && knows(after) ? { told: true as const } : {}), ...(aim.x ? { over: aim.x.t } : {}) }); }
  // (and after: once that's been, and they're back from it)
  const back = letter && by && (() => { const way = by.way ? mins(by.way) : 0, from = Math.max(0, at(by.at) - way), end = Math.min(1440, up(at(by.at) + way, 5)), put = `${clockPut(from)} to ${clockPut(end)}`; return f.add({ kind: 'span', value: { from, to: end, day }, of: 'Meeting them', put, says: `Meeting them, ${put}`, from: { sum: 'ends', of: [by.at.id, ...(by.way ? [by.way.id] : [])] }, use: 1 }); })();
  const later = freeOf(f.facts, day, [...others.map((x) => x.s), ...clear, ...(back ? [back] : [])], [soonest, LATE], mins(long)).find((x) => !x.opens && (!by || at(x.from) >= at(by.at))); if (by) { f.of.fixed = by.at; if (letter) f.of.by = letter.by; }
  // (there'd be room but for the time that's allowed to get there and for afterwards: so that's said, as they may need less)
  if (!later && aim) { const from = at(aim.at) - mins(long); if (from >= soonest && !over(from, at(aim.at), aim.x)) uses(aim); }
  if (!later && may) return null; if (!later) return page({ can: 'not', ...((by?.x ?? inWay) ? { over: (by?.x ?? inWay)!.t } : {}) });
  f.of.from = later.from; if (!later.shuts) f.of.home = later.to; if (back && by?.way) f.of.way = by.way; const x = others.find((o) => spanOf(o).to === at(later.from)); return await to(later.from, { can: 'after', ...(x ? { over: x.t } : {}) });
}
