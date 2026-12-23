// The recorder's door, at /fitness/record, with nothing round it. The recorder is ./fitness/recorder.tsx. Someone whose training is still
// in the older InFlite is sent there, to the one they have: a ride recorded here would wait on their phone for a Fitness that won't take it yet.
import { load } from '../data.ts'; import type { ScreenProps } from '../router.ts';
import { Opening, Sent, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed } from '../parts/state.tsx';
import { useFitnessHome } from './fitness/reads.ts'; import NotFound from './not-found.tsx';

const RECORDER: Fetch = () => load.quietly(() => import('./fitness/recorder.tsx'));
export default function Record(p: ScreenProps) {
  const home = useFitnessHome(), it = useRoom(home.is === 'here' ? RECORDER : null);
  if (!home.is) return <Opening pane={p.pane}>{home.error && <Failed error={home.error} what="Fitness" onRetry={home.again} />}</Opening>;
  if (home.is === 'older') return <Sent to="/fitness" pane={p.pane} />; return it.room ? <it.room {...p} /> : it.room === null ? <NotFound /> : <Opening pane={p.pane} room={it} />;
}
