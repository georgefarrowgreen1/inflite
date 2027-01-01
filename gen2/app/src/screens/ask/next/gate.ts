// The one gate. Every session goes through it, however it came: made, added, moved, swapped, renamed, made longer, already waiting to be kept, put forward again from an earlier page, or in a draft. It goes by the steps, the length and the load, by
// InFlite's own sums (@inflite/fit), and never by a name. It only ever makes things easier. What it goes by is ./gate-sums.ts, and the pages it gives in place of something are ./gate-pages.ts.
import type { AnswerOf, Item, NewItem, Session, Sport, Workout } from '@inflite/contract';
import type { Block, MindPicture } from '../../../native/parts-mind.ts';
import { usedOf, type Used } from '../../../parts/fit/workout.ts';
import { addDays, cap, dayAt, daysFrom, dayShort, lengthName, listOf } from '../../../parts/words.ts';
import { trains } from '../mind/coach-care.ts';
import { named, soon } from '../mind/coach-reads.ts';
import { saysHard } from '../mind/effort.ts';
import type { Brain, Change, Read, Reply } from '../mind/types.ts';
import { isBig, usualOf } from '../mind/usual.ts';
import type { Clock } from '../when.ts';
import { BEST, asksPage, easyDrawn, isWhy, easyPage, noteOf, restPage, waitPage } from './gate-pages.ts';
import { EASY, allIn, easyOne, holds, isGentle, nameFrom, sizeOf, stops } from './gate-sums.ts';
import { isUnsorted, mayMove, movesThem, namesIn, sortNames } from './gate-things.ts';
import { hardByFigures } from './gate-words.ts';
import { fitness } from './how-fitness.ts';
import { held, inFitness } from './how-keep.ts';
import type { GateSeen, Gated, HowYouAre, Trained, Trains, Weighed } from './how-types.ts';
import { IF_TO_TRAIN, LATER, easyWhy, leftOut, told_ } from './how-words.ts';
import { HOW } from './on.ts';

export { EASY, easyOne, isGentle, nameFrom, sizeOf };
type Step = Change['steps'][number]; type Act = NonNullable<Change['acts']>[number]; type Made_ = Exclude<Trains, string>;
type Data = { sport?: Sport; minutes?: number; planned?: boolean; done?: boolean; repeat?: unknown; body?: string; checks?: { text: string }[]; kind?: string; parts?: unknown[]; zone?: string; route?: string };
const dataOf = (i: { data?: unknown } | undefined): Data => (i?.data ?? {}) as Data;
/** A message has a name of its own, and so has nothing to do with training. */
const isMessage = (a: Act): boolean => !!(a as { id?: string }).id?.startsWith('act~');
/** What of a thing in the diary, once it's changed, makes it another session: when it is, how long, what it's called or what's done in it. Ticking one off, or a note on it, doesn't. */
const WHEN = ['starts', 'ends', 'allDay', 'allDayUntil'], WHAT = ['minutes', 'sport', 'distance', 'climb', 'route', 'workout', 'planned'];
const alters = (p: Record<string, unknown>): { when: boolean; what: boolean } => { const d = (p['data'] ?? {}) as Record<string, unknown>; return { when: WHEN.some((k) => k in p), what: 'title' in p || WHAT.some((k) => k in d) }; };
/** Words that somebody would train by: a note, a list or something to do, with a hard session in it, by what it's called or by its figures. */
const written = (i: Pick<NewItem, 'title'> & { type?: string; data?: unknown }, ftp?: number): boolean => { const d = dataOf(i), text = [i.title, d.body, ...(d.checks ?? []).map((c) => c.text)].filter(Boolean).join('. '); return saysHard(text) && trains(text) || !!hardByFigures(text, { ftp }) || i.type === 'task' && movesThem(i.title); };
/** The same of one that's there already, as it would be: undefined where it isn't words, or none of them change. */
const rewritten = (s: Step, was: Item | undefined): Parameters<typeof written>[0] | undefined => { const p = (s.patch ?? {}) as { title?: string; data?: object }; return was && (was.type === 'task' || was.type === 'document') && (p.title !== undefined || p.data && ('body' in p.data || 'checks' in p.data)) ? { type: was.type, title: p.title ?? was.title, data: p.data } : undefined; };

