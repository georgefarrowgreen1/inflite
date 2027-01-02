// (can.native 14) What every page of Settings is made of: rows straight on the ground, what they're for over them, and a quiet line where something has to be said.
// The names of things, and what's said of them, are the web's own. Pure.
import { list, quietly } from './bits.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { TuneRow } from './parts-tune.ts';
import { UP, set } from './tune-bits.ts';

/** What went wrong with what was pressed, over everything else. With nothing to confirm it with (`first`), a passkey can be added there and then: what was asked for is pressed again after. */
export interface Wrong { message: string; field?: string | undefined }
export const wrong = (e: Wrong | null | undefined): Part[] => e ? [{ id: 'wrong', k: 'note', text: e.message, bad: true, ...(e.field === 'first' ? { acts: [{ id: 'first:add', label: 'Add a passkey' }] } : {}) }] : [];
/** `of`: what it has on it. `needs`: what's said with no connection, where changing anything there needs one. `waits`: more of it is on its way, which is never said as if there were none. */
export interface Over { notes: Part[]; off: boolean; wrong?: Wrong | null | undefined; waits?: boolean | undefined }
export const settled = (title: string, o: Over, needs: string, of: Part[], more: { says?: string | undefined; up?: { href: string; label: string } } = {}): Page => ({ title, ...(more.says ? { says: more.says } : {}), look: 'plain', up: more.up ?? UP, ...(o.waits ? { waiting: true } : {}), parts: [...o.notes, ...quietly('needs', o.off && needs), ...wrong(o.wrong), ...of] });
/** `off`, where there's no connection to change it by. */
export const stop = (off: boolean | undefined): { off?: true } => off ? { off: true } : {};
/** A row with a switch: `{id, value: 'on' | 'off'}`. */
export const turn = (id: string, title: string, on: boolean, o: { detail?: string | undefined; off?: boolean | undefined } = {}): TuneRow => ({ id: `row:${id}`, title, ...(o.detail ? { detail: o.detail } : {}), turn: { id, on, ...stop(o.off) } });
/** A row that leads somewhere, or opens something. */
export const goes = (id: string, title: string, o: { detail?: string | undefined; end?: string | undefined; href?: string; press?: string; off?: boolean | undefined } = {}): TuneRow => ({ id, title, ...(o.detail ? { detail: o.detail } : {}), ...(o.end ? { end: o.end } : {}), ...(o.href ? { href: o.href } : {}), ...(o.press ? { press: o.press } : {}), ...stop(o.off) });
/** One of some, in a menu: `{id, value: which}`. */
export const picks = (id: string, title: string, on: string, items: readonly { value: string; label: string }[], o: { detail?: string | undefined; off?: boolean | undefined } = {}): TuneRow => ({ id: `row:${id}`, title, ...(o.detail ? { detail: o.detail } : {}), pick: { id, on, items: items.map((x) => ({ id: x.value, label: x.label })), ...stop(o.off) } });
/** What's only said. */
export const fact = (id: string, title: string, detail?: string | undefined, end?: string | undefined): TuneRow => ({ id, title, ...(detail ? { detail } : {}), ...(end ? { end } : {}) });
/** Words in a row's own paragraph, and a few of them. */
export const says = (id: string, text: string | null | undefined | false): Part[] => text ? [{ id, k: 'say', text }] : [];
/** A long list opens this many more at a time, so that however long it is it can be drawn. */
export const MORE = 100, moreSaid = (all: number, seen: number, them: string): string => all - seen > MORE ? 'Show more' : `Show all ${them}`;
/** There's nothing to list yet: why, and what would change that. */
export const nothing = (id: string, title: string, text: string, acts: Act[] = []): Part[] => [{ id, k: 'none', title, text, ...(acts.length ? { acts } : {}) } as Part];
export { list, quietly, set, UP };
export type { Act, Page, Part, Row, TuneRow };
