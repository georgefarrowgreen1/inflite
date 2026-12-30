// What's read off a page, set out as the app's own pages are: nothing said twice, a day's plans as one list, and the ways to the month before and after
// beside its name. Everything that was there still is, and still does what it did.
import type { Act, Part, Row } from './paper.ts';

type Of<K extends Part['k']> = Extract<Part, { k: K }>;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase(), WHEN = /^(?:\d\d:\d\d|All day|Any time)$/, MOST = 3;

/** A time, and what's then. Null: it says or does more than a row can. */
function planned(p: Part): Row | null {
  if (p.k !== 'card' || p.parts.length !== 2 || p.href || p.press) return null; const [when, what] = p.parts as [Part, Part]; if (when.k !== 'say' || !WHEN.test(when.text) || what.k !== 'card' || what.href || what.press) return null;
  const [first, ...rest] = what.parts; if (first?.k !== 'acts' || first.acts.length !== 1) return null; const [act] = first.acts as [Act]; if (act.sure || act.acts || act.off || act.kind || !rest.every((r): r is Of<'say'> => r.k === 'say' && !r.runs && !r.tone)) return null;
  return { id: act.id, title: act.label, ...(rest.length ? { detail: rest.map((r) => (r as Of<'say'>).text).join('\n') } : {}), end: when.text, ...(act.glyph ? { glyph: act.glyph } : {}), ...(act.href ? { href: act.href } : { press: act.id }) };
}
/** `sheet`: what's open over a page, which has only what sets it off in its corner. */
export function tidied<T extends { title: string; parts: Part[]; acts: Act[] }>(r: T, sheet = false): T {
  const parts = [...r.parts], corner = [...r.acts];
  // (its name's over it already)
  const named = parts[0]; if (named?.k === 'head' && same(named.text, r.title) && !named.href && !named.press) { if (named.acts?.length && (sheet || corner.length + named.acts.length > MOST)) parts[0] = { id: named.id, k: 'acts', acts: named.acts }; else { corner.push(...named.acts ?? []); parts.shift(); if (named.says) parts.unshift({ id: `say:${named.says}`, k: 'say', text: named.says, quiet: true }); } }
  // (what else can be done with it all, which is a glyph in the corner)
  if (!sheet && corner.length < MOST) { const at = parts.slice(0, 3).findIndex((p) => p.k === 'acts' && p.acts.length > 1 && p.acts[0]!.glyph === 'more'); if (at >= 0) { const [more, ...rest] = (parts[at] as Of<'acts'>).acts as [Act, ...Act[]]; corner.push(more); parts[at] = { ...parts[at] as Of<'acts'>, acts: rest }; } }
  const out: Part[] = []; for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!, next = parts[i + 1], then = parts[i + 2], one = (x: Part | undefined, glyph: string) => x?.k === 'acts' && x.acts.length === 1 && x.acts[0]!.glyph === glyph ? x.acts[0]! : null, back = one(p, 'back'), on = one(then, 'next');
    if (back && on && next?.k === 'head' && !next.acts) { out.push({ ...next, acts: [{ ...back, small: true }, { ...on, small: true }] }); i += 2; continue; }
    const row = planned(p), last = out.at(-1); if (!row) out.push(p); else if (last?.k === 'list' && last.id === 'plans' + (last.rows[0]?.id ?? '')) last.rows.push(row); else out.push({ id: `plans${row.id}`, k: 'list', rows: [row] });
  }
  return { ...r, parts: out, acts: corner };
}
/** What an empty page is about, by its name and then by where it is: its one glyph. */
const SIGNS: [RegExp, string][] = [[/connection|answering|checked|look at itself|worked out/i, 'link'], [/heart/i, 'heart'], [/mailbox|email|write from/i, 'mail'], [/device|notification/i, 'bell'], [/bin’s/i, 'bin'], [/sealed|opened/i, 'lock'], [/route|outing/i, 'route'], [/power|pace|FTP|workout|record|race|training/i, 'fitness'], [/payment|account|dividend|investment|subscription|paid|price|due/i, 'money'], [/people|nobody|guest|space/i, 'people'], [/conversation|said/i, 'chat'], [/event|nothing’s on/i, 'calendar'], [/address|here any more/i, 'search']];
const PLACES: [RegExp, string][] = [[/^\/fitness\/(?:heart|health)/, 'heart'], [/^\/fitness\/routes/, 'route'], [/^\/(?:fitness|season|astra)/, 'fitness'], [/^\/money/, 'money'], [/^\/mail/, 'mail'], [/^\/(?:people|spaces|person)/, 'people'], [/^\/(?:chat|ask)/, 'chat'], [/^\/(?:day|week|month|calendar)/, 'calendar'], [/^\/weather/, 'cloud'], [/^\/bin/, 'bin'], [/^\/trip/, 'trip'], [/^\/library/, 'folder'], [/^\/search/, 'search'], [/^\/settings/, 'gear']];
export const signOf = (title: string, path: string): string => (SIGNS.find(([r]) => r.test(title)) ?? PLACES.find(([r]) => r.test(path)))?.[1] ?? 'note';
export const signed = (parts: Part[], path: string): Part[] => parts.map((p) => p.k === 'none' ? { ...p, glyph: p.glyph ?? signOf(p.title, path) } : p);
