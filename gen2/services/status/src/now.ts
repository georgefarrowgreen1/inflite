// How InFlite is, from what's kept: the one answer the page opens with, /now.json gives and the feed's titles come from. It never says that
// something's working when it doesn't know.
import type { StatusNow, StatusPart } from '@inflite/contract';
import { broke, MIN, type Env } from './env.ts';
import { daysOf, lastDays, spanOf, type Day } from './days.ts';
import { shown, type Part } from './list.ts';
import { look } from './look.ts';
import { covered, incidentsSince, seen, works, type Incident, type Look, type Work } from './save.ts';
import { listed, numbered, whenAt } from './words.ts';

/** With no look for this long, nothing it says can still be relied on. */
const STALE = 15 * MIN;
export interface Standing extends Pick<Part, 'id' | 'name' | 'group'> { state: Look['state'] }
/** at: when it last looked, or null. incidents: all that touched the last ninety days, newest first, with those the owner says weren't real. days: null when what's kept can't be read; then `parts` is a look taken there and then. */
export interface Story { now: number; at: number | null; parts: Standing[]; incidents: Incident[]; works: Work[]; days: Map<StatusPart, Day[]> | null }
const stands = (of: Map<StatusPart, Look['state']>): Standing[] => shown.map(({ id, name, group }) => ({ id, name, group, state: of.get(id) ?? 'unknown' }));

/** What's kept, while someone waits: a table that doesn't answer is as good as one that can't be read. */
export function soon<T>(p: Promise<T>): Promise<T> { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('no answer in 5 s')), 5e3); })]).finally(() => clearTimeout(t)); }
/** `hold` keeps going what's begun here, whoever asked having gone. */
export async function story(env: Env, now: number, hold: (p: Promise<unknown>) => void): Promise<Story> {
  try {
    const db = env.DB, since = spanOf(lastDays(now)[0]!).from, { had, incidents, planned, days } = await soon((async () => { const [had, incidents, planned] = await Promise.all([seen(db), incidentsSince(db, since), works(db, now)]); return { had, incidents, planned, days: await daysOf(db, incidents, now) }; })()), at = had.length ? Math.max(...had.map((s) => s.at)) : null;
    return { now, at, incidents, works: planned, days, parts: stands(new Map(had.map((s) => [s.part, now - s.at > STALE ? 'unknown' : s.state]))) };
  } catch (e) { broke('reading', e); const l = await lookNow(env, now, hold); return { now, at: l.at, incidents: [], works: [], days: null, parts: stands(l.of) }; }
}
// (its own database not answering isn't InFlite not answering, so it looks for itself: once every half a minute, whoever's asking. All of them wait on the first one's look, so it's held: else it would be dropped if that one left, and the rest wait for ever)
interface Live { at: number; of: Map<StatusPart, Look['state']> }
const live = new Map<string, { at: number; is: Promise<Live> }>();
function lookNow(env: Env, now: number, hold: (p: Promise<unknown>) => void): Promise<Live> {
  const had = live.get(env.WATCHES); if (had && now - had.at < MIN / 2 && now >= had.at) return had.is;
  const is = look(env).catch((e: unknown): Look[] => { broke('looking', e); return []; }).then((all) => ({ at: now, of: new Map(all.map((l) => [l.part, l.state])) })); live.set(env.WATCHES, { at: now, is }); hold(is); return is;
}

