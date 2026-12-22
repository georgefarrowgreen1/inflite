// "Your passkey is from InFlite's old address": the sheet that signs them in to the older InFlite once. The shell draws it when older.ts asks.
import type { ComponentType } from 'preact';

/** `onDone`: they're here as the same person, so what asked can carry on. `onClose`: not now. */
export type OlderSheet = ComponentType<{ onDone: () => void; onClose: () => void }>;
const Older: OlderSheet | null = null;
export default Older;
