// Whether the app's own page is over this one just now (../native/run.tsx says so): what's read, and what's looked at, is what's on that one. Never true in a browser.
import { signal } from '@preact/signals';
export const underApp = signal(false);
