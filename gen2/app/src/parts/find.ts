// Finding things on this device: what's typed against what's there, a line to show for it, and results in their groups.
// Sealed notes are only ever looked through here. Pure.
import type { Brief, Item } from '@inflite/contract';
import { kindOf, type Kind } from './kinds.ts';
import { plainOf } from './note.ts';

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'");
const wordsIn = (s: string) => plain(s).match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? [];
/** Whether every word that was typed begins a word in it: how InFlite's own search does it. */
export function finder(q: string): (text: string) => boolean { const all = wordsIn(q); return (text) => { if (!all.length) return false; const there = wordsIn(text); return all.every((w) => there.some((x) => x.startsWith(w))); }; }
/** The line it was found in, cut to what fits. */
export function snippetOf(text: string, q: string, most = 120): string {
  const all = wordsIn(q), line = text.split('\n').find((l) => { const there = wordsIn(l); return all.some((w) => there.some((x) => x.startsWith(w))); }); if (!line) return ''; if (line.length <= most) return line;
  const at = Math.max(0, plain(line).search(new RegExp(`(?<![\\p{L}\\p{N}])${all[0]!.replace(/[^\p{L}\p{N}]/gu, '')}`, 'u'))), from = Math.max(0, Math.min(at - 30, line.length - most)); return `${from ? '…' : ''}${line.slice(from, from + most).trim()}${from + most < line.length ? '…' : ''}`;
}
/** Its line in a list, for one this device hasn't got. Several rides may have one name, so theirs has the day. */
export const lineOf = (b: Brief): string | undefined => b.type === 'activity' && b.end ? [b.end, b.detail].filter(Boolean).join(' · ') : b.detail;
/** What an item says, for looking through with no connection. */
export function saidBy(i: Item): string {
  if (i.sealed) return ''; const d = i.data as Record<string, unknown>, some = [i.title, ...['notes', 'location', 'address', 'place', 'preview'].map((k) => typeof d[k] === 'string' ? d[k] as string : '')];
  if (i.type === 'person') some.push(...i.data.emails, ...i.data.phones); if (i.type === 'document') some.push(...(i.data.checks ?? []).map((c) => c.text), plainOf(i.data.body ?? ''), ...[...i.data.through ?? [], ...i.data.stops ?? []].map((p) => p.label ?? '')); if (i.type === 'trip') some.push(...(i.data.parts ?? []).map((p) => p.title)); return some.join('\n');
}

export type Group = 'Notes and lists' | 'Files' | 'Trips' | 'Days' | 'People' | 'Places' | 'Money' | 'Rides and routes' | 'Messages';
const IN: Record<Kind, Group> = { note: 'Notes and lists', list: 'Notes and lists', document: 'Notes and lists', file: 'Files', folder: 'Files', trip: 'Trips', event: 'Days', task: 'Days', person: 'People', business: 'People', place: 'Places', bill: 'Money', subscription: 'Money', payment: 'Money', holding: 'Money', watch: 'Money', isa: 'Money', money: 'Money', route: 'Rides and routes', activity: 'Rides and routes', mail: 'Messages', chat: 'Messages', pigeon: 'Messages' };
/** In the order they were found, under what they are. The group with the best result comes first. */
export function grouped<T extends Brief | Item>(all: T[]): [Group, T[]][] { const out = new Map<Group, T[]>(); for (const x of all) { const g = IN[kindOf(x)]; out.set(g, [...out.get(g) ?? [], x]); } return [...out]; }
/** The last things looked for, newest first. One that only carried on from the last takes its place. */
export function recentWith(all: string[], q: string, most = 8): string[] { const t = q.trim().slice(0, 100); if (t.length < 2) return all; const low = t.toLowerCase(); return [t, ...all.filter((x, i) => x.toLowerCase() !== low && !(i === 0 && low.startsWith(x.toLowerCase())))].slice(0, most); }
/** Those there `was`, put back under whatever's been looked for `since`. */
export const recentsBack = (was: string[], since: string[], most = 8): string[] => [...since, ...was.filter((w) => !since.some((x) => x.toLowerCase() === w.toLowerCase()))].slice(0, most);
