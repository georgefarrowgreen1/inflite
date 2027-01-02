// One session, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/session.tsx) and does the same with it; an app from before is left to that one, as it was.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { wayOf } from '@inflite/fit/route/route.ts';
import { changes, load, me, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { Asked, menuOf, type Ask } from '../screens/fitness/change.tsx';
import { move, useAstra, useFitness, useFitnessHome, usePlan, useSession, useSources, waits } from '../screens/fitness/reads.ts';
import { routeSaid } from '../screens/fitness/route.ts';
import type { RouteItem } from '../screens/fitness/routes/keeping.ts';
import { giveRoute, useRouteOf } from '../screens/fitness/routes/used-by.ts';
import { indoors, startOf } from '../screens/fitness/starts.ts';
import { mondayOf, placed, sendSaid, spotsOf, strengthAfter } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { goneSession, sessionPaper, type Press } from './deep-session.ts';
import { deep14, insides } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Session: Maker = (p) => { const { is } = useFitnessHome(); return !deep14() || is === 'older' ? <Not say={p.say} wait={false} /> : <Whole {...p} />; };
export default Session;
function Whole({ at, id = '', say }: MakerProps) {
  const of = useSession(id), f = useFitness(), clock = useNow(), { zone, today, now } = clock, sources = useSources(), astra = useAstra(), route = useRouteOf(id), shell = useShellSaid(at), d = of.data, s = d && (placed(d.session, changes.value, zone) ?? d.session), from = mondayOf(s?.day ?? today), week = usePlan(from, addDays(from, 7));
  // (taken out here, or found to have gone)
  const gone = !!d && changes.value.get(id)?.item === null || of.error?.code === 'not_found' && !(d && changes.value.has(id)), ahead = !!s && s.state === 'planned' && s.day >= today, missed = !!s && !ahead && (s.state === 'missed' || s.state === 'planned'), open = (ask: Ask) => sheet((shut) => <Asked ask={ask} onClose={shut} />), menu = s && (ahead || missed) ? menuOf(s, open, today, { whole: true, held: s.held, eased: !!s.eased, missed }) : [], way = route?.route && wayOf(route.route);
  const after = ahead && !!f.data && !!week.data && strengthAfter(s, spotsOf(week.data.sessions, changes.value, zone), week.data.weeks.find((w) => w.from === from)?.phase ?? null, f.data.settings.aim);
  const got = gone || !s ? undefined : sessionPaper({ s, numbers: f.data?.numbers, known: !!f.data, best: d.best, today, now, zone, waits: waits(id), menu, start: ahead ? startOf(s, astra === 'here', insides()) : null, send: ahead && s.sport !== 'strength' ? sendSaid(sources.data?.connections ?? []) : null, after, older: ahead && indoors(s) && !!me.value?.has.gen1 && astra === 'older',
    route: route && { title: route.route?.title ?? null, says: route.route ? routeSaid(way ?? route.route.data) : '', ...(route.route?.data.line ? { line: route.route.data.line } : {}), href: route.route ? `/fitness/routes/${encodeURIComponent(route.route.id)}` : null, may: route.may, gone: !!route.ride.data.route && !route.route }, notes: [...shell, ...older(of, online.value, clock)] });
  const press = (p: Press) => () => { if (!s) return; if (p === 'send') return open({ is: 'send', of: s }); if (p === 'pick') return route && sheet((shut) => <Pick now={route.route?.id} onPick={(r) => { shut(); giveRoute(route.ride, r); }} onClose={shut} />); return 'put' in p ? move(s, today, p.put) : menu[p.menu]?.onPick?.(); };
  const does: Does = { [AGAIN]: () => { void of.refresh(); void f.refresh(); }, ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([k, p]) => [k, press(p)])) };
  usePaper(say, gone ? goneSession() : got?.paper ?? (of.error && !of.waiting ? lost('This session', of.error, online.value, { up: { href: '/fitness/plan', label: 'Your plan' } }) : undefined), does); return null;
}
/** One of the routes they've kept (../screens/fitness/routes/used.tsx), fetched as it's asked for: it has the map in it. */
function Pick(p: { now?: string; onPick: (r: RouteItem) => void; onClose: () => void }) { const [Its, set] = useState<ComponentType<typeof p> | null>(null); useEffect(() => { let on = true; void load(() => import('../screens/fitness/routes/used.tsx')).then((m) => { if (on) set(() => m.PickRoute); }, () => { if (on) p.onClose(); }); return () => { on = false; }; }, []); return Its && <Its {...p} />; }
