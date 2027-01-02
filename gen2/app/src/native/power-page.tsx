// Power, or pace for somebody who runs or swims, and the records, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/power.tsx), and how far back is the same choice, kept in the same place.
import { useMemo, useState } from 'preact/hooks';
import { online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { spanFor } from '../screens/fitness/explore-said.ts';
import { choose, length, useDated, useGoing, useSports } from '../screens/fitness/going.tsx';
import { isLength, type Ridden } from '../screens/fitness/says.ts';
import { older } from './bits.ts';
import { UP, powerPaper, recordsPaper, whereOf, type Since } from './deep-power.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Power: Maker = (p) => deep14() ? <Which {...p} /> : <Not say={p.say} wait={false} />;
export default Power;
type Of = MakerProps & { sport: Ridden; all: ReturnType<typeof useSports> };
const isSport = (s: string | undefined): s is Ridden => s === 'ride' || s === 'run' || s === 'swim', turns = (all: readonly Ridden[], records: boolean): Does => Object.fromEntries(all.map((s) => [`sport:${s}`, () => go(whereOf(s, records), { replace: true, still: true })]));
function Which(p: MakerProps) {
  const all = useSports(), { sport: asked } = p.query, records = p.query.show === 'records', sport = isSport(asked) && (all.sports.includes(asked) || all.waiting) ? asked : all.first ?? all.sports[0] ?? 'ride';
  // (which sport they do has to be known first: a runner is never told that they've no power)
  if (!all.first && all.waiting && !isSport(asked)) return <Early {...p} />; if (!all.first && !all.waiting && !all.sports.length && all.error) return <Early {...p} error={all.error} again={all.refresh} what={records ? 'Your records' : 'Your power'} />;
  return records ? <Best key={`best ${sport}`} {...p} sport={sport} all={all} /> : <Held key={sport} {...p} sport={sport} all={all} />;
}
function Early({ say, error, again, what = '' }: MakerProps & { error?: Parameters<typeof lost>[1]; again?: () => void; what?: string }) { usePaper(say, error ? lost(what, error, online.value, { up: UP }) : undefined, again ? { [AGAIN]: again } : {}); return null; }
function Held({ at, say, sport, all }: Of) {
  const clock = useNow(), { today } = clock, over = length.value, got = useGoing(sport, over), its = useDated('fitness.figures', `figures ${sport}`, { query: { sport, ...spanFor(today) } }), shell = useShellSaid(at), names = useMemo(() => new Map(its.data?.activities.map((a) => [a.id, a.title])), [its.data]), records = all.by[sport].data;
  // (what each ride was called comes when it does, and its day is there till then)
  usePaper(say, got.data ? powerPaper({ sport, sports: all.sports, over, got: got.data, ...(records ? { records } : {}), names, today, notes: [...shell, ...older(got, online.value, clock)] }) : got.error && !got.waiting ? lost(sport === 'ride' ? 'Your power' : 'Your pace', got.error, online.value, { up: UP }) : undefined, {
    [AGAIN]: () => { void got.refresh(); all.refresh(); }, ...turns(all.sports, false), ...Object.fromEntries(['6w', '3m', '6m', '12m'].filter(isLength).map((l) => [`back:${l}`, () => choose(l)])),
  }); return null;
}
function Best({ at, say, sport, all }: Of) {
  const clock = useNow(), [since, set] = useState<Since>('all'), of = useRoute('fitness.records', { query: { sport, since } }), shell = useShellSaid(at);
  usePaper(say, of.data ? recordsPaper({ sport, sports: all.sports, since, records: of.data, today: clock.today, notes: [...shell, ...older(of, online.value, clock)] }) : of.error && !of.waiting ? lost('Your records', of.error, online.value, { up: UP }) : undefined, { [AGAIN]: () => of.refresh(), ...turns(all.sports, true), since: (v) => { if (v === 'all' || v === 'year' || v === '90') set(v); } }); return null;
}
