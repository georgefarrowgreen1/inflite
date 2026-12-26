// The plan a link leads to. Pure.
import type { Plan } from './records.ts';

/** The plan with that id, or the one that was made in its place: a plan never changes, so what an old link leads to is what it has become, to be read again. */
export const planAt = (plans: readonly Plan[], id: string): Plan | undefined => plans.find((p) => p.id === id && p.state !== 'dismissed') ?? plans.find((p) => p.was?.includes(id)) ?? plans.find((p) => p.id === id);
