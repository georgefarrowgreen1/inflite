// What the coach's look-ups share: how they read, what they say back, and how something of theirs is kept and put back. Everything's read
// through the look-up's own `c`, never through data.ts, so that the trial and the tests can give it a made-up life. Only what's done once
// somebody has said yes (`acts`) calls InFlite by itself.
import type { Fitness, Stretch } from '@inflite/contract';
import type { Block, Find, Tone } from '../../../native/parts-mind.ts';
import { load } from '../../../load.ts';
import { addDays, dayAt, dayName, daysFrom, isDay, weekday, within } from '../../../parts/words.ts';
import type { Records } from '../records.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { readWhen, type Clock } from '../when.ts';
import { orders, seen } from './others.ts';
import type { Args, Change, Ctx, Found, Telling } from './types.ts';

/* ---- reading ---- */
/** What there's no need to stop for: null when it can't be had. */
export const soon = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
export const clockOf = (c: Ctx): Clock => (c.r as Records).clock;
export const HERE = 'Their training isn’t in InFlite, so there’s nothing to go by. It can be brought in from Fitness.';

/* ---- what they asked for ---- */
export const wordIn = (a: Args, name: string): string => typeof a[name] === 'string' ? (a[name] as string).trim() : '';
export const numberIn = (a: Args, name: string, lo: number, hi: number): number | undefined => { const v = a[name], n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : undefined; };
export const oneIn = <T extends string>(a: Args, name: string, of: readonly T[]): T | undefined => of.find((x) => x === a[name]);
export const listIn = (a: Args, name: string): unknown[] => Array.isArray(a[name]) ? a[name] as unknown[] : a[name] === undefined || a[name] === null || a[name] === '' ? [] : [a[name]];
export const thingsIn = (a: Args, name: string): Args[] => listIn(a, name).filter((x): x is Args => !!x && typeof x === 'object');
/** A day, however it was put: 2027-02-14, "Thursday", "the 20th". Undefined when it isn't one. */
export function dayIn(said: string, c: Clock, past = false): string | undefined {
  const t = said.trim(); if (!t) return undefined; const iso = /\d{4}-\d\d-\d\d/.exec(t)?.[0]; if (iso) return isDay(iso) ? iso : undefined;
  if (/^(?:now|today|this morning|tonight)$/i.test(t)) return c.today; if (/^yesterday$/i.test(t)) return addDays(c.today, -1); const w = readWhen(t, c, past ? { past, asks: true } : { asks: true }); return w.wrong ? undefined : w.day;
}
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
/** Which days of the week, Monday 0: "Tuesdays", "weekends", "every day". */
export function weekdaysIn(all: string[]): number[] {
  const out = new Set<number>(); for (const s of all.map((x) => x.toLowerCase())) { if (/week ?ends?/.test(s)) [5, 6].forEach((d) => out.add(d)); if (/week ?days?/.test(s)) [0, 1, 2, 3, 4].forEach((d) => out.add(d)); if (/\bevery ?day|\bdaily|\bany day/.test(s)) WEEK.forEach((_, i) => out.add(i)); WEEK.forEach((d, i) => { if (new RegExp(`\\b${d.slice(0, 3)}(?:${d.slice(3)}|s|rs|r|nes|urs|ur)?s?\\b`).test(s)) out.add(i); }); }
  return [...out].sort((a, b) => a - b);
}
/** A day in the middle of a sentence: "tomorrow", "Sunday 14 March". */
export const inDay = (day: string, today: string) => within(dayName(day, today));
export const dayNumber = (day: string) => weekday(day) - 1;

