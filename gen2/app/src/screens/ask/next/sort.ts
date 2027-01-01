// Which questions about their days are answered from facts, and what each of them wants. The reader that's there already says so where it's sure, and then it has to be so of what's in their diary: a name that's in neither the diary nor what's to do isn't one of these, as it may be in a letter. What the reader isn't
// sure of is only one where it has to do with something that's there, and then the model says which of a few sorts it is. Everything else is null, and goes the way it always has. No list of words is added to here, or is to be: it's decided by what the question's made of, and by what there is.
import type { Own } from './own-ask.ts';
import type { Item } from '@inflite/contract';
import { addDays } from '../../../parts/words.ts';
import { named } from '../answers.ts';
import { understand, keywords, type Sport } from '../read.ts';
import { AHEAD, SPORTS, firstName, flat, kindAsked, knownAs, momentsOf, peopleNamed, type Listed, type Placed, type Records } from '../records.ts';
import { readWhen, type Clock, type When } from '../when.ts';
import { figuresIn, stem, wordsOf } from '../mind/figures.ts';
import { worldly } from '../mind/kind.ts';
import { likely, suited } from '../mind/looks.ts';
import { daysPast } from '../mind/looks-day.ts';
import { onlyHow, plainly, wanted } from '../mind/talk-sort.ts';
import type { Change, Ctx, Turned } from '../mind/types.ts';
import type { Fact } from './facts.ts';
import type { Kind } from './kinds.ts';
import { idOf } from './finding.ts';
import type { Asks } from './whole-types.ts';

export type Want = 'day' | 'free' | 'next' | 'one' | 'with' | 'until' | 'leave' | 'todo' | 'age' | 'between' | 'fits' | /* (what was found, whatever was asked of it: ./way-in.ts) */ 'thing' | 'both' | 'either' | 'who' | /* (what's worked out over all that's there: ./own-day.ts) */ 'told';
/** What of it's asked for, where that's known: what the page leads with. All that's known is on it whichever it is. */
export type Way = 'when' | 'where' | 'long' | 'who' | 'until' | 'leave' | 'then' | 'two' | 'seen' | 'age' | 'day' | 'free' | 'todo' | 'fits' | 'next' | 'all';
export interface DayAsk {
  want: Want; field?: 'when' | 'where' | 'long' | 'who' | 'last'; /** a thing by its name */ q?: string; /** people, as they're called in People */ names: string[]; /** the things it's about, by their ids in the diary or their own: what's said next of “it” is of these */ on?: string[];
  from: string; to: string; /** what a stretch was called: "this week" */ span?: string; part?: 'morning' | 'afternoon' | 'evening'; /** at an hour, and until another */ time?: string; till?: string; minutes?: number; sport?: Sport; /** asked the other way round: "am I busy" */ busy?: true; /** what they asked for so many of: "weeks" */ unit?: string; /** whenever it's for */ any?: true; /** it comes round, and there's none of it to come: the day of it that was asked about, and has been taken out. Empty: it was of another */ cut?: string; way?: Way; /** all that was asked of it, where that's more than one thing, so that what isn't known is said */ parts?: Way[]; /** with what's free of it too, as nobody's sure which was asked */ open?: true; /** something new would go in it: how they are, and what they've said no to, have their say */ room?: true; /** it's of what's been: the last there was, or whichever's nearest to now */ been?: 'last' | 'near'; /** what they've named that nothing here is called: that's said before anything else is */ lacks?: string; /** and it may be only how they've typed it, so what's nearest is still what's large */ slip?: true; /** the kinds of answer it wants (./kinds.ts) */ kinds?: Kind[]; /** some of it was only guessed at, or is of nothing that was found: so it's only ever what was found, and no answer by itself */ rough?: true; /** the thing that was found may be another than the one they mean, so nobody's held to how long that one is */ unsure?: true; /** the days they've asked about something on, which may not be when it is */ days?: { from: string; to: string; span?: string; part?: DayAsk['part'] }; /** whether the whole of several days is free */ whole?: true; /** it was in the diary or to be done, and it's been removed */ binned?: true; /** how long it's been going on for, and not how long it is */ sofar?: true; /** which day of the week it's on */ which?: true; /** it's when it begins or is over that's asked */ does?: true; /** there are words in it that say more than was read, so that it isn't known may be all there is to say */ unread?: true; /** the days that the things are on, where that's further off than is looked */ far?: string[]; /** what's to be worked out, where it's that and no list (./own-ask.ts) */ own?: Own; /** false: the model's still to say which it is */ sure: boolean;
}
/** The longest that a question's taken to be one of these, in letters, and the most days it may be about. */
const LONG = 300, DAYS = 31, PARTLY = { money: 1, trips: 1, picture: 1, memory: 1 } as Record<string, 1 | undefined>;
const FIELDS = new Set(['when', 'where', 'long', 'who']), ONE: ReadonlySet<Want> = new Set(['one', 'with', 'next', 'until', 'leave']);

