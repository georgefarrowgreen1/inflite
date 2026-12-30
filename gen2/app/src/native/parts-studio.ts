// (can.native 8) What the app's pages for Astra’s garage, events, times and second screen are made of. The same in ios/Native/Sums/StudioBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type StudioParts = { id: string } & (
  | { k: 'studio'; says: string }
);
export const STUDIO_KINDS: readonly StudioParts['k'][] = ['studio'];
