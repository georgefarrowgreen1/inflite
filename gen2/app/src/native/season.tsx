// Their season, for the app to draw. It asks for what the web's own page does (../screens/fitness/season.tsx), and what if by the same sums as its page for that.
import { useState } from 'preact/hooks';
import { call, changes, me, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { AwaySheet, StretchSheet } from '../screens/fitness/off.tsx';
import { mine } from '../screens/fitness/race-reads.ts';
import { RaceSheet } from '../screens/fitness/race-sheets.tsx';
import { breakId, setBreak, useFitness, useFitnessHome, useSeason, useTraining, useTry } from '../screens/fitness/reads.ts';
import { linesOf, mondayOf } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { glassy, useScene, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { askOf, climbOf, seasonPaper, type If, type Press } from './season-paper.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Season: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || Object.keys(p.query).length || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Year {...p} />; };
export default Season;
function Year({ at, say }: MakerProps) {
  const clock = useNow(), { today, zone } = clock, r = useSeason(), s = r.data?.season, w = useTraining(mondayOf(today)), f = useFitness(), shell = useShellSaid(at), [trying, tries] = useState<If | null>(null), [busy, set] = useState(false), [id, fresh] = useState(breakId), it = useTry(trying && online.value ? { do: 'break', ...askOf(trying, today) } : null), then = it.ready ? it.of : null, scene = useScene('ridge', s ? { climb: climbOf(s, then?.season) } : undefined);
  const got = s && seasonPaper({ s, trying, tried: then, ...(it.error ? { tryFailed: it.error.message } : {}), week: w.data ? linesOf(w.data, zone, today, changes.value) : null, weekLost: !!w.error && !w.waiting, race: f.data?.race ?? null, today, online: online.value, busy, owner: mine(), notes: [...shell, ...older(r, online.value, clock)], ...(scene ? { scene } : {}), glass: glassy(), whole: whole() });
  const press = (p: Press) => async (value?: string) => {
    if (p === 'if') return tries(value === 'off' || value === 'ill' ? value : null); if (p === 'week') return w.refresh(); if (p === 'away') return sheet((shut) => <AwaySheet onClose={shut} />); if (p === 'race') return sheet((shut) => <RaceSheet onClose={shut} onDone={shut} />);
    if (p === 'real') { if (busy) return; set(true); try { if ((await tried(() => setBreak(askOf('off', today), null, 'Your season’s changed', id))).ok) { tries(null); fresh(breakId()); } } finally { set(false); } return; }
    if (p.is === 'race') { const x = await tried(() => call('races.get', { params: { id: p.id } })); return x.ok ? sheet((shut) => <RaceSheet race={x.got.race} onClose={shut} onDone={shut} removes={!mine()} />) : undefined; } const of = s?.breaks.find((b) => b.id === p.id); return of && sheet((shut) => <StretchSheet of={of} onClose={shut} />);
  };
  const does: Does = { [AGAIN]: () => r.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([k, p]) => [k, press(p)])) }; usePaper(say, got?.paper ?? (r.error && !r.waiting ? lost('Your season', r.error, online.value, { up: { href: '/fitness', label: 'Fitness' }, ...(scene ? { scene } : {}) }) : undefined), does); return null;
}
