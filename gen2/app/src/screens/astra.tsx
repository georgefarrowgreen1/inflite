// Astra's door. Its screens are in ./astra/. While someone's Astra is still in the older InFlite they ride in that one, in its
// frame, and any other address of the new one leads there.
import type { ScreenProps } from '../router.ts';
import { Opening, Sent, useHome, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed } from '../parts/state.tsx'; import NotFound from './not-found.tsx';

const OLDER: Fetch = () => import('./fitness/older/fitness.tsx'), FRONT: Fetch = () => import('./astra/home.tsx'), ride: Fetch = () => import('./astra/ride.tsx');
/** By what the address says it `is` (router.ts). */
const ROOMS: Record<string, Fetch> = { ride, garage: ride, events: () => import('./astra/events.tsx'), event: () => import('./astra/event.tsx'), times: () => import('./astra/times.tsx'), phone: () => import('./astra/phone.tsx'), mac: () => import('./astra/mac.tsx') };

export default function Astra(p: ScreenProps) {
  const { is } = p.params, home = useHome('astra.home'), front = useRoom(home.is === 'here' ? FRONT : null);
  // (until its front page has been made there's nowhere new to go)
  const here = home.is === 'here' && front.room !== null, room = useRoom(here && is ? ROOMS[is]! : null), older = useRoom(home.is && !here ? OLDER : null);
  if (!home.is) return <Opening pane={p.pane}>{home.error && <Failed error={home.error} what="Astra" onRetry={home.again} />}</Opening>;
  if (!here) return is ? <Sent to="/astra" pane={p.pane} /> : older.room ? <older.room {...p} params={{ rest: 'astra' }} /> : <Opening pane={p.pane} room={older} />;
  const it = is && front.room ? room : front; return it.room ? <it.room {...p} /> : it.room === null ? <NotFound /> : <Opening pane={p.pane} room={it} />;
}