/* ---- what it's about, by what there is ---- */
/** What's in the next two months that may be asked about by its name. Nothing of Chat's or Money's, and nothing that's sealed. */
export const mayBe = (m: Placed): boolean => m.type !== 'message' && m.type !== 'money' && !m.sealed && !!m.title;
const ahead = async (r: Records): Promise<Placed[]> => momentsOf(await r.days(r.clock.today, addDays(r.clock.today, AHEAD))).filter((m) => mayBe(m) && !m.past);
/** (how far, how many and how long are how it's asked, and no part of what anything's called) */
const asksHow = (s: string): string => s.replace(/\bhow (?:long|many|much|far|old)\b/gi, ' '), unitOf = (s: string): string | undefined => /\bhow many (\p{L}+)/iu.exec(s)?.[1]?.toLowerCase();
/** As many questions as there are in it: “When’s the dentist and where is it?” is two. */
const asksMany = (s: string): boolean => (s.match(/\b(?:when|where|who|whose|how|what|which|why)\b/gi) ?? []).length > 1;
/** The things in their diary that a question has a word of, in the order they're said: for each word, whichever answers to the question best, and the soonest of those. */
export function namedIn(asked: string, all: readonly Placed[]): Placed[] { return namedBy(asked, all).map((x) => x.m); }
/** `others`: as much of something by another name is in it, so that it could as well be that. */
function namedBy(asked: string, all: readonly Placed[]): { m: Placed; others: boolean }[] {
  const words = wordsOf(asksHow(asked)), titles = new Map<string, { m: Placed; its: Set<string>; n: number }>(); for (const m of all) { const id = idOf(m); if (titles.has(id)) continue; const its = wordsOf(m.title), n = [...its].filter((w) => words.has(w)).length; if (n) titles.set(id, { m, its, n: n + n / Math.max(its.size, flat(m.title).split(' ').filter((w) => w.length > 1).length) }); } const out: { m: Placed; others: boolean }[] = [];
  for (const w of words) { const [best, next] = [...titles.values()].filter((t) => t.its.has(w)).sort((a, b) => b.n - a.n); if (best && !out.some((x) => x.m === best.m)) out.push({ m: best.m, others: !!next && next.n === best.n && flat(next.m.title) !== flat(best.m.title) }); } return out;
}
/** Who's named in it, by their whole name or their first. Null: one that could be either of two. */
export function peopleIn(asked: string, all: readonly Listed[]): Listed[] | null {
  const said = ` ${flat(asked)} `, whole = all.filter((p) => flat(p.name).includes(' ') && said.includes(` ${flat(p.name)} `)), rest = whole.reduce((s, p) => s.replace(` ${flat(p.name)} `, ' '), said), out = [...whole], by = new Map<string, Listed[]>(); for (const p of all) { if (p.kind === 'business') continue; const first = flat(p.name).split(' ')[0]!; if (first.length > 1 && rest.includes(` ${first} `) && !whole.includes(p) && (keywords(first).length || asName(asked, firstName(p.name)))) by.set(first, [...by.get(first) ?? [], p]); }
  for (const some of by.values()) { if (some.length > 1) return null; out.push(some[0]!); } return out;
}
/** (somebody called what's a word by itself, as Will is, is only named where it's written as a name is: with a capital that isn't there for starting a sentence, or as whose something is) */
const asName = (asked: string, first: string): boolean => new RegExp(`(?:[^.?!…\\s]\\s+${first}\\b|\\b${first}[’']s\\b)`, 'u').test(asked);
/** The one person a name is. Null: nobody, or more than one. */
const theOne = async (r: Records, q: string, known: readonly string[]): Promise<Listed | null> => { const all = peopleNamed(knownAs(q, [...known]), (await r.people()).filter((p) => p.account !== r.account)); return all.length === 1 ? all[0]! : null; };
const sportOf = (s: string): Sport | undefined => { const words = flat(s).split(' '); return (Object.keys(SPORTS) as Sport[]).find((x) => x !== 'other' && words.some((w) => SPORTS[x].test(w))); };
/** Every sport there's a word for in it. */
const sportsIn = (s: string): Sport[] => [...new Set(flat(s).split(' ').flatMap((w) => sportOf(w) ?? []))];
/** The planned session it's about: one that's called what they say, or the one of that sport on that day where they say that it's theirs. “A run” and “another run” are something new, whatever's planned. */
function sessionIn(asked: string, all: readonly Placed[], things: ReadonlyMap<string, Item>, day: string | undefined): Placed | undefined {
  const is = (m: Placed) => { const i = m.item ? things.get(m.item) : undefined; return i?.type === 'activity' && !!i.data.planned && m.slot === 'timed' ? i : undefined; }, said = flat(asked).split(' ').map(stem), has = (title: string): boolean => { const its = flat(title).split(' ').map(stem); return said.some((_, n) => its.every((w, k) => w === said[n + k])) && !new RegExp(`\\b(?:an?|another)\\s+${flat(title)}\\b`).test(flat(asked)); }, mine = all.filter(is), called = mine.filter((m) => has(is(m)!.title)) /* (by its own name: in the diary it has how long it is after it) */, here = called.filter((m) => !day || m.day === day); if (called.length) return here[0] ?? called[0];
  const [sport, more] = sportsIn(asked), kind = sport && !more && kindAsked(sport), words = flat(asked).split(' '), at = words.findIndex((w) => sportOf(w) === sport), one = words.slice(Math.max(0, at - 3), at).findLast((w) => /^(?:my|the|this|that|our|an?|another)$/.test(w)); return kind && day && one && !/^an/.test(one) && one !== 'a' ? mine.find((m) => m.day === day && kind(is(m)!)) : undefined;
}
/** The sentence that asks, and whatever's said before it or after. */
function asking(asked: string): { asks: string; rest: string[] } { const all = asked.split(/(?<=[.?!…])\s+|\n+/).map((x) => x.trim()).filter(Boolean), i = Math.max(0, all.findLastIndex((x) => x.endsWith('?'))); return { asks: all[i] ?? asked, rest: all.filter((_, n) => n !== i) }; }
/** What's in it that has to do with none of what it's taken to be about: “with my cast on”, “if the pool’s shut”, “skip”. Nobody's told yes to a question with something in it that InFlite hasn't understood. (the reader itself says which verbs are only getting something done) */
function leftIn(text: string, known: ReadonlySet<string>, dated_: readonly string[]): string[] {
  const s = dated_.reduce((t, x) => t.replace(x, ' '), text); return s.split(/\s+/).filter((w) => { const its = [...wordsOf(asksHow(w))]; return its.length > 0 && !its.every((x) => known.has(x)) && !sportOf(flat(w)) && !suited(`Can I ${flat(w)}?`).some((x) => x.name === 'move_thing'); });
}

