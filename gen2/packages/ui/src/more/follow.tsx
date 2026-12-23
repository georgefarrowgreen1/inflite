// Following a route, as it's read at arm's length: the map, what's next in one line, three figures, and buttons for a glove. It's what's beside the
// readings on a RideScreen (./ride.tsx), and comes with the page that shows it ('@inflite/ui/more/follow.tsx').
import type { ComponentChildren } from 'preact';
import { Waiting } from '../base.tsx';
import { Reading, type RideReading } from './ride.tsx';

export type FollowTurn = 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left' | 'sharp-right' | 'back' | 'roundabout';
/** Each to the left: one to the right is the same, turned over. */
const LEFT = { left: 'M19 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5', 'slight-left': 'M16 21v-6a5 5 0 0 0-1.5-3.5L7 4M7 11V4h7', 'sharp-left': 'M17 21V8a3 3 0 0 0-5.2-2L5 14M5 7v7h7' }, OTHER = { back: 'M17 21V9a5 5 0 0 0-10 0v9M3 14l4 4 4-4', roundabout: 'M12 21.5V15M6.5 9.5a5.5 5.5 0 1 0 11 0 5.5 5.5 0 1 0-11 0M10.5 1.5 13.5 4l-3 2.5' };
const Turn = ({ way }: { way: FollowTurn }) => { const left = way.replace('right', 'left'); return <svg class="i-follow-turn" viewBox="0 0 24 24" aria-hidden="true" data-over={left !== way || undefined}><path d={left in LEFT ? LEFT[left as keyof typeof LEFT] : OTHER[way as keyof typeof OTHER]} /></svg>; };

/** `main` is as large as it can be on its line, `over` and `under` are smaller, and `turn` is drawn beside them. `off`: they've left it. */
export interface FollowSays { over?: string; main: string; under?: string; turn?: FollowTurn; off?: boolean }
type Props = { /** nothing to show yet, and this is what's coming */ opening: string } | { opening?: undefined; map: ComponentChildren; says: FollowSays; figures?: RideReading[]; /** the one thing to do about it */ act?: ComponentChildren; /** what's always there: two buttons and a round one */ does?: ComponentChildren; /** what's just happened, for a screen reader: the line itself changes too often to be read out */ told?: string };
export function Follow(p: Props) {
  if (p.opening !== undefined) return <div class="i-follow" data-opening><Waiting lines={4} label={p.opening} /></div>; const { over, main, under, turn, off } = p.says;
  return <div class="i-follow"><div class="i-follow-map">{p.map}</div><div class="i-follow-by"><div class="i-follow-card" data-off={off || undefined}><div class="i-follow-says">{turn && <Turn way={turn} />}<p>{over && <><small>{over}</small>{' '}</>}<b style={{ '--n': [...main].length }}>{main}</b>{under && <>{' '}<small>{under}</small></>}</p></div>
    {!!p.figures?.length && <ul class="i-follow-figs">{p.figures.map((r, i) => <li key={i}><Reading {...r} size="cell" /></li>)}</ul>}</div>{p.act && <div class="i-follow-act">{p.act}</div>}{p.does && <div class="i-follow-does">{p.does}</div>}</div><p class="i-sr" role="status">{p.told}</p></div>;
}
/** Read once, before the first time. What's recording goes on behind it. */
export const FollowNote = ({ title, children, does }: { title: string; children: ComponentChildren; does: ComponentChildren }) => <section class="i-follow-note" aria-label={title}><h2>{title}</h2>{children}{does}</section>;
