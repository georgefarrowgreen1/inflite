import { readFileSync } from 'node:fs'; import { newKeys, newAccountKey, mineOf, type About, type Mine } from '../src/index.ts'; import { ECDH, importPair, type PrivateJwk } from '../src/pairs.ts'; import type { FileKind, GroupMeta, Meta } from '../src/chat-gen1.ts';
export type Who = 'maya' | 'tom' | 'ada';
export interface Vectors {
  people: Record<Who, { id: string; key: string; jwk: PrivateJwk }>;
  gen1: { pairs: { meta: Meta; sealed: string; says: object }[]; groups: { meta: GroupMeta; body: string; boxes: Record<Who, string>; says: object }[]; files: { id: string; kind: FileKind; k: string; iv: string; data: string; plain: string }[]; safety: { of: Who[]; digits: string[] } };
  now: { from: Who; said: { about: About; k: string; body: string; wraps: Record<string, string>; what: object }[]; kept: { name: string; version: number; box: string; what: object };
    file: { chat: string; file: string; k: string; data: string; plain: string }; list: { chat: string; n: number; hash: string }; safety: { of: Who[]; digits: string[] } };
}
/** An example of everything Chat locks, by tools/chat-vectors.mjs: `gen1` by the first generation's own file, `now` from docs/keys.md with nothing of this package. */
export const chat = JSON.parse(readFileSync(new URL('./chat-vectors.json', import.meta.url), 'utf8')) as Vectors;
export const pairOf = (who: Who) => importPair(chat.people[who].jwk, ECDH);
export const mineAs = async (who: Who): Promise<Mine> => mineOf(await pairOf(who));
/** Somebody new, with a Chat key of their own. */
export const someone = async (): Promise<Mine> => mineOf((await newKeys(newAccountKey(), 1)).box);
