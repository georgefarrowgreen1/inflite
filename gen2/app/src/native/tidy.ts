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
/** What stands out from the page it's on: a line about it, or something to heed first. */
export const NOTES = '.i-banner, .i-reach-heed';
/** One of those. Something to heed is a warning, whatever it says. */
export const noted = (e: Pick<Element, 'matches' | 'getAttribute'>, text: string, acts: Act[]): Omit<Of<'note'>, 'id'> => ({ k: 'note', text, ...(e.getAttribute('data-tone') === 'bad' || e.matches('.i-reach-heed') ? { bad: true } : {}), ...(acts.length ? { acts } : {}) });
/** What a small button's called on its own row, which says what it's for already: "Undo: Added “Swim”" is "Undo" there. */
const short = (a: Act, title: string): Act => { const end = [`: ${title}`, ` “${title}”`].find((e) => a.label.length > e.length && a.label.endsWith(e)); return end && !a.small ? { ...a, label: a.label.slice(0, -end.length) } : a; };
const rowed = (r: Row): Row => { const { glyph, ...rest } = r, had = glyph === 'next' ? rest : r; return had.acts ? { ...had, acts: had.acts.map((a) => short(a, r.title)) } : had; };
const listed = (p: Part): Part => p.k === 'list' ? { ...p, rows: p.rows.map(rowed) } : p.k === 'card' || p.k === 'fold' ? { ...p, parts: p.parts.map(listed) } : p;
const DAY = /^([A-Z][a-z]{2}) (\d\d?)$/, SUM = /^([+−-]?(?:[A-Z]{0,2}[£$€¥]|[A-Z]{3}\s?)[\d.,]*\d)\s*((?:a|every|each)\s.+)?$/;
/** Something to pay or that's coming, as Money has it: its day, its name (a button), when that is, how much, and what can be done. Null: it isn't one. */
function due(parts: Part[], at: number): { row: Row; n: number } | null {
  let i = at; const day = parts[i]?.k === 'say' ? DAY.exec((parts[i] as Of<'say'>).text) : null; if (day) i++; const name = parts[i++]; if (name?.k !== 'acts' || name.acts.length !== 1) return null; const [act] = name.acts as [Act]; if (act.sure || act.acts || act.off || act.kind || act.small || act.on !== undefined) return null;
  let p = parts[i]; const when = p?.k === 'say' && p.quiet ? (i++, p.text) : ''; p = parts[i++]; const sum = p?.k === 'say' && !p.quiet && !p.tone ? SUM.exec(p.text) : null; if (!sum || !(day || /^No day on it\b/.test(when))) return null;
  const next = parts[i], more = next?.k === 'acts' && next.acts.every((a) => a.label.endsWith(`: ${act.label}`)) ? (i++, next.acts) : [], detail = [day ? `${day[2]} ${day[1]}` : '', when].filter(Boolean).join('. '), late = /^\d+ days? late\b/.test(when);
  return { n: i - at, row: { id: act.id, title: act.label, ...(detail ? { detail } : {}), end: [sum[1], sum[2]].filter(Boolean).join(' '), ...(late ? { tone: 'late' as const } : {}), ...(act.glyph ? { glyph: act.glyph } : {}), ...(act.href ? { href: act.href } : { press: act.id }), ...(more.length ? { acts: more } : {}) } };
}
/** `sheet`: what's open over a page, which has only what sets it off in its corner. */
export function tidied<T extends { title: string; parts: Part[]; acts: Act[] }>(r: T, sheet = false): T {
  const parts = [...r.parts], corner = [...r.acts];
  // (its name's over it already)
  const named = parts[0]; if (named?.k === 'say' && same(named.text, r.title) && !named.runs?.some((x) => x.href)) parts.shift(); else if (named?.k === 'head' && same(named.text, r.title) && !named.href && !named.press) { if (named.acts?.length && (sheet || corner.length + named.acts.length > MOST)) parts[0] = { id: named.id, k: 'acts', acts: named.acts }; else { corner.push(...named.acts ?? []); parts.shift(); if (named.says) parts.unshift({ id: `say:${named.says}`, k: 'say', text: named.says, quiet: true }); } }
  // (what else can be done with it all, which is a glyph in the corner)
  if (!sheet && corner.length < MOST) { const at = parts.slice(0, 3).findIndex((p) => p.k === 'acts' && p.acts.length > 1 && p.acts[0]!.glyph === 'more'); if (at >= 0) { const [more, ...rest] = (parts[at] as Of<'acts'>).acts as [Act, ...Act[]]; corner.push(more); parts[at] = { ...parts[at] as Of<'acts'>, acts: rest }; } }
  const out: Part[] = []; for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!, next = parts[i + 1], then = parts[i + 2], one = (x: Part | undefined, glyph: string) => x?.k === 'acts' && x.acts.length === 1 && x.acts[0]!.glyph === glyph ? x.acts[0]! : null, back = one(p, 'back'), on = one(then, 'next');
    if (back && on && next?.k === 'head' && !next.acts) { out.push({ ...next, acts: [{ ...back, small: true }, { ...on, small: true }] }); i += 2; continue; }
    const bill = due(parts, i), prev = out.at(-1); if (bill) { const row = rowed(bill.row); if (prev?.k === 'list' && prev.id.startsWith('dues')) prev.rows.push(row); else out.push({ id: `dues${row.id}`, k: 'list', rows: [row] }); i += bill.n - 1; continue; }
    const row = planned(p), last = out.at(-1); if (!row) out.push(p); else if (last?.k === 'list' && last.id === 'plans' + (last.rows[0]?.id ?? '')) last.rows.push(row); else out.push({ id: `plans${row.id}`, k: 'list', rows: [row] });
  }
  return { ...r, parts: out.map(listed), acts: corner };
}
/** What an empty page is about, by its name and then by where it is: its one glyph. */
const SIGNS: [RegExp, string][] = [[/connection|answering|checked|look at itself|worked out/i, 'link'], [/heart/i, 'heart'], [/mailbox|email|write from/i, 'mail'], [/device|notification/i, 'bell'], [/bin’s/i, 'bin'], [/sealed|opened/i, 'lock'], [/route|outing/i, 'route'], [/power|pace|FTP|workout|record|race|training/i, 'fitness'], [/payment|account|dividend|investment|subscription|paid|price|due/i, 'money'], [/people|nobody|guest|space/i, 'people'], [/conversation|said/i, 'chat'], [/event|nothing’s on/i, 'calendar'], [/address|here any more/i, 'search']];
const PLACES: [RegExp, string][] = [[/^\/fitness\/(?:heart|health)/, 'heart'], [/^\/fitness\/routes/, 'route'], [/^\/(?:fitness|season|astra)/, 'fitness'], [/^\/money/, 'money'], [/^\/mail/, 'mail'], [/^\/(?:people|spaces|person)/, 'people'], [/^\/(?:chat|ask)/, 'chat'], [/^\/(?:day|week|month|calendar)/, 'calendar'], [/^\/weather/, 'cloud'], [/^\/bin/, 'bin'], [/^\/trip/, 'trip'], [/^\/library/, 'folder'], [/^\/search/, 'search'], [/^\/settings/, 'gear']];
export const signOf = (title: string, path: string): string => (SIGNS.find(([r]) => r.test(title)) ?? PLACES.find(([r]) => r.test(path)))?.[1] ?? 'note';
export const signed = (parts: Part[], path: string): Part[] => { let under = ''; return parts.map((p) => { if (p.k === 'head') under = p.text; return p.k === 'none' ? { ...p, glyph: p.glyph ?? signOf(p.title, path) } : p.k === 'list' && path.startsWith('/settings') ? tiled(p, under) : p; }); };
/** What a setting's about, by its name, or by what it's under. */
const ABOUT: [RegExp, string][] = [[/^(?:Mail|Email|.+@.+\..+)$/, 'mail'], [/^Notifications\b/, 'bell'], [/^Morning summary$/, 'sunrise'], [/^Weather$/, 'cloud'], [/^Rain and warnings$/, 'rain'], [/^Money$/, 'money'], [/^Amounts in notifications$/, 'eye'], [/^Training$/, 'fitness'], [/^Things you share$/, 'people'], [/^Quiet hours$/, 'moon'], [/^Add another address$/, 'plus'], [/^Signature$/, 'edit'], [/^Senders you’ve sorted$/, 'people'], [/^What InFlite takes from mail$/, 'calendar'], [/^Who can use Mail$/, 'lock'],
  [/^Your numbers$/, 'gauge'], [/^Where it comes from$/, 'link'], [/^Bikes and shoes$/, 'bike'], [/^Units$/, 'route'], [/^Ask how I feel$/, 'heart'], [/^Say it aloud$/, 'sound'], [/^Record$/, 'record'], [/^Apple Health$/, 'heart'], [/^Sessions on Apple Watch$/, 'fitness'], [/^(?:Version|Pages drawn by this iPhone)$/, 'computer'], [/^Speed$/, 'gauge'], [/^Offer things itself$/, 'sun'], [/^Use what Ask remembers$/, 'lock'], [/^Try Ask out$/, 'chat']];
const UNDER: Record<string, string> = { Assistants: 'chat', Tokens: 'key', Connections: 'link', Keys: 'key' };
/** Each setting on a card with its own tile, as the app's own pages have them: all of them or none, so that their names line up. */
function tiled(p: Of<'list'>, under: string): Part {
  const all = p.rows.map((r) => r.glyph ?? (Object.hasOwn(UNDER, under) ? UNDER[under] : under === 'Devices' ? /phone/i.test(r.title) ? 'computer' : undefined : ABOUT.find(([is]) => is.test(r.title))?.[1])); return all.every((g) => g) && !p.rows.some((r) => r.face || r.pic || r.tick) ? { ...p, rows: p.rows.map((r, i) => ({ ...r, glyph: all[i]! })) } : p;
}
/** Somewhere in InFlite that's a page, and not what's given to a program (`/v2/…`), which is only pressed. */
export const inside = (e: Element): string | undefined => { const to = e.getAttribute('href'); return e.localName === 'a' && to?.startsWith('/') && !/^\/(\/|v\d+\/)/.test(to) && !e.hasAttribute('download') && (e.getAttribute('target') ?? '_self') === '_self' ? to : undefined; };