/** Whether a change would put, move or alter any session, by its shape alone. An act that doesn't say what it does may. Pure, and quick enough for every word that's drawn. */
export function mayTrain(c: Change): boolean {
  if ((c.acts ?? []).some((a) => a.trains !== 'no' && !isMessage(a))) return true; const from = new Map((c.from ?? []).map((i) => [i.id, i]));
  return c.steps.some((s) => {
    if (s.do === 'training' || s.do === 'move-session') return true; if ((s.do as string) === 'restore') return restored(s)?.type === 'activity';
    if (s.do === 'create' && s.item) { const { type, title } = s.item; return type === 'activity' || type === 'event' && movesThem(title) || (type === 'document' || type === 'task') && written(s.item); }
    if (s.do !== 'change' || !s.patch) return false; const was = s.target ? from.get(s.target) : undefined, text = rewritten(s, was); if (text) return written(text); const x = alters(s.patch as Record<string, unknown>), title = (s.patch as { title?: string }).title ?? was?.title ?? '';
    return (x.when || x.what) && (!was || was.type === 'activity' || was.type === 'event' && movesThem(title));
  });
}
const restored = (s: Step): { type?: string; title?: string; data?: unknown } | undefined => (s as { gone?: { row?: { type?: string; title?: string; data?: unknown } } }).gone?.row;

