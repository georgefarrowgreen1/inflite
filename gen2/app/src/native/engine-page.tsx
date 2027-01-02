// What they can hold for an hour, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/engine.tsx), and opens the same sheet for a goal. With ?show=beats it's watts at the same heartbeat.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../data.ts';
import { GoalSheet } from '../parts/fit/goal-sheet.tsx';
import { held } from '../parts/fit/goals.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { LONG } from '../screens/fitness/engine.tsx';
import { useDated, useGoing, useSports } from '../screens/fitness/going.tsx';
import { afterTwoHours, hourName } from '../screens/fitness/says.ts';
import { older } from './bits.ts';
import { ENGINE, beatsPaper, enginePaper, whatOf, type Long } from './deep-engine.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Engine: Maker = (p) => !deep14() ? <Not say={p.say} wait={false} /> : p.query.show === 'beats' ? <Beats {...p} /> : <Hold {...p} />;
export default Engine;
const again = () => { void refresh((n) => n.startsWith('fitness.') || n.startsWith('goals.')); };
function Beats({ at, say }: MakerProps) {
  const clock = useNow(), got = useGoing('all', '12m'), shell = useShellSaid(at);
  usePaper(say, got.data ? beatsPaper({ got: got.data, today: clock.today, notes: [...shell, ...older(got, online.value, clock)] }) : got.error && !got.waiting ? lost('This', got.error, online.value, { up: { href: ENGINE, label: 'What you can hold' } }) : undefined, { [AGAIN]: () => got.refresh() }); return null;
}
function Hold({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, got = useGoing('all', '12m'), fit = useRoute('fitness.get', {}), n = useRoute('fitness.numbers', {}), all = useSports(), shell = useShellSaid(at), [busy, set] = useState(false), g = got.data, suggest = n.data?.suggest ?? null, its = (fit.data?.goals ?? []).filter((x) => held(x.kind)), known = fit.data?.numbers;
  const rides = useDated('fitness.activities', 'long rides', { query: { sport: 'ride', from: addDays(today, -182), sort: 'distance', limit: 10 } }), far = rides.data?.activities.find((a) => a.minutes >= LONG && a.how === 'power' && a.recorded), one = useRoute('fitness.activity', far ? { params: { id: far.id } } : null), s = one.data && g && afterTwoHours(one.data, g.curve.find((c) => c.at === 1200)?.value ?? 0, today);
  const long: Long | null | undefined = s && far ? { ...s, id: far.id, title: far.title } : rides.data && (!far || one.data) ? null : undefined;
  const use = async () => { if (!suggest || busy) return; set(true); try { const r = await tried(() => call('fitness.number.set', { params: { what: suggest.what, day: today }, body: { value: suggest.value } })); if (r.ok) { again(); if (suggest.what === 'ftp' || suggest.what === 'run') pass(`It’s ${hourName(suggest.what, suggest.value)} from today`); } } finally { set(false); } };
  // (somebody with no number of their own may only run: which it is has to be known before they're told of watts)
  const early = g && !whatOf(g, today) && all.waiting;
  usePaper(say, g && !early ? enginePaper({ got: g, ...(fit.data ? { goals: fit.data.goals } : {}), suggest, feet: all.sports.length > 0 && !all.sports.includes('ride'), ...(long === undefined ? {} : { long }), online: online.value && !busy, today, notes: [...shell, ...older(got, online.value, clock)] }) : got.error && !got.waiting ? lost('What you can hold', got.error, online.value, { up: { href: '/fitness/progress', label: 'Progress' } }) : undefined, {
    [AGAIN]: () => { void got.refresh(); void fit.refresh(); void rides.refresh(); }, use, ...Object.fromEntries(['new', ...its.map((x) => x.id)].map((id) => [`goal:${id}`, () => { const was = its.find((x) => x.id === id); sheet((shut) => <GoalSheet {...(was ? { was } : {})} kinds={known?.weight ? ['ftp', 'kilo'] : ['ftp']} {...(known?.ftp ? { ftp: known.ftp.value } : {})} onClose={shut} />); }])),
  }); return null;
}
