// A workout of somebody's own being written, for the app to draw from 14 on: its own shape is what's changed, by a finger, and under it is everything else the one that's picked can be. The draft and what's wrong with it are ../screens/fitness/workout-draft.ts's, and what each thing does to its steps is @inflite/ui/more/written.ts's, as they are for the web's page of it. Pure.
import type { Workout } from '@inflite/contract';
import { flatten, measured, timed } from '@inflite/fit';
import { KINDS as STEPS, added, apart, backOf, called, changed, copied, find, isRepeat, lengthOf, lengthSaid, nudge, put, repeated, without, zoneOf, type EditPart, type EditRepeat, type EditStep } from '@inflite/ui/more/written.ts';
import { farSaid, hardSaid, sizeOf, zonesFor, type Used } from '../parts/fit/workout.ts';
import { KINDS, bodyOf, fine, wrongWith, type WorkoutDraft } from '../screens/fitness/workout-draft.ts';
import { sportName } from '../screens/fitness/week.ts';
import { TITLES, asSport } from '../screens/fitness/writing-words.ts';
import { list, quietly } from './bits.ts';
import { tell } from './deep-bits.ts';
import { inkOfLevel } from './deep-session.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { DeepWrite } from './parts-deep.ts';

export type Press = 'keep' | 'afresh' | { do: string };
const UP = { href: '/fitness/workouts', label: 'Workouts' };

/* ---- what a finger goes up and along by ---- */
const SECS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, 540, 600, 720, 900, 1200, 1500, 1800, 2400, 2700, 3000, 3600, 4500, 5400, 7200, 9000, 10800, 14400, 18000], FAR = [100, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 3000, 4000, 5000, 8000, 10000, 15000, 20000, 30000, 50000, 100000], POOL = [25, 50, 75, 100, 150, 200, 300, 400, 500, 800, 1000, 1500, 2000, 3000, 4000], SHARES = Array.from({ length: 24 }, (_, i) => (35 + i * 5) / 100);
const each = (d: WorkoutDraft): EditStep[] => d.steps.flatMap((p) => isRepeat(p) ? p.steps : [p]), merged = (usual: number[], own: number[]) => [...new Set([...usual, ...own])].sort((a, b) => a - b), isFar = (s: EditStep) => !s.secs && !!s.metres;
/** Every length and every share there is to choose, with each of theirs among them exactly as it is. A nothing is first, where one has no length yet. */
function rulers(d: WorkoutDraft) { const all = each(d); return { secs: [...(all.some((s) => !s.secs && !s.metres) ? [0] : []), ...merged(SECS, all.flatMap((s) => s.secs ?? []).filter((n) => n > 0))], fars: merged(d.sport === 'swim' ? POOL : FAR, all.flatMap((s) => isFar(s) ? s.metres! : [])), shares: merged(SHARES, all.flatMap((s) => [s.from, ...(s.to === undefined ? [] : [s.to])])) }; }
const sharePc = (n: number) => `${Math.round(n * 1000) / 10}%`, percent = (n: number) => String(Math.round(n * 1000) / 10);
/** So many steps, done so many times, as one to draw. Past this it couldn't be taken hold of, and it's drawn once round. */
const MOST = 160;

