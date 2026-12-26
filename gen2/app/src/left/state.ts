// How what the first generation left here stands: what screens show, and what this device notes as it goes, so that it can be stopped anywhere and gone on
// with. The notes are in a small database of their own: InFlite's is emptied on signing out, and this isn't about whoever's signed in. What anyone wrote isn't
// kept in it, but for a file's name or an address that couldn't come, and what's noted of each thing goes when the thing does.
import { computed, signal } from '@preact/signals';

export type Sort = 'note' | 'event' | 'person' | 'reminder' | 'file' | 'half' | 'message' | 'chat' | 'fitness' | 'goal';
/** `clash`: it had changed in InFlite too, and both are kept. `draft`: a message, in Drafts and not sent. `noted`: kept as a note, as it couldn't be sent. `left`: they were told, and let it go. */
export type Is = 'waiting' | 'sent' | 'clash' | 'refused' | 'draft' | 'noted' | 'left';
/** `to`: where it is now, when that's known. `say`: what the first generation said, or what couldn't come with it. */
export interface Outcome { is: Is; to?: string; say?: string; /** a second change to the same thing goes after this one */ first?: 'sent' | 'refused'; /** a draft whose message the older Mail has sent since */ there?: boolean; /** which draft of it was sent from here, or is going */ by?: string; /** a message's files that are up */ files?: ({ id: string } | { to: string } | null | undefined)[] }
export interface Thing extends Outcome { id: string; sort: Sort; title: string; /** when a message was written, in ms */ at?: number; /** what `left.find` knows it by */ ref?: string; /** taken away there, so it isn't anywhere now */ gone?: boolean }
export interface Numbers { found: number; sent: number; kept: number; waiting: number }
/** `things`: null once all of it's done, until someone asks to see them. `needs`: which of them need a person, known all the same. `others`: how many are another person's. `until`: when what's kept here goes, in ms. */
export interface How extends Numbers { account: string | null; busy: boolean; /** the first generation still takes what's sent to it */ on: boolean; things: Thing[] | null; needs: string[]; /** how many couldn't be saved, and are still for someone to look at */ open: number; unread: number; others: number; until?: number }
/** Null until it's known that there's something for whoever's signed in. */
export const how = signal<How | null>(null);
/** Whether they've been to look since something last needed them. Day says it once. */
export const seen = signal(true);
/** (what Fitness has is asked about there, as only they know which side is right) */
const wants = (t: Thing) => t.is === 'refused' || t.is === 'clash' || t.is === 'draft' || t.is === 'waiting' && t.sort === 'fitness';
/** What was for the first generation itself and can't be sent now that it's closed. Keeping them is the first thing to do on the page that says so, and has its lime button. */
export const shutOut = computed((): Thing[] => { const h = how.value; return !h || h.on ? [] : h.things?.filter((t) => t.is === 'waiting' && DIARY.has(t.sort)) ?? []; });
/** How many need a person: for Day, which says "Something from the older InFlite needs you" while it isn't 0. */
export const needsYou = computed(() => { const h = how.value; return !h || seen.value ? 0 : h.needs.length + (shutOut.value.length ? 1 : 0); });
/** Drafts whose message the older Mail has sent, or may have, by their ids: writing says so (letters.ts). */
export const sentThere = signal<Record<string, 'sent' | 'maybe'>>({});
/** These go to the first generation itself, so they can't once it's closed. */
export const DIARY: ReadonlySet<Sort> = new Set(['note', 'event', 'person', 'reminder']);
export const needing = (all: Thing[]) => all.filter(wants).map((t) => t.id).sort();
/** What they come to, everything there was: found is always sent, kept and waiting together. */
export function numbers(things: Outcome[], unread: number): Numbers {
  const n = (...is: Is[]) => things.filter((t) => is.includes(t.is)).length; return { found: things.length + unread, sent: n('sent', 'clash', 'draft'), kept: n('refused', 'noted', 'left') + unread, waiting: n('waiting') };
}

/* ---- this device's notes ---- */
export interface Notes { get<T>(key: string): Promise<T | undefined>; set(key: string, v: unknown): Promise<void>; /** every one whose name begins so */ drop(start: string): Promise<void> }
const asked = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Where a browser won't keep them they last as long as the page: everything is named so that doing it twice is doing it once. */
export function notesIn(name = 'inflite2-left'): Notes {
  const page = new Map<string, unknown>(); let open: Promise<IDBDatabase | null> | undefined;
  const db = () => open ??= new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('notes'); }; r.onsuccess = () => { const d = r.result, shut = () => { open = undefined; }; d.onclose = shut; d.onversionchange = () => { d.close(); shut(); }; ok(d); }; r.onerror = () => no(r.error); }).catch(() => null);
  return {
    get: async (k) => { if (page.has(k)) return page.get(k) as never; const d = await db(); return d ? asked(d.transaction('notes').objectStore('notes').get(k)).catch(() => undefined) : undefined; },
    set: async (k, v) => { const d = await db(); try { if (!d) throw 0; await new Promise<void>((ok, no) => { const t = d.transaction('notes', 'readwrite'); t.objectStore('notes').put(v, k); t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); }); page.delete(k); } catch { page.set(k, v); } },
    drop: async (start) => { for (const k of page.keys()) if (k.startsWith(start)) page.delete(k); const d = await db(); if (!d) return; const s = d.transaction('notes', 'readwrite').objectStore('notes'); for (const k of await asked(s.getAllKeys())) if (String(k).startsWith(start)) s.delete(k); },
  };
}
export const notes = notesIn();
