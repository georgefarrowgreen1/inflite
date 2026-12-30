// What the app's pages for connections, signing in, storage and the look say alike. Pure.
import type { Act, Part } from './paper.ts';
import type { TuneRow } from './parts-tune.ts';

/** Rows on a card, where there are any, or something to add to it. */
export const set = (id: string, rows: TuneRow[], o: { title?: string; says?: string; ends?: Act[] } = {}): Part[] => { const { ends, title, says } = o; return rows.length || ends?.length ? [{ id, k: 'set', ...(title ? { title } : {}), ...(says ? { says } : {}), rows, ...(ends?.length ? { ends } : {}) }] : []; };
export const UP = { href: '/settings', label: 'Settings' };
/** With no connection nothing's changed, and it says so in the web's own words. */
export const NEEDS = (what: string, off: boolean): Part[] => off ? [{ id: 'needs', k: 'say', text: what, quiet: true }] : [];
