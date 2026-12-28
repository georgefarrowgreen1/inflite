// What an assistant may do without asking: add someone's own things, and change them without taking anything away. It decides
// what happens with nobody looking, so it knows what's allowed and nothing else: whatever it hasn't heard of waits for a yes.
import { z } from 'zod';
import { ItemPatch, Repeat, data as shapes, prefixOf, type Item } from './items.ts';
import type { Plan as PlanShape } from './routes.ts';
type Plan = z.infer<typeof PlanShape>; type Step = Plan['steps'][number]; type Bag = Record<string, unknown>;
type Own = 'event' | 'task' | 'document';

const MOST = 5;
/** What may be said of each when it's added. Its kind and how it repeats are settled then, so they're no part of a change. */
const PARTS: Record<Own, readonly string[]> = { event: ['zone', 'location', 'notes', 'repeat', 'alerts'], task: ['due', 'done', 'notes', 'repeat', 'alert'], document: ['kind', 'body', 'checks'] }, SETTLED = ['kind', 'repeat'];
const WHEN: Record<Own, readonly string[]> = { event: ['starts', 'ends', 'allDay', 'allDayUntil'], task: [], document: [] };
/** What every day of something that repeats is counted from: changed, it's how it repeats that changes. */
const COUNTED = ['starts', 'ends', 'allDay', 'allDayUntil', 'zone', 'due'];
/** The days a time may be on. Further off than these is a slip or a trick: it would take a thing off every day anyone looks at, or put it on all of them. */
const DATED = ['starts', 'ends', 'allDay', 'allDayUntil', 'due', 'done', 'alert'], FIRST = Date.parse('1900-01-01'), LAST = Date.parse('2200-01-01'), sane = (t: unknown) => { const at = Date.parse(String(t)); return at >= FIRST && at < LAST; };
/** What else a step may hold: what it's called on the page, which nothing is done by. */
const SAID = ['id', 'do', 'when', 'say', 'said'];
const Checks = z.array(z.strictObject({ id: z.string(), text: z.string(), done: z.boolean() })).refine((all) => new Set(all.map((c) => c.id)).size === all.length);

const isOwn = (t: unknown): t is Own => t === 'event' || t === 'task' || t === 'document';
const isPaper = (d: Bag) => d.kind === 'note' || d.kind === 'list';
/** What's really said in it: a key with nothing at all under it isn't there once it's sent. */
const said = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined), only = (o: object, ...keys: readonly string[]) => said(o).every(([k]) => keys.includes(k));
/** Letters nobody sees, or that are only a mark on another. */
const UNSEEN = '\\s\\p{C}\\p{M}\\p{Default_Ignorable_Code_Point}\\u2800\\ufffc\\u{1d159}', ALL_UNSEEN = new RegExp(`^[${UNSEEN}]*$`, 'u');
/** Nothing in it that anyone would see. */
const empty = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'string' && ALL_UNSEEN.test(v));
/** Whether it's what the contract takes there, with nothing more in it. `k` is one of PARTS, or of WHEN or a title. */
function fits(type: Own, k: string, v: unknown): boolean {
  const shape = k === 'title' || WHEN[type].includes(k) ? ItemPatch.shape[k as 'title'] : (shapes[type].shape as Record<string, z.ZodType>)[k];
  if (!shape?.safeParse(v).success || (DATED.includes(k) && !sane(v))) return false;
  if (k === 'repeat') { const { until } = v as { until?: string }; return Repeat.strict().safeParse(v).success && (until === undefined || sane(until)); } return k !== 'checks' || Checks.safeParse(v).success;
}

/* ---- words added at the end ---- */
/** Where the old words stop and the new begin. Without it “cake for 15” is made “cake for 150”. */
const ENDS = /[ \t\r\n]$/, BEGINS = /^[ \t\r\n]/;
/** And in a note, whose tags are tidied after: a space or a tag that begins a line, and then a word before anything's closed. A tag that closes what was never opened is taken out, and so is one with nothing in it, and what's after either would run on. */
const BLOCK = 'p|div|br|ul|ol|h[1-3]|blockquote|pre', NEW_LINE = new RegExp(`^(?:[ \\t\\r\\n]|<(?:${BLOCK})\\s*/?>)(?:[ \\t\\r\\n]|<(?:${BLOCK}|li|b|strong|i|em|u|s|code)\\s*/?>|<a href="[^"<>]*">)*(?:[^${UNSEEN}<>&]|&(?:amp|lt|gt|quot);)`, 'iu');
/** In a line of a list that's never closed, a new line is put on the end of the old one, so there it's only a space that keeps them apart. */
const inList = (html: string) => { let deep = 0; for (const [, end] of html.matchAll(/<(\/?)(?:li|ul|ol)\b/gi)) deep = end ? Math.max(0, deep - 1) : deep + 1; return deep > 0; };
/** Everything that was there is there still, whole and first. */
function kept(k: string, was: unknown, now: unknown): boolean {
  if (was === undefined || was === null) return true;
  if (typeof was === 'string' && typeof now === 'string') {
    if (!now.startsWith(was)) return false; const more = now.slice(was.length); if (!was || !more) return true; if (k === 'body') return NEW_LINE.test(more) && (BEGINS.test(more) || !inList(was));
    // (words with a tag begun in them are shown without it once something ends it)
    return (ENDS.test(was) || BEGINS.test(more)) && !(was.includes('<') && /[<>]/.test(more));
  }
  // (a tick is the same one only with the same words, and ticked or not as it was)
  const one = (v: unknown) => v && typeof v === 'object' ? JSON.stringify([(v as Bag).id, (v as Bag).text, (v as Bag).done]) : JSON.stringify(v);
  return Array.isArray(was) && Array.isArray(now) && was.every((x, i) => one(x) === one(now[i]));
}
const ADDED_TO = ['notes', 'body', 'checks', 'alerts'];

