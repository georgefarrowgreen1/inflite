// (can.native 7) What the app's pages for planning a route are made of. The same in ios/Native/Sums/PlannerBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export type PlannerParts = { id: string } & (
  | { k: 'planner'; says: string }
);
export const PLANNER_KINDS: readonly PlannerParts['k'][] = ['planner'];
