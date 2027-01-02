// One thing they've done, for the app to draw. It asks for what the web's own page does (../screens/fitness/activity.tsx), and opens its sheets. One that's still only on this device, or was never here, is unsaved.tsx's from 14 on, and the web's own page before that.
import { useEffect, useState } from 'preact/hooks';
import { Row, Rows, Sheet, say as pass } from '@inflite/ui';
import type { FitActivity, Item } from '@inflite/contract';
import { call, did, failed, items, load, kept as store, me, online, useItem, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { ShareSheet } from '../parts/fit/share.tsx';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { saving } from '../parts/rides.ts';
import { useWhyNot } from '../parts/where.tsx';
import { addDays, count, daysFrom } from '../parts/words.ts';
import { closePane } from '../router.ts';
import { changed, felt, removedHere, stillOf, withOwn } from '../screens/fitness/activity.tsx';
import { again, lineOf, ownOf, useOne, useServices, useSettings } from '../screens/fitness/asked.ts';
import { fromHere, ftpFrom, twinOf } from '../screens/fitness/done.ts'; import { useRouteOf } from '../screens/fitness/routes/used-by.ts';
import { useAfter, useFitnessHome } from '../screens/fitness/reads.ts';
import { Apart, Download, Picture, Rename, Same } from '../screens/fitness/sheets.tsx';
import { useThrough } from '../screens/fitness/through.tsx';
import { activityPaper, type Asked, type Press } from './activity-paper.ts';
import { BesideOf, isBeside } from './beside.tsx'; import { older } from './bits.ts';
import { asksMore, deep14, whole } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Till } from './till.tsx';
import { goneNow } from './unsaved-paper.ts';
import { Here, Line, Made, Notes, Only, useWaited } from './unsaved.tsx';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Activity: Maker = (p) => {
  const id = p.id ?? '', { is, error } = useFitnessHome(), bare = !asksMore(p.query), can = !!me.value && bare && is === 'here', r = useOne(id), own = ownOf(id), a = r.data;
  if (!can) return <Not say={p.say} wait={!!me.value && bare && !is && !error} />;
  if (deep14()) return <Any key={id} {...p} id={id} read={r} />;
  if (saving.value.some((s) => s.item === id) || own?.made || a && removedHere(own, id, a)) return <Not say={p.say} wait={false} />;
  return a ? <Whole key={id} {...p} of={withOwn(a, own?.item ?? null)} read={r} /> : <Not say={p.say} wait={!r.error || r.waiting} />;
};
export default Activity;
/** Whatever's known of it. */
function Any({ id, read: r, ...p }: MakerProps & { id: string; read: ReturnType<typeof useOne> }) {
  const { zone } = useNow(), own = ownOf(id), a = r.data, waited = useWaited(id, saving.value.find((s) => s.item === id), r.refresh), line = lineOf(id), none = r.error && !r.waiting ? r.error : null, retry = () => r.refresh(), all = { ...p, id };
  if (removedHere(own, id, a)) return <Only say={p.say} paper={goneNow(true)} retry={retry} />; if (a) { const its = withOwn(a, own?.item ?? null); return isBeside(p.query, its) ? <BesideOf {...all} of={its} /> : <Whole {...all} of={its} read={r} />; } if (waited) return <Here {...all} of={waited} />; if (own?.item && own.made) return <Made {...all} of={fromHere(stillOf(own.item), zone)} />;
  return none?.code === 'not_found' ? <Only say={p.say} paper={goneNow(false)} retry={retry} /> : line && none ? <Line {...all} of={line} read={r} /> : <Only say={p.say} paper={none ? lost('This activity', none, online.value, { up: { href: '/fitness/activities', label: 'Activities' } }) : undefined} retry={retry} />;
}
function Whole({ at, say, of: a, read }: MakerProps & { of: FitActivity; read: ReturnType<typeof useOne> }) {
  const clock = useNow(), { zone, today } = clock, t = useThrough(a, 'app'), { item } = useItem(a.id), fixed = useWhyNot(item), services = useServices(true), after = useAfter(daysFrom(a.day, today) <= 7 ? a.id : null).data, shell = useShellSaid(at), [lane, look] = useState(''), [zones, by] = useState<'power' | 'heart'>('power'), [busy, set] = useState(false), [kept, keep] = useState(false), more = useMore(a, today, !!t.got);
  const twin = twinOf(a, (id) => lineOf(id)?.starts), { paper, does } = activityPaper({ opens: whole(), a, twin: !!twin, lanes: t.lanes, way: t.way, ...(t.error ? { lost: t.error.message } : {}), lane, zones, after: after ?? null, kept, has: !!item, fixed: fixed ?? null, strava: !!services?.on.some((c) => c.id === 'strava' && c.writes.includes('activity')), online: online.value, busy, today, zone, notes: [...shell, ...older(read, online.value, clock)], at, ...(more ? { more: more.is } : {}) });
  const run = async (go: () => Promise<unknown>) => { if (busy) return false; set(true); try { return (await tried(go)).ok; } finally { set(false); } };
  // (as the web's page does it: from this device where it can, and it's InFlite's to do where it can't)
  const change = async (x: { title?: string; sport?: string; indoor?: boolean; notes?: string }, from: Item | null | undefined) => {
    const said = x.title ? `It’s called “${x.title}” now` : x.notes !== undefined ? x.notes ? 'Your notes are kept' : 'Your notes are gone' : 'That’s changed', { title, notes, ...rest } = x, data = { ...rest, ...(notes === undefined ? {} : { notes: notes || null }) };
    if (from && !fixed) { const c = items.change(a.id, { ...(title === undefined ? {} : { title }), ...(Object.keys(data).length ? { data } : {}) } as never, from); await c.kept; did(said, c); void c.saved.then(again, () => {}); return; }
    const { journal } = await call('fitness.change', { params: { id: a.id }, body: { version: a.version, ...x } as never }); pass(said, () => { void putBack(journal).then(again); }); void again();
  };
  const press = (p: Press) => (value?: string): unknown => {
    if (p === 'through') return value && look(value); if (p === 'zones') return by(value === 'heart' ? 'heart' : 'power'); if (typeof p === 'object') return run(() => putBack(p.undo)).then((ok) => { if (ok) keep(true); });
    if (p === 'whole') return tried(() => load(() => import('../screens/fitness/activity.tsx'))).then((x) => { if (x.ok) { const Of = x.got.default; sheet((shut) => <Till shut={shut}><Sheet title={a.title} onClose={shut}><Of params={{ id: a.id }} query={{}} pane={false} /></Sheet></Till>); } });
    if (p === 'felt') return value ? run(async () => { await felt(a, Number(value)); pass('How it felt is saved'); await again(); }) : undefined; if (p === 'send') return run(async () => { pass((await call('fitness.send', { params: { id: a.id }, body: { to: 'strava' } })).say); void again(); });
    if (p === 'ftp' || p === 'ftp:no') return more?.ftp(p === 'ftp' ? run : null); if (p === 'gear') return more?.gear((id, name) => run(async () => { await changed(a, { gear: id || null }); pass(name ? `${name} is down for this now` : `No ${a.sport === 'ride' ? 'bike is' : 'shoes are'} down for this now`); await again(); }));
    if (p === 'remove') { try { const c = items.remove(a.id); did(removedSaid(`“${a.title}”`), c); void c.saved.then(again, () => {}); closePane(); } catch (e) { pass(failed(e).message); } return; }
    return sheet((shut) => p === 'rename' ? <Rename of={a} onClose={shut} onSave={(x) => change(x, item)} /> : p === 'picture' ? <Picture of={a} line={t.way?.line} onClose={shut} /> : p === 'share' ? item && <ShareSheet item={item} onClose={() => { shut(); void again(); }} /> : p === 'notes' ? <Notes was={a.notes ?? ''} onSave={(notes) => change({ notes }, item)} onClose={shut} /> : p === 'download' ? <Download of={a} onClose={shut} /> : p === 'apart' ? <Apart of={a} onClose={shut} /> : twin && <Same of={a} twin={twin} onClose={shut} />);
  };
  usePaper(say, paper, { [AGAIN]: () => read.refresh(), ...Object.fromEntries(Object.entries(does).map(([id, p]) => [id, press(p)])) }); return null;
}

