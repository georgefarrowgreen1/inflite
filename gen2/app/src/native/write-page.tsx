// A workout of their own, written in the app from 14 on. What's on this device of it, and keeping it, are the web's own (../screens/fitness/writing.ts). An app from before is left to the web's page, as it was.
import { useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { spareId } from '@inflite/ui/more/written.ts';
import { online } from '../data.ts';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { whichOf, type WorkoutDraft } from '../screens/fitness/workout-draft.ts';
import { sportsFor } from '../screens/fitness/writing-words.ts';
import { useBegun, useWriting, type Begun } from '../screens/fitness/writing.ts';
import { did, goneWriting, writePaper, type Press } from './deep-write.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Write: Maker = (p) => { const { is } = useFitnessHome(), which = whichOf(p.query); return !deep14() || is === 'older' ? <Not say={p.say} wait={false} /> : <Begin key={`${which} ${p.query.file ?? ''}`} {...p} />; };
export default Write;
function Begin(p: MakerProps) { const b = useBegun(p.query); return b.is === 'here' ? <Writing {...p} which={whichOf(p.query)} first={b.first} again={b.again} /> : <Wait say={p.say} of={b} />; }
const Wait = ({ say, of }: { say: MakerProps['say']; of: Exclude<Begun, { is: 'here' }> }) => { usePaper(say, of.is === 'gone' ? goneWriting() : of.is === 'failed' ? lost('This workout', of.error, online.value, { up: { href: '/fitness/workouts', label: 'Workouts' } }) : undefined, { [AGAIN]: () => { if (of.is === 'failed') of.again(); } }); return null; };
function Writing({ at, say, which, first, again }: MakerProps & { which: string; first: WorkoutDraft; again: boolean }) {
  const w = useWriting(which, first, again), { d, set } = w, [on, pick] = useState<string | null>(null), [typed, type] = useState<Record<string, string>>({}), notes = useShellSaid(at), used = useRef(0), now = useRef(w); now.current = w;
  const got = writePaper({ d, on, typed, used: w.used, tried: w.tried, old: w.old, online: online.value, busy: !!w.doing.busy, error: w.doing.error?.message ?? null, sports: sportsFor(d, first), notes });
  const press = (p: Press) => (value = '') => {
    if (p === 'keep') return w.doing.busy ? undefined : w.keep(); if (p === 'afresh') { pick(null); type({}); return w.afresh(); }
    // (a number that's been a step's isn't another's: Undo may bring it back)
    const n = Math.max(used.current + 1, Number(spareId(d.steps).slice(1))), r = did(d, p.do, value, on, n); if (!r) return; if (r.patch.steps) used.current = Math.max(used.current, Number(spareId(r.patch.steps).slice(1)) - 1);
    type(p.do.startsWith('step:') || p.do === 'rep:times' ? ['step:long', 'step:from', 'step:to', 'rep:times'].includes(p.do) ? { [p.do]: value } : {} : {}); if (r.on !== undefined) pick(r.on); if (Object.keys(r.patch).length) set(r.patch);
    const { out } = r; if (out) pass(`${out.what} is taken out`, () => { now.current.set({ steps: out.back(now.current.d.steps) }); });
  };
  const does: Does = Object.fromEntries(Object.entries(got.does).map(([k, p]) => [k, press(p)])); usePaper(say, got.paper, does); return null;
}
