// A ride someone's shared with a space: who, how far, and what's been said about it. On Friends, and on the space's own page.
import type { ComponentType } from 'preact';

/** As share.list gives it: never where it began, or anyone's heart rate. */
export interface OutingOf { id: string; space: string; by: { account: string; name: string }; name: string; sport: string; day: string; minutes: number; distance?: number; climb?: number; indoor: boolean; shape?: string; words: string; kudos: { count: number; mine: boolean; names: string[] }; comments: number; mine: boolean; at: string }
export const Outing: ComponentType<{ of: OutingOf }> | null = null;
