// Whether the page that's open is only covered (./veil.tsx), as InFlite hasn't said for 30 days that it's still them and something typed on it would have gone.
import { signal } from '@preact/signals';
export const veiled = signal(false);
