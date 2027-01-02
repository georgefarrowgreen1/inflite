// Lock with Face ID, for the app to draw: which of Money, Mail and Chats are behind it on this iPhone, and when they shut again. The words are the web's own page's too (../parts/lock-here.tsx). Pure.
import { list } from './bits.ts';
import { namesOf, type Again, type Area, type LocksNow } from './locks.ts';
import type { Page } from './page-bits.ts';
import type { Part, Row } from './paper.ts';
import { UP, set } from './tune-bits.ts';

type How = LocksNow['how'];
/** What it's called, by what this iPhone opens things with. */
export const lockTitle = (how: How): string => how === 'touch' ? 'Lock with Touch ID' : how === 'code' ? 'Lock with a passcode' : 'Lock with Face ID';
export const AGAINS: readonly { id: Again; label: string }[] = [{ id: 'now', label: 'At once' }, { id: 'minute', label: 'After a minute' }, { id: 'quarter', label: 'After 15 minutes' }, { id: 'closed', label: 'When InFlite’s closed' }];
export const againOf = (v: string | undefined): Again | null => AGAINS.find((a) => a.id === v)?.id ?? null;
export const STAYS = 'What’s locked stays out of Today, search, widgets and notifications until you open it.', ONLY = 'It hides them in this app on this iPhone. It isn’t encryption, and InFlite in a browser isn’t locked.';
const GLYPH: Record<Area, string> = { money: 'money', mail: 'mail', chats: 'chats' };
/** What's said at the end of its row in Settings. */
export const lockEnd = (on: readonly Area[]): string => namesOf(on) || 'Off';
/** Which there are to lock. One that's locked already is always there, so that it can be turned off. */
export const lockable = (o: { on: readonly Area[]; mail: boolean }): Area[] => (['money', 'mail', 'chats'] as const).filter((a) => a !== 'mail' || o.mail || o.on.includes(a));

/** `busy`: a face is being asked for. Nothing moves until the app's answered. */
export interface LockIn { on: readonly Area[]; again: Again; how: How; /** Mail's theirs */ mail: boolean; busy: boolean; notes: Part[] }
export const lockPaper = (o: LockIn): Page => ({ title: lockTitle(o.how), look: 'plain', up: UP, parts: [...o.notes,
  ...list('areas', lockable(o).map((a): Row => ({ id: a, title: namesOf([a]), glyph: GLYPH[a], turn: { id: `lock:${a}`, on: o.on.includes(a), ...(o.busy ? { off: true } : {}) } }))),
  ...set('again', [{ id: 'again', title: 'Lock again', pick: { id: 'lock:again', on: o.again, items: AGAINS.map((a) => ({ ...a })), ...(o.busy || !o.on.length ? { off: true } : {}) } }]),
  { id: 'stays', k: 'say', text: STAYS, quiet: true }, { id: 'only', k: 'say', text: ONLY, quiet: true }] });
