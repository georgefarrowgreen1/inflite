// (can.native 7) What the app's pages for what they've done, how it's going and their numbers are made of. The same in ios/Native/Sums/DoneBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type DoneParts = { id: string } & (
  | { k: 'outings'; says: string }
);
export const DONE_KINDS: readonly DoneParts['k'][] = ['outings'];
