// Making an event in Astra: a sheet from the list of them.
import type { ComponentType } from 'preact';

/** `onMade`: with its id. */
export const MakeEvent: ComponentType<{ onMade: (id: string) => void; onClose: () => void }> | null = null;
