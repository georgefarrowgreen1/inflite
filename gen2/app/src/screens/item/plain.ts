// What a file's page works out for itself: whether it's words that can be read there and what they say, what it's called when
// it's sent on, and what's said once one has taken another's place. Pure.
import type { AnswerOf, Item } from '@inflite/contract';
import type { Around } from '../../parts/draft.ts';
import { MOST } from '../../parts/mail.ts';
import { DAY, HOUR, MIN, cap, count, dayAt, dayShort, sizeName, timeAt } from '../../parts/words.ts';

export type AFile = Extract<Item, { type: 'document' }>;
export type Versions = AnswerOf<'file.versions'>;

/* ---- words in a file ---- */
/** The longest that's read on its page. */
export const LONGEST = 256 * 1024;
const typeOf = (mime: string | undefined) => (mime ?? '').split(';')[0]!.trim().toLowerCase(), WORDS = /^(?:text\/(?:plain|csv|tab-separated-values|(?:x-)?markdown)|application\/json)$/, ENDS = /\.(?:txt|text|log|csv|tsv|md|markdown|json)$/i;
/** Whether it's plain words. A browser that doesn't know an ending says nothing of what it is, and one with Excel beside it says a CSV is Excel's.
 *  (A page of HTML never is, whatever it's called: that's shown nowhere) */
export function isWords(mime: string | undefined, name: string): boolean {
  const type = typeOf(mime); return WORDS.test(type) || ((!type || type === 'application/octet-stream') && ENDS.test(name)) || (type === 'application/vnd.ms-excel' && /\.csv$/i.test(name));
}
/** What the bytes say; null when they aren't words after all. */
export function wordsOf(bytes: Uint8Array): string | null {
  const [a, b] = bytes, as = (kind: string, fatal = false) => new TextDecoder(kind, { fatal }).decode(bytes); let text: string;
  if (a === 0xff && b === 0xfe) text = as('utf-16le'); else if (a === 0xfe && b === 0xff) text = as('utf-16be'); else try { text = as('utf-8', true); } catch { text = as('windows-1252'); }
  return text.includes('\0') ? null : text.replace(/\r\n?/g, '\n').trimEnd();
}
const LINES = 24, LONG = 1800;
/** As much as fits above what's known about it, ending where a line or a word does. The same text when that's all of it, or nearly. */
export function shortOf(text: string): string {
  const lines = text.split('\n').slice(0, LINES).join('\n'), cut = lines.length <= LONG ? lines : lines.slice(0, Math.max(lines.lastIndexOf('\n', LONG), lines.lastIndexOf(' ', LONG), LONG - 200)); return text.length - cut.length < 200 && text.split('\n').length < LINES + 6 ? text : cut.trimEnd();
}

/* ---- sending it on ---- */
/** What each kind ends in, the one it's given first. */
const ENDING: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg jpeg jfif', 'image/png': 'png', 'image/heic': 'heic heif', 'image/webp': 'webp', 'image/gif': 'gif', 'text/plain': 'txt', 'text/csv': 'csv', 'application/zip': 'zip', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a mp4 m4b', 'video/mp4': 'mp4 m4v', 'video/quicktime': 'mov qt', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx' };
/** Its name with an ending on it. Someone may have called it “Boiler warranty” here, and another person's computer goes by the ending to know how to open it. */
export function sentAs(name: string, mime: string | undefined): string {
  const type = typeOf(mime), usual = ENDING[type]?.split(' '), title = name.trim() || 'File', end = /[^.]\.(?=\d*[a-z])([a-z\d]{1,8})$/i.exec(title)?.[1]?.toLowerCase();
  // (what follows the last dot in “Lease.final” isn't an ending. Words and zips go by many, so there whatever's written is believed)
  return !usual || (end && (usual.includes(end) || type.startsWith('text/') || type === 'application/zip')) ? title : `${title}.${usual[0]}`;
}
/** Why it can't go by mail; null when it can. */
export function noMail(size: number): string | null { const said = sizeName(size); return !size ? 'There’s nothing in it to send.' : size > MOST ? `That’s ${said}, and a message can carry 18${said.endsWith('MB') ? '' : ' MB'}. Share it in a space instead.` : null; }

/* ---- what it was before ---- */
/** "Today, 14:02", "3 December, 14:02" */
export const madeSaid = (at: string, a: Around) => `${cap(dayShort(dayAt(a.zone, at), dayAt(a.zone, a.now)))}, ${timeAt(a.zone, at)}`;
/** Whoever made one, by their first name, or the whole of it when another of them has the same. */
export function nameIn(all: Versions | undefined, who: string): string { const first = (n: string) => n.split(' ')[0]!; return all && [all.now, ...all.versions].some((v) => v.who && v.who !== who && first(v.who) === first(who)) ? who : first(who); }
const since = (at: string, a: Around) => { const past = a.now - Date.parse(at); return past < 1.5 * MIN ? 'a minute ago' : past < HOUR ? `${count(Math.round(past / MIN), 'minute')} ago` : past < DAY / 2 ? `at ${timeAt(a.zone, at)}` : 'since you opened it'; };
/** What's said once a file is in another's place. `was`: how it stood when it was chosen, and `now`: how it stands. What it took the place of may be
 *  something else by then, that someone put there meanwhile: that's kept too, and they're told whose. (How it stood may only have been
 *  heard once the new one was in, and then says nothing of what was there before) */
export function placedSaid(was: Versions | null, now: Versions | null, me: string, a: Around): string {
  const last = now?.versions[0], one = (a: Versions['now'], b: Versions['now']) => a.made === b.made && a.size === b.size && a.who === b.who; if (!was || !last || one(last, was.now) || one(now.now, was.now)) return 'The new one is in place. The old one is under Earlier versions.';
  const you = last.who === me; return `${you ? 'You' : last.who ? nameIn(undefined, last.who) : 'Someone else'} replaced this ${since(last.made, a)} too. ${you ? 'That one' : 'Theirs'} is under Earlier versions.`;
}
