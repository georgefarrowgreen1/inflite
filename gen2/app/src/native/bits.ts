// Small things that several of the app's own pages are made of, in the words the web's pages use (parts/state.tsx, shell.tsx). Pure.
import { ago, within } from '../parts/words.ts';
import type { Act, Part, Row } from './paper.ts';

/** The web's own page for a place the app draws: any maker that's asked for it says it has none. */
export const wholeOf = (at: string): string => `${at}?whole=1`;
/** What a picture's known to the app by. It's its address made short: another picture has another address. */
export function keyOf(src: string): string { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `pic:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; }

/** As much of it as that, and never half of a face: what's left of one can't be said to the app. */
export const upTo = (s: string, most: number): string => s.slice(0, most).replace(/[\ud800-\udbff]$/, '');

export interface Away { source: string; label: string; message: string }
const SIGN = /\bsign(?:ed)? (?:in|out)\b/i;
/** Sources that couldn't be read, so that a short list never looks like an empty one. */
export const missing = (all: Away[] | undefined): Part[] => !all?.length ? [] : [{ id: 'missing', k: 'list', rows: all.map((m): Row => ({ id: `missing:${m.source}`, title: m.message.toLowerCase().includes(m.label.toLowerCase()) ? m.message : `${m.label}: ${m.message.charAt(0).toLowerCase()}${m.message.slice(1)}`, glyph: 'cloud', tone: 'late', ...(SIGN.test(m.message) ? { acts: [{ id: `sign:${m.source}`, label: 'Sign in', href: '/settings/connections' }] } : {}) })) }];
/** Over an answer from before, when the last try at a newer one failed. `id` is what's pressed to try again. */
export function older(of: { error: { code: string; message: string } | null; at: number }, online: boolean, c: { now: number; zone: string }, id = 'again'): Part[] {
  return !of.error || of.error.code === 'offline' && !online ? [] : [{ id: `older:${id}`, k: 'list', rows: [{ id: `older:${id}`, title: `${of.error.message}${of.at ? ` This is from ${within(ago(of.at, c.now, c.zone))}.` : ''}`, glyph: 'cloud', tone: 'late', acts: [{ id, label: 'Try again' }] }] }];
}
const many = (n: number) => n === 1 ? '1 change' : `${n} changes`;
/** What the shell says over every page, which can't be seen under the app's: there's no connection, some of what they did hasn't gone yet, or something only they can settle. */
export function shellSaid(at: string, o: { online: boolean; waiting: number; slow: boolean; problems: { message: string }[] }): Part[] {
  const text = !o.online ? o.waiting ? `You’re offline. ${many(o.waiting)} will be sent when you’re back.` : 'You’re offline. This is what InFlite knew last.' : o.slow && o.waiting ? `${many(o.waiting)} still to send. InFlite keeps trying.` : '';
  return [...(o.problems[0] ? [{ id: 'problems', k: 'list', rows: [{ id: 'problem', title: o.problems[0].message, glyph: 'cloud', tone: 'late', acts: [{ id: 'problem:see', label: 'Look at it', href: wholeOf(at) }] }] } satisfies Part] : []), ...(text ? [{ id: 'offline', k: 'say', text, quiet: true } satisfies Part] : [])];
}
export const more = (id: string, on: boolean): { end?: Act } => on ? { end: { id, label: 'Show more' } } : {};
/** Only what's there, so that nothing's said of what isn't. */
export const list = (id: string, rows: Row[], o: { title?: string; end?: Act; fold?: string } = {}): Part[] => rows.length ? [{ id, k: 'list', rows, ...o }] : [];
export const quietly = (id: string, text: string | null | undefined | false): Part[] => text ? [{ id, k: 'say', text, quiet: true }] : [];
