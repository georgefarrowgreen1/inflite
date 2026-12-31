// What's said and offered when something's been shared from another app, worked out: what it's called, what goes where, and what a file has in it that can't be seen. Pure.
import { MOST as LINES, cut } from '../chat/body.ts';
import { putKind } from './send-chat.ts';
import type { Came, What } from './shared-here.ts';
import { count, listOf, sizeName } from './words.ts';

/** Why there's nothing to ask about. */
export const GONE: Record<Came, string> = {
  here: 'What you shared wasn’t kept, as you weren’t signed in here any more. Share it again.', out: 'You weren’t signed in when you shared that, so it wasn’t kept. Share it again.', full: 'There isn’t enough room on this device to take what you shared, so it wasn’t kept.',
  none: 'There was nothing in that for InFlite to keep.', lost: 'What you shared didn’t arrive. Share it again.', later: 'InFlite wasn’t ready on this device when you shared that. Share it again.',
};
/** All its words. An address is often in them already, or is the only one there is. */
export const wordsOf = (w: Pick<What, 'text' | 'url'>): string => [w.text, w.text.includes(w.url) ? '' : w.url].filter(Boolean).join('\n');
/** What to call it: as it was called, or its first line, or a file's own name without its ending. */
export function calledOf(w: Pick<What, 'title' | 'text' | 'url' | 'files'>): string { const line = (w.title || w.text || w.url).split('\n').map((l) => l.trim()).find(Boolean); return cut(line ?? w.files[0]?.name.replace(/\.\w{1,8}$/, '') ?? '', 200); }
/** What's under that name: nothing, when it would only say it twice. */
export const restOf = (w: Pick<What, 'title' | 'text' | 'url' | 'files'>): string => { const all = wordsOf(w); return all === calledOf(w) ? '' : all; };
export const filesSaid = (files: { name: string; size: number }[]): string => files.length ? `${listOf(files.slice(0, 3).map((f) => f.name).concat(files.length > 3 ? [count(files.length - 3, 'more', 'more')] : []))}, ${sizeName(files.reduce((n, f) => n + f.size, 0))}` : '';
/** What's in a file besides what it shows. A picture's made again, and a film loses it, only as they go into a chat (send-chat.ts). */
export function hiddenSaid(files: { type: string }[], chats: boolean): string {
  const kinds = new Set(files.map((f) => putKind(f.type))); if (!kinds.size) return ''; const pics = kinds.has('photo'), films = kinds.has('video'); if (!pics && !films) return `${files.length > 1 ? 'They go as they are, with any hidden details in them.' : 'It goes as it is, with any hidden details in it.'}`;
  return `${pics && films ? 'Pictures and films keep' : pics ? files.length > 1 ? 'Pictures keep' : 'A picture keeps' : files.length > 1 ? 'Films keep' : 'A film keeps'} when and where ${files.length > 1 ? 'they were' : 'it was'} taken, if ${files.length > 1 ? 'they say' : 'it says'}.${!chats ? '' : pics && films ? ' In a chat, they go without that, and a picture smaller.' : ` In a chat, ${files.length > 1 ? pics ? 'a picture goes' : 'a film goes' : 'it goes'} ${pics ? 'smaller and ' : ''}without that.`}`;
}
/** Words for a chat, which has only so much room, and whether any had to be left out. */
export const forChat = (w: Pick<What, 'title' | 'text' | 'url'>): { words: string; short: boolean } => { const all = [w.title && !w.text.includes(w.title) ? w.title : '', wordsOf(w)].filter(Boolean).join('\n'), words = cut(all, LINES.words); return { words, short: words.length < all.length }; };
