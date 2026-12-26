// Looking for something that was said. InFlite can't: it never has the words. So it's done here, through what this device has, opened as it's gone through, the newest first.
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Said } from '@inflite/contract';
import type { Body, Chat, Found } from './index.ts';
import { isPast } from './days.ts';
import type { ChatDb, KeyOf, Write } from './store.ts';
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
export interface SearchDeps { db: ChatDb; account: string; shown: Pick<Shown, 'words'> & Partial<Pick<Shown, 'ready'>> & { chats: ReadonlySignal<Chat[] | null> }; now?(): number; pause?(ms: number): Promise<unknown>; /** The next time there's nothing else to do, and they can see this. Without it nothing's opened before it's asked for */ quiet?(): Promise<unknown> }
/** How many are opened ahead in one go, and how long before they're gone through again: they're let go of once the page has been out of sight for a while (words.ts). */
const AHEAD = 50, AGAIN = 5 * 60e3;
const seen = () => new Promise<void>((ok) => { if (!document.hidden) return ok(); const on = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', on); ok(); } }; document.addEventListener('visibilitychange', on); });
const idle = 'document' in globalThis ? async () => { await seen(); await new Promise<void>((ok) => { if ('requestIdleCallback' in globalThis) requestIdleCallback(() => ok(), { timeout: 2000 }); else setTimeout(ok, 50); }); } : undefined;
/** Newest first. Nothing from a chat they've left: it's there to be read, and it isn't theirs to go through any more. */
export function searcher(d: SearchDeps) {
  const pause = d.pause ?? ((ms: number) => new Promise((ok) => { setTimeout(ok, ms); })), quiet = d.quiet ?? idle;

  /* ---- what there is ---- */
  // (having them all again for each word that's typed takes longer than looking through them. They're as sealed as they are on the disk: only words.ts has what's been opened)
  let had: Promise<Map<string, Said>> | null = null, sorted: Said[] | null = null; const at = (k: KeyOf<'said'>) => k.join('\n');
  const follow = (m: Map<string, Said>, all: Write[]) => { for (const x of all) if (x.in === 'said') { if ('clear' in x) m.clear(); else if ('drop' in x) m.delete(at(x.drop)); else m.set(at([x.put.chat, x.put.at]), x.put); sorted = null; } };
  const load = () => had ??= (async () => {
    // (what's written while they're being had is put in after)
    let late: Write[] | null = []; const m = new Map<string, Said>(), deaf = d.db.heard((all) => { if (late) late.push(...all); else follow(m, all); });
    try { for (const s of await d.db.all('said')) m.set(at([s.chat, s.at]), s); } catch (e) { deaf(); had = null; throw e; } follow(m, late); late = null; return m;
  })();
  const all = async () => { const m = await load(); return sorted ??= [...m.values()].filter((s) => !s.note && !s.back).sort((a, b) => a.at < b.at ? 1 : -1); };

  /* ---- ahead of being asked ---- */
  let last = -Infinity, going = false;
  /** Everything's opened in quiet moments, the newest first: a chat opens with its words in it, and what's looked for is found at once. */
  async function ahead(): Promise<void> {
    if (!quiet || going || performance.now() - last < AGAIN || !d.shown.chats.peek()?.length) return; going = true;
    try { await quiet(); d.shown.ready?.(); const those = await all(); for (let i = 0; i < those.length; i += AHEAD) { await quiet(); await d.shown.words(those.slice(i, i + AHEAD)); } last = performance.now(); } catch { /* (it's opened when it's looked for) */ last = performance.now(); } finally { going = false; }
  }
  if (quiet) effect(() => { if (d.shown.chats.value?.length) void ahead(); });

  return async (q: string, only?: string): Promise<Found[]> => {
    const words = wordsOf(q); if (!words) return []; const chats = new Map((d.shown.chats.peek() ?? []).filter((c) => c.over !== 'left' && (!only || c.id === only)).map((c) => [c.id, c])), hidden = new Set((await d.db.all('out')).flatMap((o) => o.do === 'hide' || o.do === 'back' ? [o.id] : []));
    // (the page may have been open since before some of them went)
    const t = (d.now ?? Date.now)(), those = (await all()).filter((s) => !isPast(s, t) && chats.has(s.chat) && !hidden.has(s.id)), out: Found[] = []; let since = performance.now();
    for (let i = 0; i < those.length && out.length < MOST_FOUND; i += AT_ONCE) {
      const some = those.slice(i, i + AT_ONCE), is = await d.shown.words(some); for (const s of some) {
        const o = is.get(s.id), m = o && 'body' in o ? matched(allIn(o.body), words) : null; if (!m) continue; const c = chats.get(s.chat)!, by = s.by === d.account ? 'You' : (c.people.find((p) => p.account === s.by)?.name ?? '').split(' ')[0], lead = by ? `${by}: ` : '';
        out.push({ token: s.id, msg: s.id, chatId: s.chat, title: c.name, sub: lead + m.sub, at: Date.parse(s.at), marks: m.marks.map(([a, z]) => [a + lead.length, z + lead.length]) }); if (out.length === MOST_FOUND) break;
      }
      // (the page gets a turn, but only when it's been a while without one)
      if (performance.now() - since > 30) { await pause(0); since = performance.now(); }
    } return out;
  };
}
