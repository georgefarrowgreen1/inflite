// Fitness's seven pages as the app may keep them, to open on till the end of the day (keep.ts; for an app before 12 it's keptFitness in ./fitness-paper.ts). The sums and the words are each page's own, so nothing here
// can say another figure than the page does a moment later; but every one of them is put here by its name, down to what's in a list, and nothing a page comes to say later is kept until it's named here too. What they're
// made of is today's: whatever this device only has another day's answer to is left out before they're made (./fits-paper.ts, `alone`). Pure.
//
//   All     today's answer, what's next and Start, the week and Shape as pictures, and ways to other pages. Not what it's like out (that's of the hour it was asked), what they've done or how it felt, what a change can put
//           back, what's waiting to be sent, a connection that's stopped, nor what's behind a way on: that's who they ride with, and where
//   Ready   the score, what made it, and two weeks of nights. With no score it's a question that nobody's there to hear yet, so it waits
//   Week    its days and its two strips. With anything sealed in it, it waits: without that, its sums would be wrong
//   Shape   all of it, where it's today's
//   Power   the six, and the session that would help, which is a way to it. Putting it on a day is a press, and what it'd take the place of goes with that
//   Race    all of it
//   Ride    only one that went nowhere, indoors or strength: how it was made up, and its figures. One that was out is a map of where they were, and its hills are along that, so it waits, whether or not where it went is in yet
//
// Ill or hurt, nothing here is said for that: All has today's answer without its reason, and Week no line. What was asked is only ever how they are, and nothing of it's here until it's been said and is in the score.
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import { lineOf, titleOf } from './fits-all.ts';
import { rideFor } from './fits-ride.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { FitsParts } from './parts-fits.ts';

type Of<K extends FitsParts['k']> = Extract<FitsParts, { k: K }>;
/** Those of these that there are, and nothing else that's on it. */
const only = <T extends object, K extends keyof T>(x: T, ...names: K[]): Pick<T, K> => Object.fromEntries(names.flatMap((k) => x[k] === undefined ? [] : [[k, x[k]]])) as Pick<T, K>;
/** Every button that may be there, each by its name, and only as the way it is to a page of Fitness, or to Astra. There's nobody yet to do anything else. */
const WAYS: ReadonlySet<string> = new Set(['start', 'walk', 'train', 'plan', 'choose', 'week:open', 'week:plan', 'race:plan', 'race:add', 'ride:record', 'ride:bring']);
const waysOf = (all: Act[] | undefined): Act[] => (all ?? []).filter((a) => WAYS.has(a.id) && !a.sure && !a.off && /^\/(fitness|astra)(\/|\?|$)/.test(a.href ?? '')).map((a) => only(a, 'id', 'label', 'kind', 'glyph', 'href'));
const waysIn = (parts: Part[] | undefined, id: string): Part[] => (parts ?? []).flatMap((p): Part[] => { const acts = p.id === id && p.k === 'acts' ? waysOf(p.acts) : []; return acts.length ? [{ id, k: 'acts', acts }] : []; });
/** Every row that may be there, and only its name: what's at the end of one, or under it, may be anybody's. Friends isn't one. */
const ROWS: Readonly<Record<string, readonly string[]>> = { to: ['race', 'season', 'routes', 'astra', 'progress', 'bikes'], you: ['ride', 'heart', 'numbers', 'sources'], begin: ['bring', 'plan', 'record'] }, BEGIN: Readonly<Record<string, string>> = { bring: 'link', plan: 'calendar', record: 'record' };
const rowsIn = (parts: Part[] | undefined, id: string): Part[] => (parts ?? []).flatMap((p): Part[] => {
  if (p.id !== id || p.k !== 'list') return []; const rows = p.rows.filter((r) => ROWS[id]!.includes(r.id) && r.href?.startsWith('/')).map((r): Row => ({ ...only(r, 'id', 'title', 'glyph', 'href'), ...(id === 'begin' ? { glyph: BEGIN[r.id]! } : {}) })); return rows.length ? [{ id, k: 'list', ...only(p, 'title'), rows }] : [];
});
/** What every page has, and one that isn't here yet: grey in the bar, and on the page. */
const base = <P extends FitsParts>(p: P): Pick<P, 'id' | 'k' | 'label' | 'says'> => only(p, 'id', 'k', 'label', 'says'), later = <P extends FitsParts>(p: P) => ({ ...base(p), says: `${p.label}, not here yet`, waits: true as const });
/** There's nothing to draw, and why. */
const noneOf = <P extends FitsParts>(p: P) => { const acts = waysOf(p.none!.acts); return { ...base(p), none: { ...only(p.none!, 'title', 'text'), ...(acts.length ? { acts } : {}) } }; };

