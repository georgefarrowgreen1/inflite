// Looking for something that was said. InFlite can't: it never has the words. So it's done here, through what this device has, opened as it's gone through, the newest first.
import type { ReadonlySignal } from '@preact/signals';
import type { Body, Chat, Found } from './index.ts';
import type { ChatDb } from './store.ts';
import type { Shown } from './words.ts';

/** The most that's found at once, how many messages are opened in one go, and how much is shown before what matched and after it. */
export const MOST_FOUND = 100, AT_ONCE = 200; const BEFORE = 28, AFTER = 60;
const OTHER: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i', '’': '\'', '‘': '\'', '“': '"', '”': '"', '\u00a0': ' ' };
const fold = (c: string) => { const f = c.normalize('NFKD').replace(/[\p{M}\p{EMod}\ufe0f\u200d]/gu, '').toLowerCase(); return OTHER[f] ?? f; };
/** Words with their accents and capitals off, and for each letter of that where it came from. */
function plain(s: string): { t: string; at(i: number): number } {
  if (/^[\x00-\x7f]*$/.test(s)) return { t: s.toLowerCase(), at: (i) => i }; let t = ''; const from: number[] = []; let i = 0;
  for (const c of s) { const f = fold(c); for (let j = 0; j < f.length; j++) from.push(i); t += f; i += c.length; } from.push(i); return { t, at: (n) => from[n] ?? i };
}
/** What's looked for: each word of it, or null when it's too little to go on. An emoji is enough by itself. */
export function wordsOf(q: string): string[] | null { const t = q.trim(); if (t.length < 2 && !/\p{Extended_Pictographic}/u.test(t)) return null; const all = [...new Set(plain(t).t.split(/\s+/).filter(Boolean))].slice(0, 12); return all.length ? all : null; }
/** Everything in a message that somebody could remember it by. */
export function allIn(b: Body): string {
  const c = b.card, card = !c ? [] : c.is === 'place' ? [c.name, c.address] : c.is === 'note' ? [c.title, c.text, ...(c.list ?? []).map((l) => l.t)] : c.is === 'event' ? [c.title, c.place, c.notes] : c.is === 'times' ? [c.title, c.place] : [c.title];
  return [b.t, ...card, ...(b.files ?? []).flatMap((f) => [f.kind === 'file' ? f.name : undefined, f.alt])].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
/** Where it is in some words, and those round it. Null: not all of it's there. */
export function matched(text: string, words: string[]): { sub: string; marks: [number, number][] } | null {
  const p = plain(text), first = words.map((w) => p.t.indexOf(w)); if (first.includes(-1)) return null;
  // (from the start of a word, and to the end of one)
  const from = p.at(Math.min(...first)); let a = from <= BEFORE ? 0 : text.indexOf(' ', from - BEFORE) + 1 || from; if (a > from) a = from; let z = Math.min(text.length, from + AFTER); if (z < text.length) { const gap = text.lastIndexOf(' ', z), end = p.at(first[0]! + words[0]!.length); if (gap > from && gap >= Math.min(end, z)) z = gap; while (/[\udc00-\udfff\ufe0f\u200d]/.test(text[z] ?? '')) z++; }
  const lead = a ? '…' : '', sub = lead + text.slice(a, z) + (z < text.length ? '…' : ''), marks: [number, number][] = [];
  for (const w of words) for (let i = p.t.indexOf(w); i >= 0; i = p.t.indexOf(w, i + w.length)) { const s = p.at(i), last = p.at(i + w.length - 1), e = p.at(i + w.length) > last ? p.at(i + w.length) : last + 1; if (s >= z) break; if (s >= a) marks.push([s - a + lead.length, Math.min(e, z) - a + lead.length]); }
  marks.sort((x, y) => x[0] - y[0]); const joined: typeof marks = []; for (const m of marks) { const l = joined.at(-1); if (l && m[0] <= l[1]) l[1] = Math.max(l[1], m[1]); else joined.push(m); } return { sub, marks: joined };
}
export interface SearchDeps { db: ChatDb; account: string; shown: Pick<Shown, 'words'> & { chats: ReadonlySignal<Chat[] | null> }; pause?(ms: number): Promise<unknown> }
/** Newest first. Nothing from a chat they've left: it's there to be read, and it isn't theirs to go through any more. */
export function searcher(d: SearchDeps) {
  const pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); }));
  return async (q: string, only?: string): Promise<Found[]> => {
    const words = wordsOf(q); if (!words) return []; const chats = new Map((d.shown.chats.peek() ?? []).filter((c) => c.over !== 'left' && (!only || c.id === only)).map((c) => [c.id, c])), hidden = new Set((await d.db.all('out')).flatMap((o) => o.do === 'hide' || o.do === 'back' ? [o.id] : []));
    const all = (only ? chats.has(only) ? await d.db.page(only, { most: Infinity }) : [] : await d.db.all('said')).filter((s) => chats.has(s.chat) && !s.note && !s.back && !hidden.has(s.id)).sort((a, b) => a.at < b.at ? 1 : -1), out: Found[] = [];
    for (let i = 0; i < all.length && out.length < MOST_FOUND; i += AT_ONCE) {
      const some = all.slice(i, i + AT_ONCE), is = await d.shown.words(some); for (const s of some) {
        const o = is.get(s.id), m = o && 'body' in o ? matched(allIn(o.body), words) : null; if (!m) continue; const c = chats.get(s.chat)!, by = s.by === d.account ? 'You' : (c.people.find((p) => p.account === s.by)?.name ?? '').split(' ')[0], lead = by ? `${by}: ` : '';
        out.push({ token: s.id, msg: s.id, chatId: s.chat, title: c.name, sub: lead + m.sub, at: Date.parse(s.at), marks: m.marks.map(([a, z]) => [a + lead.length, z + lead.length]) }); if (out.length === MOST_FOUND) break;
      } await pause(0);
    } return out;
  };
}
