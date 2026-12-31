// Ride: the last one out, over its hills and beside their best round there. Pure.
import type { FitsAsk, FitsMade } from './fits-paper.ts';

export function rideOf(_: FitsAsk): FitsMade { return { part: { id: 'ride', k: 'fitsRide', label: 'Ride', says: 'Ride', waits: true }, does: {} }; }
