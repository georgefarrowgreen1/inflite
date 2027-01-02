// The app's side of InFlite, begun: it's told nothing till a sheet that's open can be covered as something's locked. They come together, so there's never one without the other.
import { begin as talk } from '../native.ts';
import { coverSheets } from './locks-over.tsx';

/** Once, by main.tsx, and only in the app. */
export function begin(): void { coverSheets(); talk(); }
