// All: today's one answer and what's next, their week and their shape as pictures, and further down a way to everything else there is. Pure.
import type { FitsAsk, FitsMade } from './fits-paper.ts';

export function allOf(_: FitsAsk): FitsMade { return { part: { id: 'all', k: 'fitsAll', label: 'All', says: 'All', waits: true }, does: {} }; }
