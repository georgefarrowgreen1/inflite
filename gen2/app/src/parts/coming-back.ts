// Words and small workings for coming back in, for a key that's been put aside, and for what a tool has done. Pure.
import type { AnswerOf } from '@inflite/contract';
import { usedSaid, type Way } from './getting-in.ts';
import { DAY, dateName, dayAt, listOf } from './words.ts';

/* ---- a link, or a code ---- */
/** The two parts of a link that lets someone in, or stops one: which it is, and what makes it work. Null when it isn't whole. */
export function backParts(s: string): { id: string; code: string } | null { const m = /^([\w-]{1,80})\.([\w-]{6,200})$/.exec(s.trim().split('#').at(-1)!); return m && { id: m[1]!, code: m[2]! }; }
/** The six digits in what was typed or pasted. */
export function sixIn(s: string): string | null { const all = s.normalize('NFKC').replace(/(?<=\d)[\s-]+(?=\d)/g, '').match(/\d+/g); return all?.length === 1 && all[0]!.length === 6 ? all[0]! : null; }

/* ---- an address ---- */
/** Whether it could be one: something, an @, and something with a dot in it. */
export const wholeAddress = (s: string): boolean => /^\S+@\S+\.\S+$/.test(s.trim());
/** What's said under one that couldn't be, once they've gone on from it. Nothing when nothing's been typed: that needs no telling. */
export const addressSaid = (s: string, left: boolean): string | undefined => left && s.trim() && !wholeAddress(s) ? 'That doesn’t look like a whole email address.' : undefined;

/* ---- a key that's been put aside ---- */
/** How long InFlite keeps it. */
const KEPT = 30 * DAY;
/** The one they asked for here, while it's held or can be done. Somebody else's is never taken for it: with more than one it's the last, so nobody's told a time that's too soon. */
export const askedHere = (came: { made?: boolean; asked?: boolean } | null, held: AnswerOf<'access.list'>['held']) => came?.asked ? held?.filter((h) => h.how === 'key').sort((a, b) => Date.parse(b.from) - Date.parse(a.from))[0] : undefined;
type Olds = AnswerOf<'keys.earlier'>; const canBy = (e: NonNullable<Olds['earlier']>, ...kinds: string[]) => e.wraps.some((w) => kinds.includes(w.kind) && !w.left);
/** The earlier key to speak of: the first that something of theirs could still open. (When someone else started again and has been put out since, theirs is
 *  kept too, and is no use to anybody.) */
export const toOpen = (all: Olds | null | undefined) => all?.earlier ? [all.earlier, ...(all.others ?? [])].find((e) => canBy(e, 'recovery', 'passkey')) : undefined;
/** What could open any of them. */
export const openedBy = (all: Olds | null | undefined, kind: 'recovery' | 'passkey'): boolean => !!all?.earlier && [all.earlier, ...(all.others ?? [])].some((e) => canBy(e, kind));
/** The day it goes, and the day someone started again. */
export function earlierDays(until: string, now: number, zone: string): { until: string; began: string } { const today = dayAt(zone, now), on = (at: number) => dateName(dayAt(zone, at), today); return { until: on(Date.parse(until)), began: on(Date.parse(until) - KEPT) }; }
/** The day the present one would go, if they started again now. */
export const newKeyUntil = (now: number, zone: string) => dateName(dayAt(zone, now + KEPT), dayAt(zone, now));

/* ---- what a tool has done ---- */
const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Under its name: "Read your day at 14:05". Which of several was the last isn't known, so then only the last time is said of them all. */
export function didSaid(w: Pick<Way, 'used' | 'created' | 'here' | 'lately'>, now: number, zone: string): string {
  if (!w.used) return 'Not used yet'; const when = usedSaid({ ...w, here: false }, now, zone).replace(/^Used /, ''), all = w.lately?.map((x) => small(x.say)) ?? []; if (!all.length) return `Used ${when}`;
  return big(all.length === 1 ? `${all[0]} ${when}` : `${all.length > 2 ? `${all[0]}, ${all[1]} and more` : listOf(all)}, ${when === 'just now' ? '' : 'last '}${when}`);
}
/** "Read your day 12 times, searched 3 times": the last thirty days. */
export const latelySaid = (lately: Way['lately']): string => big((lately ?? []).map((x) => `${small(x.say)} ${x.n === 1 ? 'once' : x.n === 2 ? 'twice' : `${x.n.toLocaleString('en-GB')} times`}`).join(', '));
/** For an app that was let in at the address InFlite had first, which has gone. (One from before that was noted could only have been let in there.) */
export function movedSaid(w: Pick<Way, 'kind' | 'site'>, host: string): string | null {
  if (w.kind !== 'app' || !/(^|\.)inflite\.ai$/.test(host) || /^2(-next)?\./.test(host)) return null; let at = ''; try { at = new URL(w.site ?? '').host; } catch { /* it wasn't noted */ }
  return at && at !== '2.inflite.ai' ? null : 'Connected at InFlite’s earlier address, which has gone, so it can’t reach you any more. Connect it again at inflite.ai/mcp, then end this one.';
}