/** What the web has at the end of its page, for the app's own: what was used, the way it was to go, and what it says of what they can hold (HowItWas, Used and Bests in ../screens/fitness/activity.tsx). Null for an app that opens that page for it. */
function useMore(a: FitActivity, today: string, got: boolean): { is: NonNullable<Asked['more']>; gear(then: (id: string, name: string) => unknown): void; ftp(go: ((f: () => Promise<unknown>) => Promise<boolean>) | null): unknown } | null {
  const on = deep14(), is = a.sport === 'ride' ? 'bike' as const : a.sport === 'run' || a.sport === 'walk' ? 'shoes' as const : null, all = useRoute('gear.list', on && is ? {} : null, { fresh: 60e3 }).data?.gear ?? [], fits = all.filter((g) => g.id === a.gear || g.kind === is && !g.retired), way = useRouteOf(a.id)?.route, n = useSettings().data?.numbers.ftp, key = `fit:ftp:${a.id}`, [no, say] = useState<boolean | undefined>(undefined);
  const curve = !!a.sums.curve && Object.keys(a.sums.curve).length > 0, before = useRoute('fitness.progress', on && curve && a.version ? { query: { sport: a.sport, from: addDays(a.day, -90), to: a.day } } : null, { fresh: 36e5 }).data?.curve ?? [], says = no === false ? ftpFrom(a, n, today) : null; useEffect(() => { void store.get<boolean>(key).then((x) => say(!!x), () => say(false)); }, [key]); if (!on) return null;
  const not = () => { say(true); void store.set(key, true); };
  return { is: { got, kit: is && fits.length ? { is, on: fits.find((g) => g.id === a.gear)?.name ?? null, can: true } : null, route: way ? { title: way.title, href: `/fitness/routes/${encodeURIComponent(way.id)}` } : null, ftp: says && n ? { says, now: n.value } : null, before },
    gear: (then) => sheet((shut) => <Sheet title={is === 'bike' ? 'Which bike?' : 'Which shoes?'} onClose={shut}><div data-shape="c"><Rows>{[{ id: '', name: 'Not said' }, ...fits].map((g) => <Row key={g.id} title={g.name} on={g.id === (a.gear ?? '')} onOpen={() => { shut(); void then(g.id, g.id && g.name); }} />)}</Rows></div></Sheet>),
    ftp: (go) => go && says ? go(async () => { const r = await call('fitness.number.set', { params: { what: 'ftp', day: a.day }, body: { value: says } }); pass(`Your FTP is ${says} W from then on${r.redone ? `, and ${count(r.redone, 'activity', 'activities')} since ${r.redone === 1 ? 'is' : 'are'} worked out again` : ''}`); void again(); }) : not() };
}