/* ---- what's in it ---- */
/** One of them, and which part of the change it is. `to`: the day it would go to. `with`: another workout put in its place, where there can be. */
interface Seen extends Trained { step?: Step; act?: Act; session?: Session; from?: string; to?: string; name: string; eased?: true; can: boolean }
const dayOf = (c: Clock, i: { starts?: string | null; allDay?: string | null; data?: unknown }): string | undefined => i.starts ? dayAt(dataOf(i).zone ?? c.zone, i.starts) : i.allDay ?? undefined;
const sum = (w: Workout | undefined, n: Used): Pick<Trained, 'is' | 'workout'> => { const is = sizeOf(w, n); return { ...(w ? { workout: w } : {}), ...(is ? { is } : {}) }; };
function seenIn(c: Change, s: Pick<GateSeen, 'numbers' | 'sessions' | 'clock'>): Seen[] {
  const { numbers: n, clock } = s, from = new Map((c.from ?? []).map((i) => [i.id, i])), out: Seen[] = [], put = (x: Seen) => { out.push(x); };
  for (const a of c.acts ?? []) {
    const t = a.trains; if (t === 'no' || isMessage(a)) continue; const by = { at: a.say, by: 'act' as const, act: a };
    if (t === undefined || t === 'plan') { put({ ...by, does: 'plan', name: a.say, can: false }); continue; } put({ ...by, does: 'made', day: t.day, sport: t.sport, name: t.workout.name, can: true, ...(t.eased ? { eased: true as const } : {}), ...(t.over ? { of: t.over } : {}), ...sum(t.workout, n) });
  }
  for (const x of c.steps) {
    const by = { at: x.id, by: 'step' as const, step: x };
    if (x.do === 'training') { const t = x.training; if (!t || t.what === 'settings' || t.what === 'goal') put({ ...by, does: 'plan', name: x.say, can: false }); else if (t.what === 'session') { const w = typeof t.workout === 'string' ? undefined : t.workout; put({ ...by, does: 'made', day: t.day, ...(w ? { sport: w.sport } : {}), name: w?.name ?? x.say, can: !!w, ...sum(w, n) }); } continue; }
    if (x.do === 'create' && x.item) {
      const i = x.item, d = dataOf(i), day = dayOf(clock, i), at = day ? { day } : {}; if (i.type === 'activity') { if (d.done || day && day < clock.today) continue; put({ ...by, does: 'made', ...at, sport: d.sport ?? 'other', name: i.title, can: !!day, ...(i.id ? { of: i.id } : {}) }); }
      else if (i.type === 'event') { if (movesThem(i.title) && !(day && day < clock.today)) put({ ...by, does: 'made', ...at, name: i.title, can: false, ...(i.id ? { of: i.id } : {}) }); } else if ((i.type === 'document' || i.type === 'task') && written(i, n.ftp)) put({ ...by, does: 'written', name: i.title, can: false, ...(i.id ? { of: i.id } : {}) }); continue;
    }
    if ((x.do as string) === 'restore') { const r = restored(x); if (r?.type === 'activity' && !dataOf(r).done) put({ ...by, does: 'made', name: r.title ?? x.say, can: false, ...(x.target ? { of: x.target } : {}) }); continue; }
    const move = x.do === 'move-session'; if (!move && (x.do !== 'change' || !x.patch) || !x.target) continue; const p = (move ? { starts: x.args?.['starts'] } : x.patch) as Record<string, unknown>, now = p as { starts?: string; allDay?: string; title?: string }, a = alters(p); if (!a.when && !a.what) continue;
    const its = s.sessions.get(x.target), was = from.get(x.target), title = now.title ?? was?.title ?? '', text = rewritten(x, was); if (text) { if (written(text, n.ftp)) put({ ...by, does: 'written', name: text.title, can: false, of: x.target }); continue; } if (!its && !move && was && was.type !== 'activity' && !(was.type === 'event' && movesThem(title))) continue; if (!its && !move && !was && !movesThem(title)) continue;
    // (one that's been done, or whose day has gone, is only written down)
    if (its ? its.state !== 'planned' && its.state !== 'missed' : dataOf(was).done) continue; const at = its?.day ?? (was && dayOf(clock, was)), to = dayOf(clock, now) ?? at; if (to && to < clock.today) continue; const d = dataOf(was), long = d.minutes ?? its?.is.minutes, ends = p['ends'] as string | undefined, starts = now.starts ?? its?.starts ?? was?.starts, lasts = (p['data'] as Data | undefined)?.minutes ?? (ends && starts ? (Date.parse(ends) - Date.parse(starts)) / 60_000 : undefined);
    // (its end goes with its beginning, which makes it no longer than it was)
    const same = lasts === undefined || long !== undefined && lasts <= long + 1, altered = a.what && ('title' in p || Object.keys(p['data'] as object ?? {}).some((k) => WHAT.includes(k) && k !== 'minutes')) || !same; const sport = (p['data'] as Data | undefined)?.sport ?? its?.sport ?? d.sport, size = its && !altered ? sum(its.workout, n) : its ? { workout: its.workout } : {};
    put({ ...by, does: altered ? 'altered' : 'moved', ...(to ? { day: to, to } : {}), ...(at ? { from: at } : {}), ...(sport ? { sport } : {}), of: x.target, name: its?.workout.name ?? was?.title ?? x.say, can: false, ...(its ? { session: its } : {}), ...size });
  }
  // (what's only called something else is what it was, and still is once it's been moved)
  return out.map((x) => x.does === 'altered' && x.session && onlyNamed(x.step!) ? { ...x, ...sum(x.session.workout, n) } : x);
}
const onlyNamed = (s: Step): boolean => { const p = (s.patch ?? {}) as Record<string, unknown>, d = p['data'] as object | undefined; return 'title' in p && !(d && Object.keys(d).some((k) => WHAT.includes(k))) && !('ends' in p); };
/** Every session in it. Pure. */
export function sessionsIn(c: Change, s: Pick<GateSeen, 'numbers' | 'sessions' | 'clock'>): Trained[] { return seenIn(c, s).map(({ step: _, act: __, session: ___, from: ____, to: _____, name: ______, eased: _______, can: ________, ...x }) => x); }

