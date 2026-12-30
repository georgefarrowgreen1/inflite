// (can.native 7) What the app's pages for races, bikes and shoes, and friends are made of. The same in ios/Native/Sums/KitBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type KitParts = { id: string } & (
  | { k: 'gear'; says: string }
);
export const KIT_KINDS: readonly KitParts['k'][] = ['gear'];
