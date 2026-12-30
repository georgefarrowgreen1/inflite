// (can.native 8) What the app's pages for an investment and a company are made of. The same in ios/Native/Sums/InvestBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type InvestParts = { id: string } & (
  | { k: 'invest'; says: string }
);
export const INVEST_KINDS: readonly InvestParts['k'][] = ['invest'];