/* ---- holding it to that ---- */
/** A session put off by this many days or more is only put off, if it's also later than it was. */
const PUT_OFF = 7;
const fits = (w: Workout, s: GateSeen): boolean => { const is = sizeOf(w, s.numbers); return isGentle(is, w.sport) && !isBig(is!, s.usual(w.sport)); };
/** InFlite's own for that sport, short enough for them. Null: there's none. */
function easierFor(sport: Sport, minutes: number, s: GateSeen): Workout | null { for (const m of [minutes, 45, 30, 20]) { const w = easyOne(sport, Math.min(minutes || EASY.minutes, m)); if (!w) return null; if (fits(w, s)) return w; } return easyOne(sport, 20); }
const NOUN: { [S in Sport]?: string } = { ride: 'ride', run: 'run', swim: 'swim', row: 'row', walk: 'walk' };
const lineOf_ = (w: Workout, n: Used): string => { const m = sizeOf(w, n)?.minutes; return `${w.name}${m ? `, ${lengthName(m)}` : ''}.`; };
/** Something in the diary by its name alone, where there's no Fitness here to have a session in it. */
function plainer(i: NewItem, w: Workout, n: Used): NewItem { const minutes = sizeOf(w, n)?.minutes ?? EASY.minutes, { distance: _, climb: __, route, ...d } = dataOf(i) as Data & { distance?: number; climb?: number }; return { ...i, title: cap(`Easy ${NOUN[w.sport] ?? 'session'}`), ...(i.starts && i.ends ? { ends: new Date(Date.parse(i.starts) + minutes * 60_000).toISOString() } : {}), ...(i.links ? { links: i.links.filter((l) => l !== route) } : {}), data: { ...d, minutes } } as NewItem; }
const RACE = (name: string) => `Don’t race ${name} unless you’re better by then. There’ll be another one.`, ASK_FIRST = 'Ask your midwife or doctor first.';
/** Why there are no rides in a trip, as the trip says it itself. What only one reader made of their words isn't said to be theirs. */
const noRides = (is_: HowYouAre | null): string => { const is = told_(is_), what = is?.is === 'ill' ? 'you’re ill' : is?.is === 'hurt' ? `${is.part ? `your ${is.part}` : 'something'} hurts` : ''; return `${what ? `You’ve said ${what}, so there` : 'There'} are no rides in it${what ? '' : ' for now'}. Ask for them once you’re better.`; };