function week(p: Of<'fitsWeek'>, o: FitsAsk, bad: boolean): Of<'fitsWeek'> {
  if (!o.a.week || o.a.week.some((d) => d.lines.some((l) => l.item.sealed)) || p.waits) return later(p); if (p.none) return noneOf(p); const g = p.got!;
  return { ...base(p), got: { ...only(g, 'title', 'href'), ...(bad ? {} : only(g, 'text')), days: g.days.map((d) => only(d, 'id', 'short', 'name', 'time', 'title', 'text', 'was', 'ahead', 'missed', 'today', 'href', 'says')), strips: g.strips.map((s) => only(s, 'id', 'label', 'value', 'end', 'at', 'says')) } };
}
function shape(p: Of<'fitsShape'>, o: FitsAsk): Of<'fitsShape'> {
  if (p.none) return noneOf(p); if (!p.got || (o.a.f.form?.on ?? '') < o.a.today) return later(p); const links = (p.parts ?? []).flatMap((x) => x.id === 'shape:to' && x.k === 'list' ? x.rows.filter((r) => r.id === 'shape:progress' || r.id === 'shape:season') : []);
  return { ...base(p), got: { names: p.got.names, spans: p.got.spans.map((s) => ({ ...only(s, 'id', 'label', 'title', 'text', 'now', 'x', 'fit', 'tired', 'at', 'said', 'did', 'ends', 'later', 'says'), figures: s.figures.map((f) => only(f, 'value', 'label')) })) }, ...(links.length ? { parts: [{ id: 'shape:to', k: 'list', rows: links.map((r) => only(r, 'id', 'title', 'glyph', 'href')) }] } : {}) };
}
function ready(p: Of<'fitsReady'>): Of<'fitsReady'> {
  const g = p.got; if (!g) return later(p);
  return { ...base(p), got: { ...only(g, 'title', 'text'), ...(g.score ? { score: only(g.score, 'value', 'at', 'says') } : {}), ...(g.made ? { made: { title: g.made.title, items: g.made.items.map((x) => only(x, 'id', 'label', 'got', 'of', 'value', 'text')) } } : {}), ...(g.nights ? { nights: g.nights.map((n) => only(n, 'id', 'label', 'value', 'when', 'dots', 'band', 'says', 'href')) } : {}) } };
}
function power(p: Of<'fitsPower'>): Of<'fitsPower'> {
  if (p.none) return noneOf(p); const g = p.got; if (!g) return later(p); const h = g.helps;
  return { ...base(p), got: { ...only(g, 'title', 'text'), petals: g.petals.map((x) => only(x, 'id', 'label', 'value', 'could', 'at', 'title', 'text', 'says')), ...(h ? { helps: { ...only(h, 'name', 'time', 'says', 'href', 'bits'), ...(h.act ? {} : only(h, 'text')) } } : {}) } };
}
function race(p: Of<'fitsRace'>): Of<'fitsRace'> {
  if (p.none) return noneOf(p); const g = p.got; if (!g) return later(p); const now = waysIn(p.now, 'race:none');
  return { ...base(p), got: { ...only(g, 'title', 'text', 'href', 'now'), ...(g.days ? { days: only(g.days, 'value', 'label') } : {}), weeks: g.weeks.map((w) => only(w, 'id', 'minutes', 'phase', 'title', 'text', 'says')), phases: g.phases.map((x) => only(x, 'at', 'label')), ...(g.times ? { times: g.times.map((x) => only(x, 'value', 'label', 'text')) } : {}) }, ...(now.length ? { now } : {}) };
}
function ride(p: Of<'fitsRide'>, o: FitsAsk): Of<'fitsRide'> {
  if (p.none) return noneOf(p); const g = p.got, b = rideFor(o.a.done); if (!g || !b || !b.indoor && b.sport !== 'strength' || g.way || g.stops) return later(p); return { ...base(p), got: { ...only(g, 'title', 'text', 'href', 'bits'), ...(g.figures ? { figures: g.figures.map((f) => only(f, 'value', 'label')) } : {}) } };
}
function all(p: Of<'fitsAll'>, o: FitsAsk, bad: boolean, has: { week: boolean; shape: boolean }): Of<'fitsAll'> {
  const g = p.got!, text = bad ? undefined : lineOf(o, false), n = g.next, acts = waysOf(n?.acts), now = [...(bad ? [] : waysIn(p.now, 'today')), ...rowsIn(p.now, 'begin')], parts = [...rowsIn(p.parts, 'to'), ...rowsIn(p.parts, 'you')];
  return { ...base(p), got: { title: titleOf(o), ...(text ? { text } : {}), ...(n ? { next: { ...only(n, 'over', 'name', 'time', 'says', 'href', 'bits'), ...(acts.length ? { acts } : {}) } } : {}), ...(has.week && g.week ? { week: only(g.week, 'title', 'end') } : {}), ...(has.shape && g.shape ? { shape: only(g.shape, 'title', 'end') } : {}) }, ...(now.length ? { now } : {}), ...(parts.length ? { parts } : {}) };
}

/** `made`: the seven as they are, in their order. */
export function keptFits(o: FitsAsk, made: readonly FitsMade[]): Page {
  const kind = o.a.f.today.off?.kind, bad = kind === 'ill' || kind === 'hurt', of = <K extends FitsParts['k']>(k: K) => made.find((x) => x.part.k === k)!.part as Of<K>, w = week(of('fitsWeek'), o, bad), s = shape(of('fitsShape'), o);
  return { title: 'Fitness', look: 'plain', parts: [all(of('fitsAll'), o, bad, { week: !!w.got, shape: !!s.got }), ready(of('fitsReady')), w, s, power(of('fitsPower')), race(of('fitsRace')), ride(of('fitsRide'), o)] };
}