/* ---- what's done ---- */
export interface Did { patch: Partial<WorkoutDraft>; /** which is picked now */ on?: string | null; /** one that's been taken out, and the steps with it put back */ out?: { what: string; back: (now: EditPart[]) => EditPart[] } }
const shareRead = (t: string) => { const n = Number(t.replace(/[%\s]/g, '').replace(',', '.')); return t.trim() && n >= 1 && n <= 500 ? n / 100 : null; };
/** What something pressed, pulled or typed makes of it. `n`: the first number for a step that's spare. Null: it isn't something that was offered. */
export function did(d: WorkoutDraft, key: string, value: string, on: string | null, n: number): Did | null {
  const steps = (x: EditPart[], now?: string | null): Did => ({ patch: { steps: x }, ...(now !== undefined ? { on: now } : {}) }), it = on ? find(d.steps, on) : null, s = it && !isRepeat(it.part) ? it.part : null, rep = it?.spot.in ? find(d.steps, it.spot.in) : null, put1 = (to: Partial<EditStep>) => s && steps(changed(d.steps, s.id, to)), zones = zonesFor(d.sport), id = `n${n}`;
  const taken = (p: EditPart, spot: NonNullable<typeof it>['spot'], what: string): Did => { const [gone, was] = backOf(d.steps, p, spot), left = without(d.steps, p.id), i = d.steps.findIndex((x) => x.id === (spot.in ?? p.id)), near = left[Math.min(i, left.length - 1)]; return { ...steps(left, near ? isRepeat(near) ? near.steps[0]!.id : near.id : null), out: { what, back: (now) => put(now, gone, was) } }; };
  switch (key) {
    case 'name': return { patch: { name: value.slice(0, 60) } }; case 'about': return { patch: { about: value.slice(0, 500) } }; case 'sport': return ['ride', 'run', 'swim', 'strength'].includes(value) ? { patch: asSport(d, value as Workout['sport']) } : null; case 'kind': { const kind = KINDS.find((k) => k === value); return kind ? { patch: { kind } } : null; }
    case 'add': return steps(added(d.steps, id, null, zones), id);
    case 'steps': {
      const [what, its = '', ...at] = value.split(':'), one = find(d.steps, its)?.part; if (!one || isRepeat(one)) return null; if (what === 'pick') return { patch: {}, on: its }; if (what !== 'set') return null;
      const r = rulers(d), [l, a, b] = at.map(Number) as [number, number, number], far = isFar(one), ls = far ? r.fars : r.secs, to = ls[l], from = r.shares[a], end = r.shares[b]; if (to === undefined || from === undefined || end === undefined) return null;
      return steps(changed(d.steps, its, { ...(to === (far ? one.metres : one.secs ?? 0) ? {} : far ? { metres: to } : { secs: to || undefined }), from, to: end === from && one.to === undefined ? undefined : end }), its);
    }
    case 'step:kind': return value in STEPS ? put1({ kind: value as EditStep['kind'], name: undefined }) : null; case 'step:long': { const l = lengthOf(value); return put1({ secs: l?.secs, metres: l?.metres }); } case 'step:hard': { const z = zones[Number(value) - 1]; return z ? put1({ from: z.at, to: undefined }) : null; }
    case 'step:from': return put1({ from: shareRead(value) ?? s?.from }); case 'step:to': return put1({ to: shareRead(value) ?? undefined });
  }
  if (!it || !s) return null;
  switch (key) {
    case 'step:sooner': return steps(nudge(d.steps, s.id, -1)); case 'step:later': return steps(nudge(d.steps, s.id, 1)); case 'step:copy': return steps(copied(d.steps, s, it.spot, n), id); case 'step:out': return taken(s, it.spot, called(s, farSaid));
    case 'step:again': case 'step:two': return it.spot.in === null ? steps(repeated(d.steps, s, it.spot.at, id, key === 'step:two')) : null;
  }
  if (!rep) return null; const r = rep.part as EditRepeat;
  switch (key) {
    case 'rep:times': return steps(changed(d.steps, r.id, { repeat: Math.min(100, Math.max(1, Math.round(Number(value)) || 1)) })); case 'rep:add': return steps(added(d.steps, id, r.id, zones), id); case 'rep:apart': return steps(apart(d.steps, r.id)); case 'rep:sooner': return steps(nudge(d.steps, r.id, -1)); case 'rep:later': return steps(nudge(d.steps, r.id, 1));
    case 'rep:copy': return steps(copied(d.steps, r, rep.spot, n)); case 'rep:out': return taken(r, rep.spot, 'The repeat');
  }
  return null;
}

