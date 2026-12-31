// Power: the most they can hold for each of six lengths, beside the most it could be, and the session that would help most. A runner's six are distances. Pure.
import type { FitsAsk, FitsMade } from './fits-paper.ts';

export function powerOf(_: FitsAsk): FitsMade { return { part: { id: 'power', k: 'fitsPower', label: 'Power', says: 'Power', waits: true }, does: {} }; }
