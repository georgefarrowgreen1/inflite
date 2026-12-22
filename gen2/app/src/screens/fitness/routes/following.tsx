// Following a route while recording: a part of the recorder's map page, not a page. The recorder owns where someone is; this owns what's said about the route.
import type { ComponentType } from 'preact';
import type { Signal } from '@preact/signals';

/** Where someone was: `at` in ms, `near` how close that is in metres, `speed` in metres a second. */
export interface Fix { at: number; lat: number; lon: number; near: number; speed?: number }
/** `route`: the route's own id. `fixes`: every one so far, the newest last. */
export const Following: ComponentType<{ route: string; fixes: Signal<Fix[]> }> | null = null;
