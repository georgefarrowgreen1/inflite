// Adding training from files: a sheet that lists each as it's read, then hands it to parts/rides.ts, which sends it.
import type { ComponentType } from 'preact';

/** `files`: ones already chosen, or dropped on a Fitness screen. */
export const AddFiles: ComponentType<{ files?: File[]; onClose: () => void }> | null = null;
