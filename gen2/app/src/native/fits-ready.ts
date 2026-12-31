// Ready: how ready they are, what that's made of, and two weeks of nights beside what's usual for them. Pure.
import type { FitsAsk, FitsMade } from './fits-paper.ts';

export function readyPageOf(_: FitsAsk): FitsMade { return { part: { id: 'ready', k: 'fitsReady', label: 'Ready', says: 'Ready', waits: true }, does: {} }; }
