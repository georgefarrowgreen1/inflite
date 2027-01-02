// How it's going while Astra's being opened (ride.tsx), for whoever else draws that: the iPhone app's own page (native/ride-page.tsx).
import { signal } from '@preact/signals';
import type { CantOpen, Told } from './host.ts';

export interface Opening { garage: boolean; told: Told | null; wrong: CantOpen | Error | null; /** nothing's come for a while */ late: boolean; again(): void }
export const opening = signal<Opening | null>(null);
