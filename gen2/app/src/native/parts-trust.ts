// (can.native 8) What the app's pages for jobs, what Ask remembers and what it checked are made of. The same in ios/Native/Sums/TrustBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type TrustParts = { id: string } & (
  | { k: 'trust'; says: string }
);
export const TRUST_KINDS: readonly TrustParts['k'][] = ['trust'];
