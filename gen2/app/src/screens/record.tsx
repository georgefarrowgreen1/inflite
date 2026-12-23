// The recorder's door, at /fitness/record, with nothing round it. The recorder is ./fitness/recorder.tsx. Someone whose training is still
// in the older InFlite is sent there, to the one they have: a ride recorded here would wait on their phone for a Fitness that won't take it yet.
// One of theirs that's on, or isn't saved yet, is always reached, whatever can or can't be asked just then and wherever their training is now: there's no other way to it.
import { useEffect, useState } from 'preact/hooks';
import { load, me } from '../data.ts'; import type { ScreenProps } from '../router.ts';
import { Opening, Sent, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed } from '../parts/state.tsx';
import { useFitnessHome } from './fitness/reads.ts'; import NotFound from './not-found.tsx';

const open = () => { try { return localStorage.getItem('inflite:ride'); } catch { return null; } };
/** Null until it's known whose it is: it may be waiting for somebody else. */
function useRiding(): boolean | null {
  const [id] = useState(open), [is, set] = useState<boolean | null>(id ? null : false), who = me.value?.account;
  useEffect(() => { let on = true; if (id && who) void load.quietly(() => import('../parts/rides.ts')).then((r) => r.isRideOf(id, who)).catch(() => false).then((yes) => { if (on) set(yes); }); return () => { on = false; }; }, [id, who]); return is;
}
const RECORDER: Fetch = () => load.quietly(() => import('./fitness/recorder.tsx'));
export default function Record(p: ScreenProps) {
  const home = useFitnessHome(), riding = useRiding(), is = riding ? 'here' : riding === null ? null : home.is, it = useRoom(is === 'here' ? RECORDER : null);
  if (!is) return <Opening pane={p.pane}>{home.error && <Failed error={home.error} what="Fitness" onRetry={home.again} />}</Opening>;
  if (is === 'older') return <Sent to="/fitness" pane={p.pane} />; return it.room ? <it.room {...p} /> : it.room === null ? <NotFound /> : <Opening pane={p.pane} room={it} />;
}
