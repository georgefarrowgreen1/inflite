// What's behind steps someone writes (training.tsx): where one goes when it's moved, how long "1:30" is, and which zone a share of threshold
// is in. Pure. A step is as the contract has it, with an id to tell it by on the page.
export interface EditStep { id: string; kind: 'warmup' | 'work' | 'steady' | 'rest' | 'cooldown' | 'free'; secs?: number; metres?: number; /** shares of threshold; with `to` it goes from one to the other */ from: number; to?: number; cad?: [number, number]; name?: string; note?: string }
export interface EditRepeat { id: string; repeat: number; steps: EditStep[] }
export type EditPart = EditStep | EditRepeat;
/** `in`: the repeat it's in, or null for the list itself. */
export interface Spot { in: string | null; at: number }
export const isRepeat = (p: EditPart): p is EditRepeat => 'repeat' in p;

export function find(all: EditPart[], id: string): { part: EditPart; spot: Spot } | null {
  for (const [at, p] of all.entries()) { if (p.id === id) return { part: p, spot: { in: null, at } }; if (isRepeat(p)) { const k = p.steps.findIndex((s) => s.id === id); if (k >= 0) return { part: p.steps[k]!, spot: { in: p.id, at: k } }; } } return null;
}
const out = (all: EditPart[], id: string): EditPart[] => all.filter((p) => p.id !== id).map((p) => isRepeat(p) && p.steps.some((s) => s.id === id) ? { ...p, steps: p.steps.filter((s) => s.id !== id) } : p), whole = (all: EditPart[]) => all.filter((p) => !isRepeat(p) || p.steps.length);
/** Without that one, or a repeat it leaves empty. */
export const without = (all: EditPart[], id: string): EditPart[] => whole(out(all, id));
/** With something put in. A repeat never goes in another; and when the one it's meant for has gone, it's at the end. */
export function put(all: EditPart[], part: EditPart, { in: into, at }: Spot): EditPart[] {
  if (into === null) return all.toSpliced(at, 0, part); if (isRepeat(part) || !all.some((p) => p.id === into && isRepeat(p))) return [...all, part];
  return all.map((p) => p.id === into && isRepeat(p) ? { ...p, steps: p.steps.toSpliced(at, 0, part) } : p);
}
/** Moved to a place counted without it. */
export const place = (all: EditPart[], id: string, to: Spot): EditPart[] => { const it = find(all, id); return it ? whole(put(out(all, id), it.part, to)) : all; };
/** One place up or down: into a repeat, through it and out of its other end. */
export function nudge(all: EditPart[], id: string, by: 1 | -1): EditPart[] {
  const it = find(all, id); if (!it) return all; const { in: into, at } = it.spot;
  if (into !== null) { const g = all.findIndex((p) => p.id === into), n = (all[g] as EditRepeat).steps.length, to = at + by; return place(all, id, to < 0 ? { in: null, at: g } : to >= n ? { in: null, at: g + 1 } : { in: into, at: to }); }
  const next = all[at + by]; if (!next) return all; return place(all, id, isRepeat(next) && !isRepeat(it.part) ? { in: next.id, at: by > 0 ? 0 : next.steps.length } : { in: null, at: at + by });
}
export const spareId = (all: EditPart[]): string => `n${1 + Math.max(0, ...all.flatMap((p) => isRepeat(p) ? [p, ...p.steps] : [p]).map((p) => Number(/^n(\d+)$/.exec(p.id)?.[1] ?? 0)))}`;

/** A step put at the end of them all, or of a repeat: the first there is warms up, from what that asks for to what an easy one does. */
export const added = (all: EditPart[], id: string, into: string | null, zones: Zone[] = ZONES): EditPart[] => put(all, { id, kind: 'steady', secs: 600, from: zones[1]?.at ?? .65, ...(into === null && !all.length ? { kind: 'warmup', from: zones[0]?.at ?? .5, to: zones[1]?.at ?? .65 } : {}) }, { in: into, at: into === null ? all.length : (find(all, into)!.part as EditRepeat).steps.length });
/** The same again after it. `n` is the first number that's spare: a repeat wants one for itself and one for each of its steps. */
export const copied = (all: EditPart[], p: EditPart, spot: Spot, n: number): EditPart[] => put(all, isRepeat(p) ? { ...p, id: `n${n}`, steps: p.steps.map((s, i) => ({ ...s, id: `n${n + 1 + i}` })) } : { ...p, id: `n${n}` }, { ...spot, at: spot.at + 1 });
/** Three times over, by itself or with the one after it. */
export const repeated = (all: EditPart[], p: EditStep, at: number, id: string, two: boolean): EditPart[] => all.toSpliced(at, two ? 2 : 1, { id, repeat: 3, steps: two ? [p, all[at + 1] as EditStep] : [p] });
/** A repeat's steps, done once. */
export const apart = (all: EditPart[], id: string): EditPart[] => all.flatMap((p) => p.id === id && isRepeat(p) ? p.steps : [p]);
/** With one of them changed, wherever it is. */
export const changed = (all: EditPart[], id: string, to: Partial<EditStep> & { repeat?: number }): EditPart[] => all.map((p) => p.id === id ? { ...p, ...to } as EditPart : isRepeat(p) ? { ...p, steps: p.steps.map((s) => s.id === id ? { ...s, ...to } as EditStep : s) } : p);
/** What's put back when one's taken out, and where: the last in a repeat takes the repeat with it, so that's what comes back. */
export function backOf(all: EditPart[], p: EditPart, spot: Spot): [EditPart, Spot] { const at = all.findIndex((x) => x.id === spot.in), group = all[at]; return group && isRepeat(group) && group.steps.length === 1 ? [group, { in: null, at }] : [p, spot]; }

