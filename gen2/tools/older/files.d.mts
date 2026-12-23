import type { Area, State } from './index.mjs';
export const answers: Area['answers'], seed: Area['seed'], later: Area['later'], holds: NonNullable<Area['holds']>, ways: Record<string, string>;
export type Has = string | Uint8Array | { n: number; size: number };
export interface Node { id: string; parentId: string | null; kind: 'file' | 'folder'; name: string; mime: string; size: number; has?: Has; createdAt: number; modifiedAt: number; version: number; favourite?: boolean; trashed?: number; pending?: boolean; history?: { id: string; size: number; mime: string; createdAt: number; version: number; has: Has }[] }
export type Colour = 'plum' | 'sea' | 'moss' | 'dusk';
export function idOf(who: string, word: string): string; export function bytesOf(has: Has): Uint8Array<ArrayBuffer>; export function photoOf(colour: Colour): Uint8Array<ArrayBuffer>;
/** What one of them can do there, in a test. */
export interface Hands {
  get(id: string): Node | undefined; all(): Node[]; folder(word: string, name: string, o?: Partial<Node>): Node; file(word: string, name: string, mime: string, has: Has, o?: Partial<Node>): Node;
  replace(id: string, has: Has, o?: Partial<Node>): Node; rename(id: string, name: string): Node; move(id: string, parentId: string | null): Node; favourite(id: string, on?: boolean): Node; trash(id: string): void; restore(id: string): Node; photo(colour: Colour | Uint8Array | null, when?: number): void;
}
export function hands(state: State, who: string): Hands;
type Answer = { s: number; j: unknown };
export function seedFiles(o: { ask(path: string, options?: object): Promise<Answer>; good(what: string, answer: Answer): unknown; op(): string; account?: string }): Promise<void>;