/** Holds a change to it. The one place where that's decided. Pure. */
export function gated(c: Change, reply: Reply, s: GateSeen): Gated {
  const { how, clock: { today }, numbers: n } = s, { is } = how, mine = told_(is), baby = allIn(how).some((x) => x.is === 'expecting'); if (how.how === 'no') return { is: 'same' }; const all = seenIn(c, s);
  const notes: string[] = [], out = new Set<Step | Act>(), put = new Map<Step | Act, Step | Act>(), failed: Seen[] = [], eased: { x: Seen; w: Workout }[] = [], trip = c.steps.find((x) => x.do === 'create' && x.item?.type === 'trip'); let renamed = false, noted = false, wasEased = false;
  const note = (t: string) => { if (!notes.includes(t)) notes.push(t); }, /* (somebody who may only be isn't told so) */ word = (t: string) => { if (is?.asks) return; note(is?.is === 'expecting' ? ASK_FIRST : t); noted = true; }, race = (x: Step) => x.do === 'training' && x.training?.what === 'race' ? x.training.name : undefined;
  for (const x of all) {
    if (!holds(how, x.sport)) continue; const key = (x.step ?? x.act)!, none = stops(how, x.sport), gentle = !none && !!x.workout && x.does !== 'altered' && fits(x.workout, s);
    if (x.does === 'moved' || x.does === 'altered') {
      const good = x.is && x.sport && !none && isGentle(x.is, x.sport) && !isBig(x.is, s.usual(x.sport)); if (good) continue; if (x.does === 'moved' && x.from && x.to && x.to > x.from && daysFrom(today, x.to) >= PUT_OFF && !baby) { word(LATER); continue; } failed.push(x); out.add(key); continue;
    }
    if (x.does !== 'made') { failed.push(x); out.add(key); continue; }
    // (a trip's rides go from it, and the trip stays)
    if (trip && x.step?.item?.type === 'activity') { out.add(key); failed.push(x); for (const l of [dataOf(x.step.item).route, ...(x.step.item.links ?? [])]) { const way = c.steps.find((y) => y !== trip && y.do === 'create' && y.item?.id === l && dataOf(y.item).kind === 'route'); if (way) out.add(way); } continue; }
    if (gentle) { wasEased ||= !!x.eased; const name = nameFrom(x.workout!); if (name !== x.workout!.name) { renamed = true; put.set(key, withIt(key, { ...x.workout!, name }, s)!); } else if (x.act) eased.push({ x, w: x.workout! }); continue; }
    const w = !x.can || none || !x.sport ? null : easierFor(x.sport, x.is?.minutes ?? (dataOf(x.step?.item).minutes || EASY.minutes), s), now = w && withIt(key, w, s); if (!now) { failed.push(x); out.add(key); continue; } wasEased = true; put.set(key, now); eased.push({ x, w });
  }
  // (a swap is both of them or neither, and so is whatever else is done to one that stays as it is)
  const left = new Set(failed.flatMap((x) => x.of && (x.does === 'moved' || x.does === 'altered') ? [x.of] : [])); for (const x of all) { if (x.does !== 'moved' || out.has(x.step!)) continue; if (left.has(x.of!) || failed.some((y) => y.does === 'moved' && y.to === x.from && y.from === x.to && x.from !== x.to)) out.add(x.step!); }
  for (const x of c.steps) { const name = race(x), day = name && (x.training as { day: string }).day; if (name && day && day >= today) word(RACE(name)); }
  // (what only has the words in it is let by, with a word beside it)
  if (namesIn({ ...c, steps: c.steps.filter((x) => !out.has(x)) }).some(mayMove)) { note(IF_TO_TRAIN); noted = true; }
  const fresh = notes.filter((t) => !(c.notes ?? []).includes(t)), touched = out.size > 0 || put.size > 0;
  if (!touched && !fresh.length && !(wasEased || eased.length)) return { is: 'same' };
  // (only something that's put off, or a race: it goes as it is, with a word beside it)
  if (!touched && noted && !eased.length) return fresh.length ? { is: 'easier', change: { ...c, blocks: [...c.blocks, ...fresh.map((t, i) => noteOf(i, t))], notes: [...c.notes ?? [], ...fresh] }, reply: { ...reply, blocks: [...reply.blocks, ...fresh.map((t, i) => noteOf(i, t))] } } : { is: 'same' };
  const steps = c.steps.filter((x) => !out.has(x)).map((x) => unlinked((put.get(x) ?? x) as Step, out)), acts = (c.acts ?? []).filter((a) => !out.has(a)).map((a) => (put.get(a) ?? a) as Act), lost = new Set([...out, ...put.keys()].flatMap((x) => 'do' in x && x.do === 'create' && x.item?.id ? [x.item.id] : [])), words = (c.parts ?? []).filter((p) => isWord(p)) as { id: string; of?: string; to: { name: string }[] }[], off = words.filter((w) => w.of && lost.has(w.of)), kept = acts.filter((a) => !off.some((w) => (a as { id?: string }).id === `act~${w.id}`)), asked = how.how === 'maybe' || !!how.asks, day = eased[0]?.x.day ?? c.day;
  const wants = s.wants ?? '';
  if (!steps.length && !kept.length) { // there's nothing left of it to be kept
    if (asked) { const q = asksPage(how, wants, today); if (q) return { is: 'page', ...q }; }
    const it = failed.find((x) => x.session && x.of && left.has(x.of)); if (it?.session) { const to = it.to && it.to > today ? it.to : undefined, r = restPage({ how, session: it.session, numbers: n, today, ...(it.does === 'moved' && to ? { day: to } : {}), ...(wants ? { wants } : {}) }); return { is: 'page', ...r }; }
    return { is: 'page', ...waitPage({ how, today, ...(wants ? { wants } : {}), ...(s.blind && failed.some((x) => left.has(x.of ?? '')) ? { blind: true } : {}) }) };
  }
  for (const x of failed) note(trip && x.step?.item?.type === 'activity' ? noRides(is) : leftOut(named(x.name), mine)); for (const w of off) note(`The message to ${listOf(w.to.map((p) => p.name))} was about that, so it’s left out too.`);
  // (one session, and nothing else: the page is that)
  const one = eased.length === 1 && steps.length + kept.length === 1 && !failed.length ? eased[0]! : undefined; if (one) {
    const was = one.x.act && !put.has(one.x.act) ? one.x.act : undefined, minutes = sizeOf(one.w, n)?.minutes ?? EASY.minutes, d = one.x.day; if (asked && !wasEased) return touched ? { is: 'easier', ...drawn() } : { is: 'same' };
    const { change, reply: r } = was && !touched ? plain() : drawn(); if (!asked) return was && change === c && reply.title === r.title && reply.says === r.says ? { is: 'same' } : { is: 'easier', change, reply: r, ...(d ? { day: d } : {}) };
    const q = asksPage(how, wants, today, change.blocks); return q ? { is: 'page', ...q, ...(d ? { day: d } : {}), once: { change, reply: r, ...(change.picture ? { picture: change.picture } : {}), ...(d ? { day: d } : {}) } } : { is: 'easier', change, reply: r, ...(d ? { day: d } : {}) };
  }
  /** As it was made, which was easy already: it says why once, and by what they've said. */
  function plain(): { change: Change; reply: Reply } { const blocks = c.blocks.filter((b) => !isWhy(b)), notes_ = c.notes?.filter((t) => !BEST.some((x) => t.startsWith(x))), change = blocks.length === c.blocks.length ? c : { ...c, blocks, ...(notes_ ? { notes: notes_ } : {}) }, d = one!.x.day; return { change, reply: easyPage({ how, minutes: sizeOf(one!.w, n)?.minutes ?? EASY.minutes, ...(d ? { day: d } : {}), today, blocks, keep: c.keep }) }; }
  function drawn(): { change: Change; reply: Reply } {
    const { w, x } = one!, minutes = sizeOf(w, n)?.minutes ?? EASY.minutes, d = x.day, e = easyDrawn('easy', w, n), start = c.keep === 'Start' && d === today, keep = start ? 'Start' : d ? `Keep it for ${dayShort(d, today)}` : 'Keep it', { go, ...rest } = c; delete rest.picture;
    const change: Change = { ...rest, steps, ...(kept.length ? { acts: kept } : {}), blocks: [...e.blocks, ...notes.map((t, i) => noteOf(i, t))], picture: e.picture as MindPicture, keep, notes, parts: (c.parts ?? []).filter((p) => !isIs(p, 'held', 'noted', 'frame', 'word')), ...(d ? { day: d } : {}), ...(go && x.act ? { go } : {}) }; return { change, reply: easyPage({ how, minutes, ...(d ? { day: d } : {}), today, blocks: change.blocks, keep }) };
  }
  // several things, some of them other than they were: drawn afresh from what they are now
  // (one that was made easy before it came here is asked about all the same, whatever else there is beside it)
  if (!touched && !renamed && !(asked && wasEased)) return { is: 'same' }; if (asked && (wasEased || failed.length)) {
    const change = several(), q = asksPage(how, wants, today, wasEased ? change.blocks.filter((b) => b.b !== 'draft') : undefined); if (q) return { is: 'page', ...q, ...(wasEased ? { once: { change, reply: rest(change), ...(day ? { day } : {}) } } : {}) };
  }
  const change = several(); return { is: 'easier', change, reply: rest(change), ...(day ? { day } : {}) };
  function several(): Change {
    if (put.size && eased.length) note(easyWhy(mine)); const { picture: _, go: __, ...x } = c, docs = new Set(steps.map((y) => y.id)), texts = new Set(words.filter((w) => !off.includes(w)).flatMap((w) => [`draft~${w.id}`, `left~${w.id}`, `put~${w.id}`])), blocks = c.blocks.filter((b) => b.id.startsWith('memory~') || texts.has(b.id) || /^(?:wrote|list)~/.test(b.id) && docs.has(b.id.slice(b.id.indexOf('~') + 1)) || b.id.startsWith('draft-') && docs.has(b.id.slice(6)));
    const shown = new Set(blocks.map((b) => b.id)), rows = [...steps.filter((y) => !shown.has(`wrote~${y.id}`) && !shown.has(`list~${y.id}`) && !shown.has(`draft-${y.id}`)).map((y) => ({ id: `step~${y.id}`, time: y.when ?? '', title: y.say.replace(/\.$/, ''), new: true as const })), ...kept.filter((a) => !(a as { id?: string }).id && !/^Remember “|^Forget “/.test(a.say)).map((a, i) => ({ id: `does~${i}`, time: '', title: a.say, new: true as const }))], sends = kept.some(isMessage), draws: Block[] = rows.length ? [{ id: `rows~${steps[0]?.id ?? 'gate'}`, b: 'rows', items: rows }] : [];
    return { ...x, steps, ...(kept.length ? { acts: kept } : { acts: [] }), blocks: [...draws, ...blocks, ...notes.map((t, i) => noteOf(i, t))], keep: sends ? steps.length ? 'Keep and send' : 'Send it' : 'Keep it', notes, parts: (c.parts ?? []).filter((p) => !isIs(p, 'held', 'noted', 'frame') && !off.includes(p as never)), ...(c.from ? { from: c.from.filter((i) => steps.some((y) => y.target === i.id)) } : {}) };
  }
  function rest(x: Change): Reply { return { title: failed.length ? 'The rest of it' : 'The same, made easier', says: failed.length ? 'What’s hard waits for now.' : easyWhy(mine), blocks: x.blocks, keep: x.keep, next: [] }; }
}
const isIs = (p: unknown, ...of: string[]): boolean => of.includes((p as { is?: string } | null)?.is ?? ''), isWord = (p: unknown): boolean => isIs(p, 'word');
/** A step or an act with another workout in it. Null: there's no putting one in. */
function withIt(key: Step | Act, w: Workout, s: GateSeen): Step | Act | null {
  if (!('do' in key)) { const t = key.trains; return t && typeof t === 'object' ? { ...(t as Made_).with(w) } : null; } const say = lineOf_(w, s.numbers), { item: i, ...x } = key;
  if (key.do === 'training' && key.training?.what === 'session') return { ...key, say, training: { ...key.training, workout: w } }; if (!i) return null; if (s.bare) { const now = plainer(i, w, s.numbers); return { ...key, say: `${now.title}${sizeOf(w, s.numbers) ? `, ${lengthName(sizeOf(w, s.numbers)!.minutes)}` : ''}.`, item: now }; }
  const day = dayOf(s.clock, i); return day ? { ...x, do: 'training', say, training: { what: 'session', day, ...(i.starts ? { starts: i.starts } : {}), workout: w } } as Step : null;
}
/** What's kept no longer points to what's been taken out of it. */
function unlinked(x: Step, out: ReadonlySet<Step | Act>): Step { const gone = new Set([...out].flatMap((o) => 'do' in o && o.item?.id ? [o.item.id] : [])), i = x.item; return i?.links?.some((l) => gone.has(l)) ? { ...x, item: { ...i, links: i.links.filter((l) => !gone.has(l)) } as NewItem } : x; }

