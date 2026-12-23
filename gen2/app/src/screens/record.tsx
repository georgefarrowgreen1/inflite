// The recorder's door, at /fitness/record, with nothing round it. The recorder is ./fitness/recorder.tsx. Someone whose training is still
// in the older InFlite is sent there, to the one they have: a ride recorded here would wait on their phone for a Fitness that won't take it yet.
// One of theirs that's on, or isn't saved yet, is always reached, whatever can or can't be asked just then and wherever their training is now: there's no other way to it.
import { useEffect, useState } from 'preact/hooks';
import { say } from '@inflite/ui';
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
/** Nothing in InFlite leads them here, but a link or an address may: they're told why they've been taken somewhere else. */
function Older({ pane }: { pane: boolean }) { useEffect(() => say('Recording is in the older Fitness until yours is brought here'), []); return <Sent to="/fitness" pane={pane} />; }
export default function Record(p: ScreenProps) {
  const home = useFitnessHome(), riding = useRiding(), is = riding ? 'here' : riding === null ? null : home.is, it = useRoom(is === 'here' ? RECORDER : null);
  if (!is) return <Opening pane={p.pane}>{home.error && <Failed error={home.error} what="Fitness" onRetry={home.again} />}</Opening>;
  if (is === 'older') return <Older pane={p.pane} />; return it.room ? <it.room {...p} /> : it.room === null ? <NotFound /> : <Opening pane={p.pane} room={it} />;
}
