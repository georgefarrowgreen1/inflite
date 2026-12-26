// What an assistant may do without asking: add someone's own things, and change them without taking anything away. It decides
// what happens with nobody looking, so it knows what's allowed and nothing else: whatever it hasn't heard of waits for a yes.
import { z } from 'zod';
import { ItemPatch, Repeat, data as shapes, type Item } from './items.ts';
import type { Plan as PlanShape } from './routes.ts';
type Plan = z.infer<typeof PlanShape>; type Step = Plan['steps'][number]; type Bag = Record<string, unknown>;
type Own = 'event' | 'task' | 'document';

const MOST = 5;
/** What may be said of each when it's added. Its kind and how it repeats are settled then, so they're no part of a change. */
const PARTS: Record<Own, readonly string[]> = { event: ['zone', 'location', 'notes', 'repeat', 'alerts'], task: ['due', 'done', 'notes', 'repeat', 'alert'], document: ['kind', 'body', 'checks'] }, SETTLED = ['kind', 'repeat'];
const WHEN: Record<Own, readonly string[]> = { event: ['starts', 'ends', 'allDay', 'allDayUntil'], task: [], document: [] };
/** What every day of something that repeats is counted from: changed, it's how it repeats that changes. */
const COUNTED = ['starts', 'allDay', 'zone', 'due'];
/** What else a step may hold: what it's called on the page, which nothing is done by. */
const SAID = ['id', 'do', 'when', 'say', 'said'];
const Checks = z.array(z.strictObject({ id: z.string(), text: z.string(), done: z.boolean() })).refine((all) => new Set(all.map((c) => c.id)).size === all.length);

const isOwn = (t: unknown): t is Own => t === 'event' || t === 'task' || t === 'document';
const isPaper = (d: Bag) => d.kind === 'note' || d.kind === 'list';
/** What's really said in it: a key with nothing at all under it isn't there once it's sent. */
const said = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined), only = (o: object, ...keys: readonly string[]) => said(o).every(([k]) => keys.includes(k));
/** Nothing in it that anyone would see. */
const empty = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !v.replace(/[\s\p{C}\p{Default_Ignorable_Code_Point}\u2800]/gu, ''));
/** Whether it's what the contract takes there, with nothing more in it. `k` is one of PARTS, or of WHEN or a title. */
function fits(type: Own, k: string, v: unknown): boolean {
  const shape = k === 'checks' ? Checks : k === 'repeat' ? Repeat.strict() : k === 'title' || WHEN[type].includes(k) ? ItemPatch.shape[k as 'title'] : (shapes[type].shape as Record<string, z.ZodType>)[k];
  return !!shape?.safeParse(v).success;
}

/* ---- words added at the end ---- */
const SPACE = '[ \\t\\r\\n]', BLOCK = '<\\/?(?:p|div|br|hr|ul|ol|li|h[1-3]|blockquote|pre)(?:\\s[^<>]*|\\/)?>';
/** Where the old words stop and the new begin: a space, or in a note a new line too. Without one, “cake for 15” is made “cake for 150”. */
const APART = { words: [new RegExp(`${SPACE}$`), new RegExp(`^${SPACE}`)], html: [new RegExp(`(?:${SPACE}|${BLOCK})$`, 'i'), new RegExp(`^(?:${SPACE}|${BLOCK})`, 'i')] } as const;
/** Everything that was there is there still, whole and first. */
function kept(k: string, was: unknown, now: unknown): boolean {
  if (was === undefined || was === null) return true;
  if (typeof was === 'string' && typeof now === 'string') { const more = now.slice(was.length), [end, start] = APART[k === 'body' ? 'html' : 'words']; return now.startsWith(was) && (!was || !more || end.test(was) || start.test(more)); }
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
  if (!i || i.id !== id || i.deleted || !isOwn(i.type) || i.space !== 'me' || i.source !== 'inflite' || i.ref !== undefined || i.readonly || i.sealed) return false; const d = i.data as Bag;
  return empty(d.people) && ['poll', 'account', 'sealed', 'from', 'file', 'outside'].every((k) => d[k] === undefined) && (i.type !== 'document' || isPaper(d));
}
function changes(s: Step, was: Item | undefined): boolean {
  const p = s.patch as Bag | undefined; if (!p || !s.target || !only(s, ...SAID, 'target', 'patch') || !theirs(was, s.target)) return false; const { type } = was, old: Bag = { ...was.data, ...was }, d = p.data ?? {};
  if (!only(p, 'version', 'title', 'space', 'data', ...WHEN[type]) || p.version !== was.version || (p.space !== undefined && p.space !== 'me') || typeof d !== 'object' || !only(d, ...PARTS[type].filter((k) => !SETTLED.includes(k)))) return false;
  // (a day in place of a time, or a time in place of days, takes away the one it had; and a last day that's the first is none)
  if (type === 'event' && (was.starts !== undefined ? !empty(p.allDay) || !empty(p.allDayUntil) : !empty(p.starts) || !empty(p.ends))) return false;
  if (was.allDayUntil && typeof p.allDayUntil === 'string' && p.allDayUntil <= String(p.allDay ?? was.allDay)) return false;
  return [...said(p).filter(([k]) => k === 'title' || WHEN[type].includes(k)), ...said(d)].every(([k, v]) => {
    if ((was.data as Bag).repeat && COUNTED.includes(k)) return false; if (empty(v) && !empty(old[k])) return false;
    return v === null || (fits(type, k, v) && (!ADDED_TO.includes(k) || kept(k, old[k], v)));
  });
}
/** Whether a plan may be done without asking. `was`: each target as it is now, read as the person. `mail`: whether whoever put it forward can read Mail. */
export function mine(p: Plan, was: Map<string, Item>, o: { mail: boolean }): boolean {
  if (o.mail !== false || !p.steps.length || p.steps.length > MOST) return false;
  // (`was` is how a thing is before any of it, so a second change to one is to something that isn't known)
  const targets = p.steps.flatMap((s) => s.target ?? []); if (new Set(targets).size !== targets.length) return false;
  return p.steps.every((s) => s.do === 'create' ? adds(s) : s.do === 'change' && changes(s, was.get(s.target ?? '')));
}
