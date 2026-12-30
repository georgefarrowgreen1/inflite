// (can.native 8) What the app's pages for connections, signing in, storage and the look are made of. The same in ios/Native/Sums/TuneBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type TuneParts = { id: string } & (
  | { k: 'tune'; says: string }
);
export const TUNE_KINDS: readonly TuneParts['k'][] = ['tune'];
