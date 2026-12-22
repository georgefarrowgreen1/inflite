// What goes round a map: what's said over it and the panel beside it. The map itself is ../map/.
import type { ComponentChildren } from 'preact';

/** What's beside a map, or over its foot on a phone, at one of three heights: ordinary page, first in the reading order, so that everything can be
 *  done from it without the map. `height`: just the first of it, half, or all; without one it looks after its own. It's only its contents until it's made. */
export const MapPanel = ({ label, children }: { label: string; children: ComponentChildren; height?: 'least' | 'half' | 'all'; onHeight?: (to: 'least' | 'half' | 'all') => void }) => <section aria-label={label}>{children}</section>;
