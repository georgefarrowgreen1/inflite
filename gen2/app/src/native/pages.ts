// Which file makes each page the app draws. One each, so that only what's looked at is fetched.
import type { NATIVE } from './paper.ts';
import type { Maker } from './made.ts';

export const PAGES: Partial<Record<(typeof NATIVE)[number], () => Promise<{ default: Maker }>>> = {
};
