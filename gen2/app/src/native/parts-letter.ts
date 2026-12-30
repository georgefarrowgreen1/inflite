// (can.native 8) What the app's pages for writing an email and adding something are made of. The same in ios/Native/Sums/LetterBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type LetterParts = { id: string } & (
  | { k: 'letter'; says: string }
);
export const LETTER_KINDS: readonly LetterParts['k'][] = ['letter'];
