// Money's amounts, hidden: every one of them is dots, on each page of Money's and each sheet, till they ask to see them (what's done to a page for that is in ./money-alike.ts).
import { signal } from '@preact/signals';
import { me } from '../data.ts';
import { deep14 } from './here.ts';
import type { Does } from './made.ts';
import { hiding } from './money-alike.ts';
import { veiling } from './near-over.ts';
import type { Page } from './page-bits.ts';

/** They've asked to see them, for as long as the app's open. */
const shown = signal(false);
/** Whether every amount is dots, as they've chosen for Money. An app from before 14 has no way to show them again, so it's as it was there. */
export const hides = (): boolean => deep14() && !!me.value?.day?.off?.includes('money') && !shown.value;
// (a sheet that's read is looked at again, as nothing on it has changed)
const showing: Does = { amounts: () => { shown.value = true; dispatchEvent(new Event('mapped')); } };
/** And every sheet of Money's, the web's own among them, whatever page it's over. */
veiling({ sheet: (sheet, over) => over.matches('[data-of="money"]') && hides() ? hiding(sheet) : sheet, does: showing });
/** What's said of a page of Money's: with its amounts hidden where they're to be. */
export const hidden = <P extends Page | null | undefined>(page: P, does: Does): [P, Does] => page && hides() ? [hiding(page) as P, { ...does, ...showing }] : [page, does];
