import type { Area, State } from './index.mjs';
export const answers: Area['answers'], seed: Area['seed'], later: Area['later'], holds: NonNullable<Area['holds']>, ways: Record<string, string>;
export type Kind = 'calendar' | 'notes' | 'people';
export interface Rec { id: string; kind: Kind; title: string; version: number; deleted: boolean; createdAt: number; updatedAt: number; links: { app: string; id?: string; item?: string }[]; text?: string; checklist?: { id: string; text: string; done: boolean }[]; email?: string; phone?: string; details?: string; allDay?: boolean; start?: number; end?: number; startDate?: string; endDate?: string; timezone?: string; [k: string]: unknown }
export interface Action { id: string; title: string; notes: string; dueAt: number | null; notify: boolean; status: 'open' | 'done' | 'deleted'; source: object | null; files: { id: string; version: number }[]; version: number; createdAt: number; updatedAt: number; completedAt: number | null; recurrence: { frequency: string; timezone: string; anchorDay?: number } | null; repetitions: number }
export interface Calendar { id: string; name: string; url: string; timezone: string; version: number; modified: number; synced: number; events: { uid: string; title: string; description?: string; day: string; days?: number; at?: number; mins?: number; weeks?: number }[] }
export function hexOf(words: string): string; export function icsOf(c: Pick<Calendar, 'name' | 'timezone' | 'events'>): string;
/** What one of them can do there, in a test. A thing is named by a word. */
export interface Hands {
  id(word: string): string; get(kind: Kind, word: string): Rec | undefined; action(word: string): Action | undefined; all(kind: Kind): Rec[]; acts(): Action[]; calendars(): Calendar[];
  make(kind: Kind, word: string, title: string, value?: Partial<Rec>, o?: Partial<Rec>): Rec; edit(kind: Kind, word: string, value: Partial<Rec>): Rec; remove(kind: Kind, word: string): void;
  remind(word: string, title: string, o?: Partial<Action>): Action; change(word: string, o: Partial<Action>): Action; calendar(word: string, name: string, events: Calendar['events'], o?: Partial<Calendar>): Calendar; rule(rule: string, level: string): object;
}
export function hands(state: State, who: string): Hands;
/** One of them's diary as rows of the real 1.0's own tables. */
export function rowsOf(state: State, who: string, user: string): string[];
