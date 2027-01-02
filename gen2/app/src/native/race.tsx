// One race, for the app to draw. It asks for what the web's own page does (../screens/fitness/race.tsx), and opens the same sheets; its pacing is the web's own, whole, in one.
import type { Race } from '@inflite/contract'; import { Sheet } from '@inflite/ui';
import { me, online } from '../data.ts'; import { useNow } from '../parts/now.ts'; import { go } from '../router.ts';
import { Pacing } from '../screens/fitness/pacing.tsx'; import { likeliest } from '../screens/fitness/race.ts'; import { mine, removeRace, useCourse, usePacing, useRace, useRaces, useThatDay, useTheDay } from '../screens/fitness/race-reads.ts'; import { RaceSheet, ResultSheet } from '../screens/fitness/race-sheets.tsx'; import { useFitness } from '../screens/fitness/reads.ts'; import { lookAt } from '../screens/fitness/routes/start.ts';
import { older } from './bits.ts'; import { deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { racePaper, type Press } from './race-paper.ts'; import { Against } from './race-plan-page.tsx'; import { notYet } from './races-paper.ts'; import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const LIST = '/fitness/races', UP = { href: LIST, label: 'Races' };
/** From 14 on, one that's been is held up beside its plan on a page of its own. */
const isPlan = (query: MakerProps['query']): boolean => deep14() && query.show === 'plan';
const Page: Maker = (p) => !me.value || !p.id || Object.keys(p.query).length && !isPlan(p.query) ? <Not say={p.say} wait={false} /> : <Asks key={p.id} {...p} id={p.id} />;
export default Page;
function Asks({ id, ...p }: MakerProps & { id: string }) {
  const r = useRace(id), clock = useNow(), race = r.data?.race; if (mine() && race) return <One {...p} race={race} notes={older(r, online.value, clock)} again={() => r.refresh()} />;
  return <Said say={p.say} paper={!mine() ? notYet(UP) : r.error && !r.waiting ? lost('That race', r.error, online.value, { up: UP }) : undefined} again={() => r.refresh()} />;
}
function Said({ say, paper, again, does = {} }: Pick<MakerProps, 'say'> & { paper: Parameters<typeof usePaper>[1]; again: () => unknown; does?: Parameters<typeof usePaper>[2] }) { usePaper(say, paper, { [AGAIN]: again, ...does }); return null; }
function One({ at, say, query, race: r, notes, again }: MakerProps & { race: Race; notes: ReturnType<typeof older>; again: () => unknown }) {
  const { zone, today, now } = useNow(), shell = useShellSaid(at), { paced, waits } = usePacing(r), { way, route, gone, waiting } = useCourse(r, paced), all = useRaces().data?.races, power = useFitness().data?.numbers?.ftp?.value;
  const seconds = paced?.secs ?? r.target, d = useTheDay(r, way, today), ride = d.riding(seconds ? seconds / 60 : undefined), starts = r.starts ? Date.parse(r.starts) : null, look = ride && starts !== null && d.is === 'yes' ? lookAt(ride, starts) : null, sure = useThatDay(r.result || r.day > today ? null : r.day).data?.activities, its = sure && likeliest(r, sure, way?.distance).sure?.title;
  const { paper, does } = racePaper({ race: r, ...(all ? { all } : {}), today, zone, now, way, ...(route ? { route: { id: route.id, title: route.title } } : {}), gone, waiting, paced, waits, ...(power ? { power } : {}), day: { is: d.is, ...(d.read.data ? { until: d.read.data.until, credit: d.read.data.credit } : {}), ride, look }, ...(its ? { sure: its } : {}), off: !online.value, notes: [...shell, ...notes] });
  // (each says its own paper, so that going from one to the other starts it afresh)
  const been = !!paced && (r.day < today || !!r.result); if (paced && been && isPlan(query)) return <Against say={say} race={r} paced={paced} metres={way?.distance} notes={[...shell, ...notes]} />;
  const press = (p: Press) => () => p === 'pacing' && been && deep14() ? go(`${at}?show=plan`) : p === 'weather' ? d.read.refresh() : p === 'remove' ? tried(() => removeRace(r)).then((x) => { if (x.ok) go(LIST, { replace: true }); })
    : sheet((shut) => p === 'result' ? <ResultSheet race={r} paced={paced} metres={way?.distance} onClose={shut} /> : p === 'pacing' && Pacing ? <Sheet title="How to pace it" onClose={shut}><Pacing race={r.id} /></Sheet> : <RaceSheet race={r} pick={p === 'course'} onClose={shut} onDone={shut} />);
  return <Said say={say} paper={paper} again={again} does={Object.fromEntries(Object.entries(does).map(([id, p]) => [id, press(p)]))} />;
}
