// What's over the list in Library, for an app with the glass look: four places with the one thing worth knowing about each, and the last few things as they
// look. Every figure is one a page of its own already says, in the same words, and a place whose figure isn't known, or is hidden, is only its name. Pure.
import { degrees, listOf, money } from '../parts/words.ts';
import { plainOf, withoutInside } from '../parts/note.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { proved } from '../parts/talk.ts';
import { upTo } from './bits.ts';
import type { Kept } from './library-paper.ts';
import type { Part } from './paper.ts';

export type Tile = Extract<Part, { k: 'tiles' }>['items'][number];
export type Card = Extract<Part, { k: 'cards' }>['items'][number];
/** Null: not known yet, couldn't be got, or not for saying here. */
export interface TilesIn {
  weather: { temp: number; says: string } | null; /** the week's sessions: done, and asked for in all; and form over the last weeks */ fitness: { kept: number; asked: number } | null; form: number[];
  /** the month so far in the currency most of it's in */ month: { currency: string; in: number; out: number } | null; /** undefined: Mail isn't theirs, so it isn't there at all */ mail: { unread: number; from: string[] } | null | undefined;
}
const place = (id: string, name: string, o: Partial<Tile> = {}): Tile => ({ id: `app:${id}`, name, glyph: id, href: `/${id}`, ...o });
/** So many of them, evenly, with the last always there. */
export const thinned = (all: number[], most = 24): number[] => { if (all.length <= most) return all; const each = (all.length - 1) / (most - 1); return Array.from({ length: most }, (_, i) => all[Math.round(i * each)]!); };
export function tilesOf(o: TilesIn): Tile[] {
  const { weather: w, fitness: f, month: m, mail } = o, left = m ? m.in - m.out : 0, form = f && o.form.length > 2 ? thinned(o.form) : [];
  return [
    place('weather', 'Weather', { lake: true, ...(w ? { value: degrees(w.temp), ...(w.says ? { detail: w.says } : {}) } : {}) }),
    // (nothing planned is no figure: “0 of 0” would only be made up)
    place('fitness', 'Fitness', { ...(f && f.asked ? { value: `${f.kept} of ${f.asked}`, detail: 'sessions done' } : {}), ...(form.length ? { line: form } : {}) }),
    // (more out than in has nothing left to be a part of, so there's no ring)
    place('money', 'Money', !m || !m.in && !m.out ? {} : { value: money(left, m.currency), detail: left < 0 ? 'more out than in' : 'left this month', ...(left >= 0 && m.in > 0 ? { ring: Math.min(1, left / m.in) } : {}) }),
    ...(mail === undefined ? [] : [place('mail', 'Mail', !mail ? {} : mail.unread ? { value: `${mail.unread.toLocaleString('en-GB')} new`, ...(mail.from.length ? { detail: listOf(mail.from) } : {}) } : { detail: 'Nothing new' })]),
  ];
}
/** The names to say on Mail's tile: whoever what's unread is proved to be from, each once and two at most. A letter the guard isn't sure of is never named here, where there's no room to say why. */
export function namesOf(rows: { id: string; from: string; unread: boolean; labels: string[]; wary?: unknown; stranger?: unknown }[], most = 2): string[] {
  const names = new Set<string>(); for (const r of rows) { const n = r.from.trim(); if (r.unread && !r.wary && !r.stranger && proved(r) && n && !n.includes('@')) names.add(n); if (names.size === most) break; } return [...names];
}

/** What's in one of them, as much as shows on a card the size of a thumb. */
export interface Inside { words?: string[]; line?: string; pic?: string }
const LINES = 8, LONG = 90, cut = (s: string) => s.length > LONG ? `${upTo(s, LONG - 1).trimEnd()}…` : s;
/** A note's first lines, or what's still to do on a list. Nothing of a sealed one, whatever this device can open. */
export function wordsIn(d: { kind?: string; body?: string; checks?: { text: string; done: boolean }[]; sealed?: unknown }): string[] {
  if (d.sealed) return []; const left = (d.checks ?? []).filter((c) => !c.done && c.text.trim()).map((c) => cut(c.text.trim())); if (d.kind === 'list') return left.slice(0, 6);
  return d.kind !== 'note' ? [] : [...plainOf(withoutInside(d.body ?? '').slice(0, 20_000)).split('\n').map((l) => l.trim()).filter(Boolean).map(cut), ...left].slice(0, LINES);
}
export function cardOf(x: Kept, inside: Inside | undefined, title: string): Card {
  const card: Card = { id: `card:${x.id}`, title, glyph: x.sealed ? 'lock' : glyphOf(x), href: hrefOf(x) }; if (x.sealed) return { ...card, detail: 'Sealed' };
  return { ...card, ...(x.detail ? { detail: x.detail } : {}), ...(inside?.pic ? { pic: inside.pic } : {}), ...(inside?.words?.length ? { words: inside.words } : {}), ...(inside?.line ? { line: inside.line } : {}) };
}
