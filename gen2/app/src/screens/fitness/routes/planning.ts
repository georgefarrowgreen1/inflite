// What the planner (./plan.tsx) is in the middle of, for the iPhone app's own page for it (../../../native/planner.tsx). There's one planner, and this is it: the
// app's page shows what's here and presses what's here, so nothing's planned twice. Light, as it goes with both.
import { signal } from '@preact/signals';
import type { MapProps } from '@inflite/ui/map/map.tsx'; import { drawElsewhere } from '@inflite/ui/map/seen.ts'; import type { By, RouteWay, Stop } from '@inflite/fit/route/route.ts';
import { load } from '../../../data.ts'; import type { Found as Picked } from '../../../parts/pick.tsx';
import type { Draft, Found, Refused, Way } from './draft.ts';

export interface Planning {
  title: string; draft: Draft; found: Found | null; /** what's found is what's asked for */ right: boolean; /** there's one to show, though it may be what was there before */ shown: boolean;
  busy: { loop: boolean; waking?: boolean } | null; /** why there's none, said of the places as they are */ no: (Refused & { again?: 'asked' | 'others' }) | null;
  /** all that's on the map, and what a finger does to it */ chart: MapProps; way: RouteWay | null; picked: string | null; note: string; tip: string;
  /** steps to go back on, and to do again */ before: boolean; after: boolean; known: Picked[]; home: boolean; roads: Record<By, [name: string, said: string]>;
  minutes: (w: Way) => number; own: boolean; /** what it's called */ name: string; /** as it would be kept, for its weather and what's beside it */ kept: RouteWay | null; ride?: { id: string; sport: string }; change: boolean; moved: boolean; newer: boolean;
  /** what's worth knowing before it's begun: whose it is, and that it's from a file */ why?: string; file: boolean; stops: Stop[]; about?: string;
  does: {
    undo(): void; redo(): void; locate(): void; /** somewhere by name, where the map can't be pressed for it */ placed(p: Picked): void; /** from here to there, which is looked for at once */ goTo(p: Picked): void; /** how long a loop, and one's looked for */ far(metres: number | null): void;
    draft(f: (d: Draft) => Draft, as?: string): void; look(view: MapProps['view']): void; pick(id: string | null): void; hush(): void; choose(i: number): void; ask(): void; others(): void; again(): void; halt(): void; over(): void; turn(): void; stop(s: Stop): void; stopped(all: Stop[]): void; found(all: Stop[]): void;
    /** the id it's kept by, or nothing where it couldn't be */ keep(another?: boolean): string | undefined;
  };
}
/** Null while it's opening. 'else': there's something to ask or to say first, which the web's own page does. */
export const planning = signal<Planning | 'else' | null>(null);
/** The app draws it, so a loop that's been changed is looked for again by itself: there's no button to scroll down to, and it can be stopped. */
export const drives = signal(false);

/* ---- one map, and not two ---- */
const HOLD = 'planner'; let wait: ReturnType<typeof setTimeout> | undefined;
/** The app's own page is on its way, so the land isn't drawn here. If it doesn't come, it is. */
export async function holdMap(): Promise<void> { const { hello } = await load.quietly(() => import('../../../native.ts')), h = hello.value; if (h?.native !== 'on' || (h.can.native ?? 0) < 7) return; drawElsewhere(true, HOLD); clearTimeout(wait); wait = setTimeout(() => drawElsewhere(false, HOLD), 7000); }
/** `app`: its map's the one there is. */
export function mapIs(app: boolean): void { clearTimeout(wait); drives.value = app; drawElsewhere(app, HOLD); }
