// What Where it comes from asks InFlite for, and what it changes. In one place, with a connection's own page (parts/fit/from.tsx).
import type { FitSettings } from '@inflite/contract';
import { call, refresh, useRoute } from '../../data.ts';
import type { Told } from './sources-said.ts';

/** What each has given, one by one. Undefined until InFlite has said: the screens do without it. */
export const useTold = (on: boolean): Told[] | undefined => useRoute('fitness.sources', on ? {} : null, { fresh: 60e3 }).data?.sources;
/** Has those that couldn't be read asked for again. */
export const askAgain: ((source: string) => Promise<unknown>) | null = async (source) => { await call('fitness.sources.again', { params: { source } }); await refresh((_, service) => service === 'core'); };
/** One thing chosen, laid over what's there this moment: it may have been changed on another device. */
export async function choose(settings: Partial<FitSettings>): Promise<void> { const { version } = await call('fitness.get', {}); await call('fitness.set', { body: { version, settings } }); await refresh((_, service) => service === 'core'); }