/* ---- the answer ---- */
/** mark: how it's drawn. 'trouble' is that something of InFlite's own isn't working; `state` says 'down' only when it can't be opened or signed in to. looked: say when it last looked, after `more`. */
export interface Verdict { state: StatusNow['state']; mark: StatusNow['state'] | 'trouble'; say: string; more?: string; looked: boolean }
// (those whose names are of more than one thing)
const MANY = new Set<StatusPart>(['day', 'live', 'x-weather', 'x-prices', 'x-push']);
const own = (x: Pick<Incident, 'parts'>) => !x.parts.length || x.parts.some((p) => !p.startsWith('x-')), inHand = (x: Incident) => x.real && x.ended === null;
/** What's going on now: InFlite's own first, and the newest first. */
export const happening = (s: Pick<Story, 'incidents'>) => { const all = s.incidents.filter(inHand); return [...all.filter(own), ...all.filter((x) => !own(x))]; };
const about = (all: Standing[], one: (name: string, many: boolean) => string, more: string) => all.length === 1 ? one(all[0]!.name, MANY.has(all[0]!.id)) : `${numbered(all.length)} things ${more}`;
export function verdict(s: Story): Verdict {
  const { now, at } = s, on = happening(s), mine = on.filter(own), theirs = on.filter((x) => !own(x)), stale = at === null || now - at > STALE, passed = new Set(s.incidents.flatMap((x) => !x.real && x.ended === null ? x.parts : []));
  // (what's being worked on isn't in it, nor what the owner says isn't a real problem, though each still says how it stands)
  const by = (group: Part['group'], state: Look['state']) => s.parts.filter((p) => p.group === group && p.state === state && !passed.has(p.id) && !covered(s.works, p.id, now));
  const answer = (state: Verdict['state'], say: string, more?: string, mark: Verdict['mark'] = state, looked = !stale): Verdict => ({ state, mark, say, ...(more && { more }), looked });
  // (once it's stopped looking, only what the owner has written themselves can still be relied on)
  const known = stale ? mine.filter((x) => x.kind === 'hand') : mine, gone = known.some((x) => x.parts.includes('open') || x.parts.includes('signin'));
  if (known.length) return answer(gone ? 'down' : 'some', known.length === 1 ? known[0]!.title : `${numbered(known.length)} things aren’t working`, undefined, 'trouble');
  if (stale) return answer('unknown', 'We can’t tell just now', at === null ? 'Nothing’s been looked at yet.' : `These checks stopped at ${whenAt(at, now)}, so this may be out of date.`);
  const work = s.works.find((w) => w.starts <= now && now < w.ends); if (work) return answer('works', `Work’s being done until ${whenAt(work.ends, now)}`);
  const down = by('own', 'down'), slow = by('own', 'slow'), lost = by('own', 'unknown');
  if (down.length) return answer(s.days || !down.some((p) => p.id === 'open' || p.id === 'signin') ? 'some' : 'down', about(down, (n) => `${n} didn’t work just now`, 'didn’t work just now'), s.days ? 'We’re looking again, to be sure.' : undefined);
  if (slow.length) return answer('some', about(slow, (n, many) => `${n} ${many ? 'are' : 'is'} slow`, 'are slow'));
  if (lost.length) return lost.length === s.parts.filter((p) => p.group === 'own').length ? answer('unknown', 'We can’t tell just now') : answer('unknown', `We can’t tell about ${lost.length < 4 ? listed(lost.map((p) => p.name)) : `${numbered(lost.length).toLowerCase()} things`} just now`, 'Everything else of InFlite’s is working.');
  const works = 'InFlite is working. ', out = by('relies', 'down'), late = by('relies', 'slow'), dark = by('relies', 'unknown');
  if (theirs.length) return answer('some', works + (theirs.length === 1 ? theirs[0]!.title : `${numbered(theirs.length)} things it relies on aren’t answering`));
  if (out.length) return answer('some', works + about(out, (n) => `${n} didn’t answer just now`, 'it relies on didn’t answer just now'), s.days ? 'We’re looking again, to be sure.' : undefined);
  if (late.length) return answer('some', works + about(late, (n, many) => `${n} ${many ? 'are' : 'is'} slow`, 'it relies on are slow'));
  if (dark.length) return answer('some', works + `We can’t tell about ${dark.length < 4 ? listed(dark.map((p) => p.name)) : `${numbered(dark.length).toLowerCase()} things it relies on`}`);
  return answer('fine', 'Everything’s working');
}
/** /now.json */
export function nowOf(env: Pick<Env, 'OWN'>, s: Story): StatusNow {
  const v = verdict(s), [x] = happening(s), w = s.works[0], iso = (t: number) => new Date(t).toISOString();
  return { at: s.at === null ? null : iso(s.at), state: v.state, say: v.say, parts: s.parts,
    ...(x && { incident: { id: x.id, title: x.title, words: x.updates[0]?.words ?? '', since: iso(x.started), parts: x.parts, url: `${env.OWN}/i/${encodeURIComponent(x.id)}` } }), ...(w && { works: { title: w.title, from: iso(w.starts), to: iso(w.ends), parts: w.parts } }) };
}
