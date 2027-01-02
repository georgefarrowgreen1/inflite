// Whether the app's own page is over this one just now (../native/run.tsx says so): what's read, and what's looked at, is what's on that one. Never true in a browser.
import { signal } from '@preact/signals';
export const underApp = signal(false);
/** Whether the page they're at is made by the app's own maker for it, and this one is never seen: then what InFlite would have to work out for it is asked by that maker alone. Never true in a browser. */
export const appHas = signal(false);
