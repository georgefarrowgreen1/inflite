// One file, for the app to draw: a sheet of paper with what's in it, and under that what it goes with, where it's kept and who can see it (../screens/item.tsx, ../screens/item/file.tsx). Pure.
import type { Brief } from '@inflite/contract';
import type { Fact } from '../parts/facts.ts'; import { lineOf } from '../parts/find.ts'; import { glyphOf, hrefOf, kindName, type Entry } from '../parts/kinds.ts'; import { entrySaid } from '../parts/said.ts';
import { list, quietly } from './bits.ts'; import type { Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts'; import type { MenuOne } from './plan-paper.ts';

/** What can be shown of it. `words`: as much as shows, and whether there's more of them. */
export type Inside = { is: 'coming' } | { is: 'pic'; pic: string } | { is: 'words'; words: string; more: boolean; all: boolean } | { is: 'kind'; note?: string };
export interface Asked {
  id: string; title: string; /** "PDF, 240 KB" */ lead: string; glyph: string; inside: Inside; /** its main button: opened, kept, or opened where it's kept */ open?: { label: string; glyph?: string }; facts: Fact[]; linked: Brief[]; /** ways to send it on */ sends: MenuOne[]; menu: MenuOne[]; history: Entry[]; because?: { text: string; undo: boolean }; /** why it can't be changed here */ fixed?: string; foot: string;
  /** another on its way into its place */ ups: { id: number; name: string; said: string; again: boolean; wrong: boolean }[]; up: { href: string; label: string }; clock: { now: number; zone: string }; notes: Part[];
}
/** As many of a file's words as are ever sent to be read. The rest are read by opening it. */
export const READS = 30_000;
const GLYPH: Partial<Record<string, string>> = { In: 'folder', 'Kept in': 'cloud', 'Also kept': 'link', Added: 'clock', 'On this device': 'computer' };
export const wayId = (f: Fact, i: number) => `way:${f.name}:${i}`, sendId = (i: number) => `send:${i}`, menuId = (i: number) => `menu:${i}`;
const actOf = (id: string) => (m: MenuOne, i: number): Act => ({ id: `${id}:${i}`, label: m.label, ...(m.glyph ? { glyph: m.glyph } : {}), ...(m.href ? { href: m.href } : {}), ...(m.danger ? { kind: 'danger' as const } : {}) });
/** Whose drive, what's near it, and since when: each a line. */
function factRow(f: Fact, lead: string): Row[] {
  const glyph = GLYPH[f.name] ?? 'file', id = `fact:${f.name}`; if (f.ways) return f.ways.map((w, i): Row => ({ id: `${id}:${i}`, title: f.name === 'In' ? `In ${w.label}` : f.name === 'Kept in' ? `Kept in your ${w.label}` : f.name, detail: f.name === 'In' ? 'The folder it’s in' : f.name === 'Kept in' ? lead || 'Open it there' : w.label, glyph, ...(w.out ? { press: wayId(f, i) } : { href: w.href }) }));
  return f.text ? [{ id, title: f.name, detail: f.text, glyph }] : [];
}
export function filePaper(o: Asked): Page {
  const { now, zone } = o.clock, x = o.inside, trips = o.linked.filter((b) => b.type === 'trip'), rest = o.linked.filter((b) => b.type !== 'trip'), drive = o.facts.filter((f) => f.name === 'Kept in'), facts = o.facts.filter((f) => f.name !== 'Kept in');
  const linkRow = (b: Brief): Row => { const says = lineOf(b), trip = b.type === 'trip'; return { id: `with:${b.id}`, title: b.sealed ? `Goes with a sealed ${kindName(b).toLowerCase()}` : `Goes with ${b.title || 'Untitled'}`, detail: [trip ? '' : kindName(b), b.sealed ? '' : says].filter(Boolean).join(', ') || kindName(b), glyph: b.sealed ? 'lock' : glyphOf(b), href: hrefOf(b) }; };
  const share: Act[] = !o.sends.length ? [] : o.sends.length === 1 ? [{ ...actOf('send')(o.sends[0]!, 0), glyph: 'share' }] : [{ id: 'share', label: 'Share it', glyph: 'share', acts: o.sends.map(actOf('send')) }];
  return { title: o.title, says: o.lead, look: 'plain', up: o.up, parts: [...o.notes,
    { id: 'leaf', k: 'leaf', name: o.title, says: o.lead, glyph: o.glyph, ...(x.is === 'pic' ? { pic: x.pic } : x.is === 'words' ? { words: x.words, ...(x.more || x.all ? { more: { id: 'words', label: x.all ? 'Show less of it' : 'Show the rest' } } : {}) } : x.is === 'kind' && x.note ? { note: x.note } : {}), ...(o.open ? { open: { id: 'open', label: o.open.label, ...(o.open.glyph ? { glyph: o.open.glyph } : {}) } } : {}) },
    ...list('ups', o.ups.map((u): Row => ({ id: `up:${u.id}`, title: u.name, detail: u.said, glyph: 'file', ...(u.wrong ? { tone: 'late' as const } : {}), acts: [...(u.again ? [{ id: `up:again:${u.id}`, label: 'Try again' }] : []), { id: `up:stop:${u.id}`, label: 'Stop' }] })), { title: o.ups.some((u) => !u.wrong) ? 'Taking its place' : 'The new one didn’t go up, so this one stays' }),
    ...(o.because ? list('because', [{ id: 'because', title: o.because.text, glyph: 'repeat', ...(o.because.undo ? { acts: [{ id: 'because:undo', label: 'Undo' }] } : {}) }]) : []), ...(o.fixed ? list('fixed', [{ id: 'fixed', title: o.fixed, glyph: 'lock' }]) : []),
    ...list('about', [...trips.map(linkRow), ...drive.flatMap((f) => factRow(f, o.lead)), ...rest.map(linkRow), ...facts.flatMap((f) => factRow(f, o.lead))]), ...quietly('whose', o.foot),
    ...list('history', o.history.map((e): Row => ({ id: `past:${e.id}`, title: e.say, detail: `${entrySaid(e, zone, now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`, ...(e.undo === 'done' ? { end: 'Undone' } : {}), ...(e.undo === 'can' ? { acts: [{ id: `undo:${e.id}`, label: 'Undo' }] } : {}) })), { fold: 'History' }),
  ], acts: [...share, ...(o.menu.length ? [{ id: 'more', label: 'More', glyph: 'more', acts: o.menu.map(actOf('menu')) }] : [])] };
}