/* ---- the page ---- */
export interface Writing { d: WorkoutDraft; on: string | null; /** what's half written, by its box: it stays as they wrote it */ typed: Record<string, string>; used: Used; /** they've asked for it to be kept, so what's wrong is said */ tried: boolean; /** it's from before */ old: boolean; online: boolean; busy: boolean; error: string | null; /** none: it's what it was */ sports: Workout['sport'][]; notes: Part[] }
export const goneWriting = (): Page => ({ title: 'That workout isn’t here', look: 'plain', up: UP, parts: [tell('gone', 'It isn’t one of yours now', { text: 'It may have been taken out since.', acts: [{ id: 'all', label: 'See the workouts', href: '/fitness/workouts' }] })] });
export function writePaper(a: Writing): { paper: Page; does: Record<string, Press> } {
  const { d, used } = a, does: Record<string, Press> = { keep: 'keep' }, of = (id: string): string => { does[id] = { do: id }; return id; }, act = (id: string, label: string, o: Partial<Act> = {}): Act => ({ id: of(id), label, ...o }), wrong = wrongWith(d), body = bodyOf(d, d.id ?? 'own-new'), zones = zonesFor(d.sport), r = rulers(d), it = a.on ? find(d.steps, a.on) : null, s = it && !isRepeat(it.part) ? it.part : null, rep = it?.spot.in ? find(d.steps, it.spot.in) : null;
  const is = d.steps.length && !Object.keys(wrong.steps).length ? measured(body, used) : null, all = d.steps.flatMap((p) => isRepeat(p) ? Array.from({ length: p.repeat }, () => p.steps).flat() : [p]), once = all.length > MOST, drawn = once ? each(d) : all, size = is ? sizeOf(is, d.sport) : '', level = (share: number) => { const z = zoneOf(share, zones); return zones.length === 5 ? [1, 2, 3, 5, 7][z - 1]! : z; };
  // (how long so far takes, to draw it: at what an even effort of theirs would be)
  const pace = flatten(timed({ sport: d.sport, steps: [{ kind: 'steady', metres: 1000, from: .8 }] }, used))[0]!.secs / 60000, top = Math.max(1.5, ...r.shares), low = Math.min(.3, ...r.shares), item = (x: EditStep): DeepWrite['items'][number] => ({ id: x.id, name: x.name || STEPS[x.kind], length: isFar(x) ? r.fars.indexOf(x.metres!) : r.secs.indexOf(x.secs ?? 0), from: r.shares.indexOf(x.from), ...(x.to !== undefined ? { to: r.shares.indexOf(x.to) } : {}), ...(isFar(x) ? { far: true as const } : {}) });
  const write: DeepWrite = {
    says: !d.steps.length ? 'Nothing in it yet' : [size || 'One of the steps has no length yet', once && 'each repeat drawn once'].filter(Boolean).join(', '), ...(s ? { on: s.id } : {}), none: 'No steps yet. Most start with a gentle warm-up.', add: act('add', 'Add a step', { glyph: 'plus' }), items: drawn.map(item),
    lengths: r.secs.map((n) => ({ mins: Math.round((n || 5) / 60 * 1000) / 1000, label: n ? lengthSaid({ secs: n }) : 'No length yet' })), ...(each(d).some(isFar) ? { fars: r.fars.map((m) => ({ mins: Math.round(m * pace * 1e4) / 1e4, label: farSaid({ metres: m }) })) } : {}),
    levels: r.shares.map((n) => { const said = hardSaid(d.sport, n || .01, used), ink = inkOfLevel(level(n)); return { high: Math.round((.08 + .92 * (n - low) / (top - low)) * 1e4) / 1e4, ...(ink === undefined ? {} : { ink }), label: sharePc(n), ...(said.endsWith('%') || !n ? {} : { text: said }) }; }),
  };
  const moves = (k: 'step' | 'rep'): Act[] => [act(`${k}:sooner`, 'Earlier'), act(`${k}:later`, 'Later')], rows: Row[] = [], boxes: Part[] = [];
  if (s && it) {
    const free = s.kind === 'free', end = s.to ?? s.from, z = zoneOf((s.from + end) / 2, zones), from = zoneOf(s.from, zones), to = zoneOf(end, zones), after = it.spot.in === null ? d.steps[it.spot.at + 1] : undefined, share = s.to === undefined ? sharePc(s.from) : `${sharePc(s.from)} to ${sharePc(end)}`, bad = a.tried ? wrong.steps[s.id] : undefined, typed = (k: string, was: string) => a.typed[k] ?? was;
    rows.push({ id: 'picked:step', title: called(s, farSaid), detail: free ? 'However you feel' : `${from === to ? `Zone ${z}, ${zones[z - 1]!.name}` : `Zone ${from} to zone ${to}`}, ${share}`, acts: [{ id: 'step:move', label: 'Move', acts: moves('step') }, ...(it.spot.in === null ? [act('step:again', 'Repeat it', { glyph: 'repeat' })] : []), ...(after && !isRepeat(after) ? [act('step:two', 'Repeat it with the next', { glyph: 'repeat' })] : []), act('step:copy', 'Copy it'), act('step:out', 'Take it out', { glyph: 'bin' })] });
    if (rep) { const { repeat } = rep.part as EditRepeat; rows.push({ id: 'picked:rep', title: repeat === 1 ? 'Done once' : `Repeated ${repeat} times`, glyph: 'repeat', acts: [act('rep:add', 'Add a step to it', { glyph: 'plus' }), act('rep:apart', 'Don’t repeat'), { id: 'rep:move', label: 'Move', acts: moves('rep') }, act('rep:copy', 'Copy it'), act('rep:out', 'Take it all out', { glyph: 'bin' })] }); boxes.push({ id: of('rep:times'), k: 'input', kind: 'number', label: 'How many times', value: typed('rep:times', String(repeat)), keys: 'numeric' }); }
    boxes.push({ id: of('step:kind'), k: 'pick', label: 'What', on: s.kind, items: Object.entries(STEPS).map(([id, label]) => ({ id, label })) }, { id: of('step:long'), k: 'input', kind: 'text', label: 'How long', value: typed('step:long', farSaid(s)), hint: 'Minutes, or say 30 s, 400 m or 5 km', ...(bad ? { error: bad } : {}) });
    if (!free) boxes.push({ id: of('step:hard'), k: 'pick', label: 'How hard', on: String(z), items: zones.map((x, i) => ({ id: String(i + 1), label: `${i + 1}, ${x.name}` })) }, { id: of('step:from'), k: 'input', kind: 'text', keys: 'decimal', label: '% of threshold', value: typed('step:from', percent(s.from)) }, { id: of('step:to'), k: 'input', kind: 'text', keys: 'decimal', label: 'Ending at, if it changes', value: typed('step:to', s.to === undefined ? '' : percent(s.to)) });
  }
  const bad = a.tried && !fine(wrong) ? wrong.all ?? wrong.name ?? 'One of the steps needs something. It says so beside it.' : null; if (a.old) does.afresh = 'afresh';
  return { does, paper: { title: TITLES[d.from], ...(size ? { says: size } : {}), look: 'plain', up: UP, parts: [...a.notes, ...(a.old ? [tell('left', 'This is where you left it', { small: true, acts: [{ id: 'afresh', label: d.from === 'new' ? 'Start again' : 'Leave it as it was' }] })] : []),
    { id: of('steps'), k: 'deepWrite', ...write }, ...list('picked', rows), ...boxes,
    { id: of('name'), k: 'input', kind: 'text', label: 'Name', value: d.name, most: 60, ...(a.tried && wrong.name ? { error: wrong.name } : {}) }, ...(a.sports.length ? [{ id: of('sport'), k: 'choose' as const, label: 'Sport', on: d.sport, items: a.sports.map((x) => ({ id: x, label: sportName(x) })) }] : []), { id: of('kind'), k: 'pick', label: 'What it’s for', on: d.kind, items: KINDS.map((k) => ({ id: k, label: k })) }, { id: of('about'), k: 'input', kind: 'long', label: 'Anything to remember', value: d.about, most: 500 },
    ...list('wrong', [...(bad ? [{ id: 'wrong:is', title: bad, tone: 'late' as const }] : []), ...(a.error ? [{ id: 'wrong:kept', title: a.error, glyph: 'cloud', tone: 'late' as const }] : [])]), ...quietly('needs', !a.online && 'What you’ve written stays on this device. Keeping it needs a connection.'), ...acts('do', [{ id: 'keep', label: a.busy ? 'Keeping it' : d.from === 'change' ? 'Save changes' : 'Keep it', kind: 'go', ...(a.busy || !a.online ? { off: true } : {}) }])] } };
}