/* ---- for whoever has a page to settle ---- */
/** How they are for the gate: what's been weighed, and otherwise what Fitness itself has been told. */
export const heldBy = (how: Weighed | null): Weighed | null => { const f = inFitness.peek(); if (!f || how && how.how !== 'no' && allIn(how).some((x) => x.by === 'fitness')) return how; if (!how || how.how === 'no') return { how: 'surely', is: f }; const all = allIn(how); return how.how === 'surely' || f.sports?.length ? { ...how, also: [...all.slice(how.is ? 1 : 0), f] } : { ...(how.just ? { just: true as const } : {}), how: 'surely', is: f, ...(all.length ? { also: all } : {}) }; };
/** What's to be read for it. */
export async function seenFor(o: { how: Weighed; read: Read; clock: Clock; change?: Change; wants?: string }): Promise<GateSeen> {
  const { how, read, clock, change: c } = o, { today } = clock, targets = [...new Set((c?.steps ?? []).flatMap((s) => s.target && (s.do === 'move-session' || s.do === 'change') ? [s.target] : []))], fit = await soon(read('fitness.get', {})), here = fit?.home === 'here', from = new Map((c?.from ?? []).map((i): [string, Item] => [i.id, i])), of = targets.filter((t) => { const i = from.get(t); return !i || i.type === 'activity'; });
  const [plan, done] = here ? await Promise.all([soon(read('plan.get', { query: { from: today, to: addDays(today, 34) } })), soon(read('fitness.activities', { query: { from: addDays(today, -42), to: addDays(today, 1), limit: 100 } }))]) : [null, null] as [AnswerOf<'plan.get'> | null, AnswerOf<'fitness.activities'> | null];
  const sessions = new Map((plan?.sessions ?? []).map((s) => [s.id, s])), acts = done?.activities ?? []; if (here) for (const id of of.slice(0, 20)) if (!sessions.has(id)) { const got = await soon(read('session.get', { params: { id } })); if (got) sessions.set(id, got.session); }
  return { how, clock, numbers: here ? usedOf(fit.numbers) : {}, sessions, usual: (sport) => usualOf(acts, sport, today), ...(o.wants ? { wants: o.wants } : {}), ...(fit && !here ? { bare: true as const } : {}), ...(!fit || here && !plan ? { blind: true as const } : {}) };
}
/** Goes up as anything's known of how they are: whatever passed before that is held to it again. */
let turn = 0; const passed = new WeakMap<Change, number>(); held.subscribe(() => { turn++; }); inFitness.subscribe(() => { turn++; });
const stamp = (c: Change, at: number): void => { passed.set(c, at); };
/** Something in the diary or to be done that's only a name, and may be something to train by. */
const mayBe = (c: Change): boolean => isUnsorted(c) || namesIn(c).some(mayMove);
/** The same with what it needs read, for whoever has a page to settle. What Fitness has been told is read there and then. `brain`: what may be asked which names in the diary are theirs to do; null where there's none, and left out where something else is being thought about, so that it's held to that again before it's kept. What couldn't be read can't be measured, and nothing that goes wrong here lets a hard one by. */
export async function throughGate(o: { change: Change; reply: Reply; how: Weighed | null; read: Read; clock: Clock; wants?: string; brain?: Brain | null; signal?: AbortSignal }): Promise<Gated> {
  const { change, reply, clock, brain } = o; if (!HOW.on) return { is: 'same' }; const sure = mayTrain(change); if (sure || mayBe(change)) await fitness(o.read, sure); const how = heldBy(o.how), at = turn; if (!how || how.how === 'no') { stamp(change, at); return { is: 'same' }; }
  if (brain) await sortNames(change, brain, o.signal); const whole = brain !== undefined || !isUnsorted(change); if (!mayTrain(change) && !namesIn(change).some(mayMove)) { if (whole) stamp(change, at); return { is: 'same' }; }
  try { const g = gated(change, reply, await seenFor({ how, read: o.read, clock, change, ...(o.wants ? { wants: o.wants } : {}) })); if (!whole) return g; if (g.is === 'same') stamp(change, at); else if (g.is === 'easier') stamp(g.change, at); return g; }
  catch { return { is: 'page', ...waitPage({ how, today: clock.today, blind: true, ...(o.wants ? { wants: o.wants } : {}) }) }; }
}
/** It's been through, as they are now. Whatever hasn't is held to it again before it's kept (`keep`, ../mind/mind.ts). */
export function hasPassed(c: Change): boolean { return !HOW.on || passed.get(c) === turn || !(mayTrain(c) || !!(held.peek()?.is || inFitness.peek()) && mayBe(c)); }
