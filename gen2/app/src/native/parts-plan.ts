// (can.native 7) What the app's pages for their plan, the workouts and one of those are made of. The same in ios/Native/Sums/PlanBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type PlanParts = { id: string } & (
  | { k: 'skyline'; says: string }
);
export const PLAN_KINDS: readonly PlanParts['k'][] = ['skyline'];
