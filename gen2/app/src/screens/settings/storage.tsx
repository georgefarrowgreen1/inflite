// How much room there is, what takes it, and what's kept on this device.
import type { Section, Told } from '../settings.tsx';

export const Storage: Section | null = null;
/** For its row in Settings. How much of it is used: '340 MB of 1 GB'. */
export const useStorage = (_on: boolean): Told => null;