/* ---- the question ---- */
export type Asked = { asked: string; on?: string; r: Records; known?: readonly string[]; before: readonly Turned[]; change?: Change; seen?: Ctx['seen'] };
/** Null: it isn't one of these, and goes on as it would have. With `sure` false, `whichOf` is still to say what it wants. */
export async function dayAsk(q: Asked): Promise<DayAsk | null> {
  const { asked, r, before } = q, c = r.clock, known = q.known ?? [], last = before.at(-1), was = last && !last.old ? last.built?.ask : undefined; if (q.seen || q.change || !asked.trim() || asked.length > LONG) return null; const more = was && await goneOn(asked, was, r, known); if (more) return more;
  // (what the reader has as theirs is theirs: “what’s on 29 January” isn't asked of the world)
  const i = understand(asked, c); if (i.kind !== 'ask' && worldly(asked)) return null; const mentioned = figuresIn(asked), days = new Set(mentioned.days.map((d) => d.put.toLowerCase())), w: When = i.kind === 'ask' ? i.when : readWhen(asked, c, { asks: true }); if (w.wrong || w.repeat || days.size > 1 && !w.to) return null; const from = w.day && !w.assumed ? w.day : c.today, to = w.to ?? from, day = w.assumed ? undefined : w.day; if (to < from) return null; const span = (Date.parse(to) - Date.parse(from)) / 864e5; if (span > DAYS) return null;
  const at = { from, to, ...(w.to && w.name ? { span: w.name } : {}), ...(w.part && !w.time ? { part: w.part } : {}), ...(w.time ? { time: w.time } : {}), ...(w.until ? { till: w.until } : {}), ...(w.minutes && !w.until ? { minutes: w.minutes } : {}) }, is = (want: Want, o: Partial<DayAsk> = {}): DayAsk => ({ want, names: [], ...at, sure: true, ...o }), ahead_ = { from: c.today, to: addDays(c.today, AHEAD) };
  // (what it looks things up by says what else it's about: a letter, something to be written, what they've done. That's more than a day)
  const else_ = suited(asked, before).map((x) => x.name), field = i.kind === 'ask' ? i.field : undefined, whose = field && FIELDS.has(field) ? field as NonNullable<DayAsk['field']> : undefined;
  if (i.kind === 'ask') {
    /* (when it is leads with the day, and how old with the years) */ const when_ = /\bold\b|\bage\b/i.test(asked) ? {} : { field: 'when' as const };
    if (else_.length || asksMany(asked)) return null; const over = wordsOf(asksHow(w.rest)), unit = unitOf(asked); switch (i.about) {
      // (a word that's left over and has nothing to do with a day is of something else: "what's on at the cinema on Friday")
      case 'day': return w.time || over.size > 1 || over.size && await knows(r, over) || to > from && to < c.today ? null : is('day'); case 'next': return i.q || day ? null : is('next', ahead_);
      case 'free': if (from < c.today || span || !day && !w.part || field === 'theirs') return null; return over.size ? unsure() : is('free', { ...(i.busy ? { busy: true } : {}), ...(field === 'when' ? { field: 'when' } : {}) });
      case 'thing': { if (!i.q || !whose) return null; const it = was?.on && !keywords(i.q).length ? { q: was.q, on: was.on } : await called_(i.q, w); return it ? is('one', { ...(it.q ? { q: it.q } : {}), field: whose, on: it.on, ...(day ? {} : ahead_) }) : null; }
      case 'until': case 'leave': {
        if (!i.q || i.about === 'leave' && mentioned.figs.some((x) => x.is === 'time')) return null; const more = unit && i.about === 'until' ? { unit } : {}; if (unit && !/^(?:day|week|hour|minute)s?$/.test(unit)) return null;
        // (somebody's birthday is somebody's: “my birthday” isn't the next there is. And it may only be in People, and not in the diary yet)
        if (/\bbirthday\b/i.test(i.q)) { const who = i.about === 'until' ? await theOne(r, i.q.replace(/[’']s\b.*$/, ''), known) : null; return who ? is('until', { q: i.q, names: [who.name], ...more, ...ahead_ }) : null; }
        const it = await called_(i.q, w); return it ? is(i.about, { q: i.q, on: it.on, ...more, ...(day ? {} : ahead_) }) : null;
      }
      case 'with': { if (!i.q || field === 'theirs') return null; const who = await theOne(r, i.q, known); return who ? is('with', { names: [who.name], ...(field === 'last' ? { field: 'last', from: day ?? addDays(c.today, -AHEAD), to: day ? to : c.today } : day ? {} : ahead_) }) : null; }
      // (the list's the answer only where it's the list that's asked for: “for Jo’s birthday” and “before the dentist” are some of it, and which is more than InFlite can say)
      case 'todo': { const who = peopleIn(asked, (await r.people()).filter((p) => p.account !== r.account)), left = w.rest.split(/\s+/).filter((x) => wordsOf(x).size && !['What are my', 'What’s'].some((ask) => { const k = understand(`${ask} ${x.replace(/[?.!,]+$/, '')}?`, c); return k.kind === 'ask' && k.about === 'todo'; })); if (!who || who.length || left.length > 1 || left.length && await knows(r, wordsOf(left[0]!))) return null; return is('todo', { ...(day ? {} : { any: true as const }), ...(field === 'last' ? { field: 'last' } : {}) }); }
      case 'person': { if (field !== 'birthday' || !i.q || daysPast({ asked } as Ctx)) return null; const who = await theOne(r, i.q, known); return who ? is('age', { names: [who.name], ...when_, ...ahead_ }) : null; }
      // (the reader has any word of a birthday as whose is next: with two people named it's from one to the other)
      case 'birthdays': {
        /* (what to do about one, or when one was, isn't when it is) */ if (/^\W*what\b/i.test(asked) || daysPast({ asked } as Ctx)) return null; const who = peopleIn(asked, (await r.people()).filter((p) => p.account !== r.account)); if (!who || who.length > 2 || !who.length && !!day) return null; const all = new Set(who.flatMap((p) => [...wordsOf(p.name, true)])); /* (and with anything else in it that's theirs, it's of more than a birthday) */ if ([...wordsOf(asksHow(asked))].some((x) => !all.has(x) && x !== stem('birthday') && x !== 'old' && !/^whos/.test(x))) return null;
        if (who.length === 2) return !unit || /^days?$/.test(unit) ? is('between', { names: who.map((p) => p.name), ...ahead_ }) : null; return unit ? null : is('age', { names: who.map((p) => p.name), ...(who.length ? when_ : {}), ...ahead_ });
      }
      default: return null;
    }
  }
  if (i.kind !== 'find' || !i.question) return null; return unsure();

  /** Something in the diary or that's to be done, by its name: its ids. */
  async function called_(name: string, when: When): Promise<{ q: string; on: string[] } | null> { const got = await named(r, name, { ...(day ? { day, ...(w.to ? { to: w.to } : {}) } : {}), ...(when.part ? { part: when.part } : {}), rest: '' }), soon = got.soon.filter((m) => m.type !== 'money' && m.type !== 'message' && !m.sealed), tasks = soon.length ? [] : got.things.filter((t) => t.type === 'task' && !t.data.done && !t.sealed); return soon.length || tasks.length ? { q: name, on: soon.length ? soon.map(idOf) : tasks.map((t) => t.id) } : null; }
  /** It isn't plain what's wanted, but it has to do with something that's there. */
  async function unsure(): Promise<DayAsk | null> {
    if (mentioned.figs.some((f) => f.is === 'time') || span || to < c.today || else_.some((x) => x !== 'move_thing' && x !== 'read_mail')) return null;
    // (what it's called is no part of what it's about: “the Whitby trip” in their diary isn't asked of their trips)
    /* (one of the same name every week: it's the one on the day that they've said, and not the soonest) */ const all = (await ahead(r)).toSorted((a, b) => Number(b.day === day) - Number(a.day === day)), said = namedBy(asked, all), its = said.map((x) => x.m), called = new Set(its.flatMap((m) => [...flat(m.title).split(' ')])), about = asked.split(/\s+/).filter((x) => !called.has(flat(x))).join(' '); if (likely({ asked: about, on: '/', before: [] }).groups.some((g) => PARTLY[g])) return null; const sport = sportsIn(asked), things = new Map((await r.things()).map((t) => [t.id, t])); if (!its.length && !(day && (sport.length || w.minutes))) return null;
    const who = peopleIn(asked, (await r.people()).filter((p) => p.account !== r.account)); if (!who) return null; const { asks, rest } = asking(asked), dated_ = mentioned.days.map((d) => d.put), folk = new Set(who.flatMap((p) => [...wordsOf(p.name, true)])), known_ = new Set([...folk, ...its.flatMap((m) => [...wordsOf(m.title)])]), left = leftIn(asks, known_, dated_);
    // (with something in it that has to do with none of what's here, or a thing on which it hangs, it isn't one of these: “if the pool’s shut”, “with my cast on”, “after the dentist”. A sentence beside it is only there to say who or what there is)
    if (left.length || /\b(?:if|unless|after|since|until|till|while|during|once)\b/i.test(asks) || rest.some((x) => { const over = leftIn(x, known_, dated_); return over.length > 1 || ![...wordsOf(x, true)].some((y) => known_.has(y)); })) return null;
    // (how long or how many from one thing to another. In anything else there's no telling what two things have to do with each other)
    const unit = unitOf(asked), how = asksHow(asked) !== asked; if (how) return its.length === 2 && !who.length && !said.some((x) => x.others) && !(unit && !/^(?:day|hour|minute)s?$/.test(unit)) ? { want: 'between', names: [], on: its.map(idOf), from: day ?? its[0]!.day, to: day ?? its[0]!.day, ...(unit ? { unit } : {}), sure: false } : null; if (/\bbetween\b/i.test(asks)) return null;
    // (a session of theirs that there's another sport beside is only something else that day: “a swim before my long ride”)
    const mine = sessionIn(asked, all, things, day), own = mine ? sportsIn(mine.title) : [], new_ = sport.filter((x) => !own.includes(x)), ride = new_.length ? undefined : mine, does = new_[0] ?? sport[0]; if (new_.length > 1) return null; const words = new Set([...wordsOf(asked)].filter((x) => !flat(asked).split(' ').some((y) => sportOf(y) && stem(y) === x))), /* (a ride that’s there already is in the way of another as anything is, and isn't what they'd have it done by) */ near = its.filter((m) => m !== ride && (!day || m.day === day) && (m === mine || [...wordsOf(m.title)].some((x) => words.has(x)))), sure = else_.some((x) => x === 'move_thing') && (!!ride || !!day && !!(does || w.minutes)); if (/\bbefore\b/i.test(asks) && !near.length && !who.length) return null;
    // (one of theirs that's planned for another day isn't on this one yet, and how long a ride is usually is nothing to do with theirs)
    if (ride && day && ride.day !== day) return null;
    // (two things on two days: one's never in the way of the other)
    if (sure && !day && its.some((m) => m !== ride && m.day !== ride?.day)) return null;
    // (and nobody's told that they can do something that they've only been asked about, or waits for a model to say what was wanted of one thing: “Should I do my long ride?”)
    if (!sure && (ride || !(day && (does || w.minutes)))) return null;
    return { want: 'fits', names: who.map((p) => p.name), on: [...(ride ? [idOf(ride)] : []), ...near.filter((m) => m !== ride).map(idOf)], from: day ?? ride?.day ?? near[0]?.day ?? c.today, to: day ?? ride?.day ?? near[0]?.day ?? c.today, ...(w.part ? { part: w.part } : {}), ...(w.minutes ? { minutes: w.minutes } : {}), ...(does ? { sport: does } : {}), ...(ride ? { q: ride.title } : {}), sure };
  }
}
/** Whether any of those words is of somebody or something that's here. */
async function knows(r: Records, words: ReadonlySet<string>): Promise<boolean> { return (await r.people()).some((p) => [...wordsOf(p.name, true)].some((w) => words.has(w))) || (await ahead(r)).some((m) => [...wordsOf(m.title)].some((w) => words.has(w))); }

/* ---- of a figure that's held ---- */
/** Whether what's said while they're holding it is only the asking and what it is: “why?”, “where’s that from?”. One with another day in it, that the reader has as a question by itself, or that's to do with something else that's looked up, is a question of its own: “What’s on Thursday?”, “And if it rains?”, “Will it be dark by then?”. */
export function ofFigure(asked: string, f: Pick<Fact, 'says'> | undefined, c: Clock): boolean {
  if (!f) return false; const had = wordsOf(f.says), its = figuresIn(f.says).days.map((d) => flat(d.put)); if ([...wordsOf(asked)].some((w) => !had.has(w)) || figuresIn(asked).days.some((d) => !its.includes(flat(d.put)))) return false;
  const i = understand(asked, c); if (i.kind !== 'find' && !(i.kind === 'ask' && i.about === 'thing' && !wordsOf(i.q ?? '').size)) return false; const { groups, sure } = likely({ asked, on: '/', before: [] }); return !sure || groups[0] === 'finding';
}

/* ---- gone on from ---- */
/** "And Friday?", "and the evening?", "and Whitby?": the same again, of another day, part of one, or thing. Only where that's all there is in it. */
async function goneOn(asked: string, was: DayAsk, r: Records, known: readonly string[]): Promise<DayAsk | null> {
  const c = r.clock, said = plainly(asked), s = wanted(said), { on: _, ...rest } = was; if (s.length > 60 || was.want === 'fits' || was.want === 'between') return null;
  if (onlyHow(s, c)) { const w = readWhen(s, c, { asks: true }); if (w.wrong || w.repeat || w.time || w.minutes || w.at || !w.day && !w.part || was.want !== 'day' && was.want !== 'free' && was.want !== 'todo') return null; const day = w.day && !w.assumed ? w.day : was.from, to = w.to ?? day; if (was.want === 'free' && (day < c.today || to > day) || (Date.parse(to) - Date.parse(day)) / 864e5 > DAYS) return null; const { span: __, time: ___, till: ____, any: ______, ...x } = rest, part = w.part ?? (w.day ? was.part : undefined), { part: _____, ...y } = x; return { ...y, from: day, to, ...(w.to && w.name ? { span: w.name } : {}), ...(part ? { part } : {}) }; }
  // (a name and nothing else: nobody's asked "and will Ada mind" by this)
  const name = s.replace(/^(?:and|or)\s+/i, '').replace(/[?.!\s]+$/, ''), words = keywords(name); if (!words.length || words.length > 4 || name === said.replace(/[?.!\s]+$/, '') || flat(name).split(' ').length > words.length + 1) return null;
  if (was.want === 'age' || was.want === 'with') { const who = await theOne(r, name.replace(/[’']s$/, ''), known); return who ? { ...rest, names: [who.name] } : null; } if (!was.q || !ONE.has(was.want)) return null;
  const { soon } = await named(r, name, { rest: '' }), its = soon.filter((m) => mayBe(m) && m.type !== 'person'); return its.length ? { ...rest, q: name, on: its.map(idOf), from: c.today, to: addDays(c.today, AHEAD) } : null;
}

/* ---- which, where nobody's sure ---- */
export const SORT = 'Somebody asked something about their own days. Say which sort of question it is. fits: whether something can be done, or still be done, around what’s there. between: how long there is from one thing to another. one: when, where, how long or who with, of one thing. other: anything else, or you aren’t sure.';
/** One small run, and not waited for long: nobody's to wait twice. Null: it didn't say. */
export async function whichOf(asked: string, a: Asks, wait: number): Promise<'fits' | 'between' | 'one' | 'other' | null> { if (wait < 300) return null; const got = await a({ instructions: SORT, text: asked, shape: [{ name: 'want', about: 'which sort it is', is: 'choice', of: ['fits', 'between', 'one', 'other'] }], most: 12, wait }), x = got?.['want']; return x === 'fits' || x === 'between' || x === 'one' || x === 'other' ? x : null; }