/* ---- how long ---- */
export interface Length { secs?: number; metres?: number }
const MOST = 86_400, FAR = 1e6, near = (metres: number): Length | null => metres >= 1 && metres <= FAR ? { metres: Math.round(metres) } : null, lasting = (secs: number): Length | null => secs >= 1 && secs <= MOST ? { secs: Math.round(secs) } : null;
/** "10" is minutes, "1:30" minutes and seconds, "400 m" and "5 km" how far. Null when it can't be told. ("5 m" is minutes: no one means five metres.) */
export function lengthOf(said: string): Length | null {
  const t = said.trim().toLowerCase().replace(/\b([1-9]\d{0,2}),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2'), clock = /^(?:(\d+):)?(\d+):(\d\d)$/.exec(t);
  if (clock) { const [h, m, s] = [Number(clock[1] ?? 0), Number(clock[2]), Number(clock[3])]; return s > 59 || (clock[1] && m > 59) ? null : lasting(h * 3600 + m * 60 + s); }
  const far = /^(\d*\.?\d+) ?(km|kilomet(?:re|er)s?|mi|miles?|m|met(?:re|er)s?)$/.exec(t); if (far) { const n = Number(far[1]), u = far[2]!; if (u !== 'm' || n >= 25) return near(n * (u[0] === 'k' ? 1000 : /^mi/.test(u) ? 1609.344 : 1)); }
  const time = /^(?:(\d*\.?\d+) ?h(?:(?:ou)?rs?)?)? ?(?:(\d*\.?\d+)(?![\d.]) ?(?:m(?:in(?:ute)?s?)?)?)? ?(?:(\d+) ?s(?:ec(?:ond)?s?)?)?$/.exec(t); if (!t || !time) return null; return lasting(Number(time[1] ?? 0) * 3600 + Number(time[2] ?? 0) * 60 + Number(time[3] ?? 0));
}
/** How long someone has in a day, in minutes: the same, but "1:30" is hours and minutes there. */
export const dayOf = (said: string): number | null => { const t = said.trim(); return /^(0|0:00|none|nothing|rest)?$/i.test(t) ? 0 : (lengthOf(/^\d+:\d\d$/.test(t) ? `${t}:00` : t)?.secs ?? NaN) / 60 || null; };
/** The same in words, which `lengthOf` reads back. */
export function lengthSaid({ secs, metres }: Length): string {
  if (metres) return metres >= 1000 ? `${metres / 1000} km` : metres < 25 ? `${metres} metres` : `${metres} m`; if (!secs) return '';
  const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60; return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ');
}
/** The same as short as it can be, for a cell or over a bar: "1 h 5", "45 min". */
export const minutesShort = (n: number): string => minutesSaid(n).replace(/(h \d+) min$/, '$1');
export const minutesSaid = (n: number): string => lengthSaid({ secs: n * 60 }) || 'nothing';

/* ---- how hard ---- */
/** `top` is where it ends, and `at` what someone who only says the zone is given: both shares of threshold. */
export interface Zone { name: string; top: number; at: number }
export const ZONES: Zone[] = [{ name: 'Recovery', top: .55, at: .5 }, { name: 'Endurance', top: .75, at: .65 }, { name: 'Tempo', top: .9, at: .85 }, { name: 'Threshold', top: 1.05, at: 1 }, { name: 'VO₂ max', top: 1.2, at: 1.12 }, { name: 'Anaerobic', top: 1.5, at: 1.35 }, { name: 'Sprint', top: Infinity, at: 2 }];
/** Which one, from 1. */
export const zoneOf = (share: number, zones: Zone[] = ZONES): number => { const i = zones.findIndex((z) => share < z.top); return (i < 0 ? zones.length : i + 1); };
export const KINDS: Record<EditStep['kind'], string> = { warmup: 'Warm up', work: 'Hard', steady: 'Steady', rest: 'Easy', cooldown: 'Cool down', free: 'As you like' };
/** What a step is called on the page: "Hard, 10 min". */
export const called = (s: EditStep, said: (l: Length) => string = lengthSaid): string => [s.name || KINDS[s.kind], said(s)].filter(Boolean).join(', ');