function adds(s: Step): boolean {
  const i = s.item as Bag | undefined; if (!i || !only(s, ...SAID, 'item') || !isOwn(i.type)) return false; const type = i.type, d = i.data;
  if (!only(i, 'type', 'id', 'title', 'space', 'sealed', 'links', 'data', ...WHEN[type]) || i.space !== 'me' || (i.sealed !== undefined && i.sealed !== false) || !empty(i.links ?? []) || !d || typeof d !== 'object' || !only(d, ...PARTS[type])) return false;
  return (type !== 'document' || isPaper(d as Bag)) && [...said(i).filter(([k]) => k === 'title' || WHEN[type].includes(k)), ...said(d)].every(([k, v]) => v !== null && fits(type, k, v));
}
/** Theirs, made here, and nobody else's in any way. */
function theirs(i: Item | undefined, id: string): i is Item & { type: Own } {
  if (!i || i.id !== id || i.deleted || !isOwn(i.type) || i.space !== 'me') return false;
  if (i.source !== 'inflite' || i.ref !== undefined || i.readonly || i.sealed) return false;
  const d = i.data as Bag; return empty(d.people) && ['poll', 'account', 'sealed', 'from', 'file', 'outside', 'asked'].every((k) => d[k] === undefined) && (i.type !== 'document' || isPaper(d));
}
/** Whether one part of a thing may be made this. */
function alters(was: Item & { type: Own }, k: string, v: unknown): boolean {
  const d = was.data as Bag, old = k === 'title' || WHEN[was.type].includes(k) ? (was as unknown as Bag)[k] : d[k];
  if (d.repeat && COUNTED.includes(k)) return false;
  if (empty(v) && !empty(old)) return false;
  if (v === null) return true;
  if (!fits(was.type, k, v)) return false;
  // (a day in place of a time loses the time. An event's are told apart in `changes`)
  if (k === 'due' && typeof old === 'string' && old.length > 10 && String(v).length <= 10) return false;
  // (somewhere else, core takes off the saved place it was at and the time to set off for it)
  if (k === 'location' && v !== old && (d.leave !== undefined || was.links.some((id) => id.startsWith(`${prefixOf('place')}_`)))) return false;
  return !ADDED_TO.includes(k) || kept(k, old, v);
}
function changes(s: Step, was: Item | undefined): boolean {
  const p = s.patch as Bag | undefined; if (!p || !s.target || !only(s, ...SAID, 'target', 'patch') || !theirs(was, s.target)) return false; const { type } = was, d = p.data ?? {};
  if (!only(p, 'version', 'title', 'space', 'data', ...WHEN[type]) || p.version !== was.version || (p.space !== undefined && p.space !== 'me')) return false;
  if (typeof d !== 'object' || !only(d, ...PARTS[type].filter((k) => !SETTLED.includes(k)))) return false;
  // (a day in place of a time, or a time in place of days, takes away the one it had; and a last day that's the first is none)
  if (type === 'event' && (was.starts !== undefined ? !empty(p.allDay) || !empty(p.allDayUntil) : !empty(p.starts) || !empty(p.ends))) return false;
  if (was.allDayUntil && typeof p.allDayUntil === 'string' && p.allDayUntil <= String(p.allDay ?? was.allDay)) return false;
  return [...said(p).filter(([k]) => k === 'title' || WHEN[type].includes(k)), ...said(d)].every(([k, v]) => alters(was, k, v));
}
/** Whether a plan may be done without asking. `was`: each target as it is now, read as the person. `mail`: whether whoever put it forward can read Mail. */
export function mine(p: Plan, was: Map<string, Item>, o: { mail: boolean }): boolean {
  const steps: (Step | null | undefined)[] | undefined = p?.steps; if (o.mail !== false || !Array.isArray(steps) || !steps.length || steps.length > MOST) return false;
  // (`was` is how a thing is before any of it, so a second change to one is to something that isn't known)
  const targets = steps.flatMap((s) => s?.target ?? []); if (new Set(targets).size !== targets.length) return false;
  return steps.every((s) => s?.do === 'create' ? adds(s) : s?.do === 'change' && changes(s, was.get(s.target ?? '')));
}
