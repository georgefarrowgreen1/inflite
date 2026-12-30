// (can.native 8) What the app's pages for the rain map, about a chat and the first time are made of. The same in ios/Native/Sums/LateBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type LateParts = { id: string } & (
  | { k: 'late'; says: string }
);
export const LATE_KINDS: readonly LateParts['k'][] = ['late'];