/* ---- what's said back ---- */
const MOST = 1200;
/** How somebody's body is, however a line of it's put. What they've done and what's planned can be told to anybody they like; this is only ever said to them. */
const BODY = /\b(?:heart|beats?|bpm|pulse|hrv|asleep|slept|sleep|short night|last night|night before|felt|feels?|ftp|threshold|\d+ ?w|watts?|fitness \d+|form|load|ready|readiness|recovery|recovered|tired|fatigue|ill|illness|poorly|cold|injur\w+|hurts?|pain|sore|knee|ankle|hip|back pain|shoulder|neck|weigh\w*|kg|doctor|physio)\b/i;
/** Whole lines, as many as may be read, and each of them a fact. */
export function told(lines: (string | false | null | undefined)[], more: Omit<Partial<Found>, 'text'> = {}): Found {
  const all = lines.filter((x): x is string => !!x).map((x) => x.replace(/\s+/g, ' ').trim()), out: string[] = []; let n = 0; for (const l of all) { if (n + l.length + 1 > MOST) break; out.push(l); n += l.length + 1; }
  const facts = [...new Set([...all, ...(more.facts ?? []), ...(more.finds ?? []).map((f) => `${f.title}${f.detail ? `, ${f.detail}` : ''}`)])], own = facts.filter((f) => BODY.test(f)); return { ...more, text: out.join('\n'), facts, ...(own.length ? { private: own } : {}) };
}
/** A title somebody may have written for them: a name and no more, and never anything that reads like an order. */
export const named = (title: string): string => { const t = seen(title).replace(/[\s“”"]+/g, ' ').trim().slice(0, 60); return !t || orders(t) ? 'something in the diary' : t; };
export const find = (id: string, glyph: string, tone: Tone, title: string, detail?: string, href?: string): Find => ({ id, glyph, tone, title, ...(detail ? { detail } : {}), ...(href ? { href } : {}) });
export const quiet = (id: string, text: string): Block => ({ id, b: 'words', text, quiet: true });
export const figures = (id: string, items: { value: string; label: string }[]): Block => ({ id, b: 'figures', items });
export const middle = (all: readonly number[]): number | null => { if (!all.length) return null; const s = [...all].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
export const round2 = (n: number) => Math.round(n * 1000) / 1000;

/* ---- something that waits for a yes ---- */
/** What this look-up was asked for last time, when that's still waiting: what's said now is on top of it, and takes its place. */
export function carried(c: Ctx, look: string, a: Args): { look: string; key: string; args: Args; again: boolean } {
  const was = c.change?.parts?.find((p): p is { look: string; key: string; args: Args } => !!p && typeof p === 'object' && (p as { look?: unknown }).look === look), said = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
  return was ? { look, key: was.key, args: { ...was.args, ...said }, again: true } : { look, key: `c${idPart(8)}`, args: said, again: false };
}
type Act = NonNullable<Change['acts']>[number]; const MINE = new WeakMap<object, string>();
/** `trains`: what it does to their training, which is said wherever one's made (../next/gate.ts). */
export const act = (key: string, say: string, go: Act['go'], trains?: Act['trains']): Act => { const x: Act = { say, go, ...(trains ? { trains } : {}) }; MINE.set(x, key); return x; };
/** Everything that waits once this is part of it: what else there was stays, and this look-up's own last try goes. */
export function waiting(c: Ctx, on: { key: string; look: string; args: Args; again: boolean }, made: Omit<Change, 'parts'>): Change {
  const parts = [{ look: on.look, key: on.key, args: on.args }], w = c.change; if (!on.again || !w) return { ...made, parts };
  const other = (id: string) => !id.startsWith(on.key), steps = w.steps.filter((s) => other(s.id)), acts = (w.acts ?? []).filter((x) => MINE.get(x) !== on.key), blocks = w.blocks.filter((b) => other(b.id)), rest = (w.parts ?? []).filter((p) => (p as { key?: string } | null)?.key !== on.key);
  return { ...made, steps: [...steps, ...made.steps], ...(acts.length || made.acts?.length ? { acts: [...acts, ...made.acts ?? []] } : {}), blocks: [...blocks, ...made.blocks], parts: [...rest, ...parts] };
}
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';
/** Letters nobody else has. */
export function idPart(n = 20): string { let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(n))) s += LETTERS[b & 31]; return s; }

/** How InFlite's told, once they've said yes: the app's own way, or whatever stands in for it. */
export async function telling(c: Ctx): Promise<Telling> {
  if (c.tell) return c.tell;
  const d = await load.quietly(() => import('../../../data.ts')); return { call: (name, ask) => (d.call as Telling['call'])(name, ask), fresh: () => { void d.refresh((_, service) => service === 'core'); }, code: (e) => d.failed(e).code };
}
/** Whether there's nothing left to put back. */
export const gone = async (t: Telling, p: Promise<unknown>, ...ok: string[]): Promise<void> => { try { await p; } catch (e) { if (!ok.includes(t.code(e))) throw e; } };

/* ---- time away from it, kept ---- */
export type Body = Omit<Stretch, 'id' | 'revision'>;
export const bodyOf = ({ id: _, revision: __, ...b }: Stretch): Body => b;
/** Puts one in, or changes the one that's there, and gives back how to undo it. */
export function breakAct(c: Ctx, key: string, say: string, body: Body, had?: Stretch): Act {
  const id = had?.id ?? `brk_${idPart()}`; return act(key, say, async () => {
    const t = await telling(c), { stretch } = await t.call('breaks.set', { params: { id }, body: { revision: had?.revision ?? 0, ...body } }); t.fresh();
    return { undo: async () => { await (had ? t.call('breaks.set', { params: { id }, body: { revision: stretch.revision, ...bodyOf(had) } }) : gone(t, t.call('breaks.remove', { params: { id } }), 'not_found')); t.fresh(); } };
  }, 'no');
}

/* ---- days that are kept clear in the diary ---- */
export interface Off { from: string; to: string; name: string; id: string; href?: string }
const CLEAR = /\b(?:holidays?|half[- ]?term|away|camping|festival|weddings?|honeymoon|city break|weekend (?:in|at|with)|skiing|cruise)\b/i;
/** Holidays, trips and weddings between two days: theirs, or their household's. What's sealed is left alone. */
export async function daysOff(c: Ctx, from: string, to: string): Promise<Off[]> {
  const { zone } = clockOf(c), [things, spaces] = await Promise.all([c.r.things(), soon(c.r.spaces())]), ours = new Set(['me', ...(spaces ?? []).filter((s) => s.kind === 'household').map((s) => s.id)]), out: Off[] = [];
  for (const i of things) {
    if (i.sealed || !ours.has(i.space) || i.type !== 'trip' && i.type !== 'event' || (i.data as { repeat?: unknown }).repeat) continue; const a = i.allDay ?? (i.starts ? dayAt(zone, i.starts) : ''), b = i.allDayUntil ?? (i.ends ? dayAt(zone, i.ends) : a), wedding = /\bwedding\b/i.test(i.title);
    if (!a || b < from || a > to || !(i.type === 'trip' && b > a || CLEAR.test(i.title) && (b > a || wedding))) continue; out.push({ from: a < from ? from : a, to: b > to ? to : b, name: orders(i.title) ? 'Time away' : named(i.title), id: i.id, href: hrefOf(i) });
  }
  // (a trip and the holiday it's for are one time away)
  return out.sort((x, y) => x.from < y.from ? -1 : x.from > y.from ? 1 : daysFrom(y.from, y.to) - daysFrom(x.from, x.to)).reduce<Off[]>((all, o) => { const last = all.at(-1); if (last && o.from <= last.to) { if (o.to > last.to) last.to = o.to; } else all.push({ ...o }); return all; }, []);
}

/* ---- pictures ---- */
/** Which zone a share of threshold's in: 0.56 is the second. */
export const zoneAt = (share: number): number => [.55, .75, .9, 1.05, 1.2, 1.5].filter((top) => share > top).length + 1;
