// (can.native 8) What the app's pages for finding things, a file, a space and the bin are made of. The same in ios/Native/Sums/KeptBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type KeptParts = { id: string } & (
  | { k: 'kept'; says: string }
);
export const KEPT_KINDS: readonly KeptParts['k'][] = ['kept'];
