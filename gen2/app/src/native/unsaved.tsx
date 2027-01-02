// Something they've done that InFlite hasn't got yet, only knows from a list, or hasn't got any more, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/activity.tsx): the recording on this phone, and its figures worked out here.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Field, Sheet, say as pass } from '@inflite/ui';
import type { FitActivity, FitBrief } from '@inflite/contract';
import { summarise } from '@inflite/fit';
import { did, failed, items, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import { openRides } from '../parts/ride/db.ts';
import { again as sendAgain, type Saving } from '../parts/rides.ts';
import { closePane } from '../router.ts';
import { again, useSettings, type useOne } from '../screens/fitness/asked.ts';
import { fromHere, type StillHere } from '../screens/fitness/done.ts';
import { Download, Rename } from '../screens/fitness/sheets.tsx';
import { useThrough } from '../screens/fitness/through.tsx';
import type { MakerProps } from './made.ts';
import { AGAIN, type Page } from './page-bits.ts';
import { sheet, tried, usePaper, useShellSaid } from './wires.tsx';
import { unsavedPaper, type Press, type Unsaved as Given } from './unsaved-paper.ts';

/** Its page in one thing said: it's gone, or it couldn't be opened. */
export function Only({ say, paper, retry }: Pick<MakerProps, 'say'> & { paper: Page | undefined; retry: () => unknown }) { usePaper(say, paper, { [AGAIN]: retry }); return null; }
export function Here({ of: s, ...p }: MakerProps & { of: Saving }) {
  const { zone } = useNow(), n = useSettings().data?.numbers, [ride, set] = useState<StillHere>({ id: s.item!, title: s.name, starts: s.start, minutes: s.minutes });
  useEffect(() => { let on = true; void openRides().then((db) => db.one(s.id)).then((w) => { if (on && w) set({ id: s.item!, title: w.title ?? w.name, sport: w.sport, indoor: w.indoor, starts: w.start ?? s.start, minutes: w.minutes ?? s.minutes, distance: w.distance, climb: w.climb, effort: w.effort, notes: w.notes, gear: w.gear }); }).catch(() => {}); return () => { on = false; }; }, [s.id]);
  const given = useMemo(() => fromHere(ride, zone), [ride, zone]); return <Drawn {...p} of={given} is="here" why={s.say} here={s.id} numbers={n} retry={() => sendAgain(s.id)} />;
}
export function Line({ of: b, read, ...p }: MakerProps & { of: FitBrief; read: ReturnType<typeof useOne> }) {
  const { zone } = useNow(), a = useMemo((): FitActivity => ({ ...fromHere({ id: b.id, title: b.title, starts: Date.parse(b.starts), minutes: b.minutes }, zone), ...b, sums: {} }), [b, zone]), e = read.error; return <Drawn {...p} of={a} is="line" why={e && e.code !== 'offline' ? e.message : null} retry={() => read.refresh()} />;
}
export function Made({ of, ...p }: MakerProps & { of: FitActivity }) { return <Drawn {...p} of={of} is="made" why={null} retry={() => {}} />; }
function Drawn({ at, say, of: given, is, why, here, numbers: n, retry }: MakerProps & { of: FitActivity; is: Given['is']; why: string | null; here?: string; numbers?: NonNullable<ReturnType<typeof useSettings>['data']>['numbers'] | undefined; retry: () => unknown }) {
  const { zone, today } = useNow(), t = useThrough(given, 'app'), shell = useShellSaid(at), [lane, look] = useState(''), [zones, by] = useState<'power' | 'heart'>('power');
  // (InFlite hasn't worked anything out for one that's only here, so it's done here, by the same sums)
  const sums = useMemo(() => is === 'here' && t.got ? summarise({ sport: given.sport, indoor: given.indoor, s: t.got.s as never }, { ftp: n?.ftp?.value, lthr: n?.heart?.value, maxHr: n?.max?.value }) : null, [is, t.got, n]), a = sums ? fromHere({ ...given, starts: Date.parse(given.starts) }, zone, sums as never) : given;
  const { paper, does } = unsavedPaper({ a, is, say: why, lanes: t.lanes, way: t.way, lane, zones, online: online.value, today, zone, notes: shell, at }), change = async (x: { title?: string; sport?: string; indoor?: boolean; notes?: string }, said: string) => { const { title, ...data } = x, c = items.change(a.id, { ...(title === undefined ? {} : { title }), ...(Object.keys(data).length ? { data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? null : v])) } : {}) } as never); await c.kept; did(said, c); void c.saved.then(again, () => {}); };
  const press = (p: Press) => (v?: string): unknown => p === 'through' ? v && look(v) : p === 'zones' ? by(v === 'heart' ? 'heart' : 'power') : p === 'retry' ? tried(async () => { await retry(); }) : p === 'remove' ? remove(a.id, a.title)
    : p === 'download' ? sheet((shut) => <Download of={a} {...(here ? { here } : {})} onClose={shut} />) : p === 'rename' ? sheet((shut) => <Rename of={a} onClose={shut} onSave={(x) => change(x, x.title ? `It’s called “${x.title}” now` : 'That’s changed')} />) : p === 'notes' ? sheet((shut) => <Notes was={a.notes ?? ''} onSave={(notes) => change({ notes }, notes ? 'Your notes are kept' : 'Your notes are gone')} onClose={shut} />) : undefined;
  usePaper(say, paper, { [AGAIN]: retry, ...Object.fromEntries(Object.entries(does).map(([id, p]) => [id, press(p)])) }); return null;
}
function remove(id: string, title: string): void { try { const c = items.remove(id); did(removedSaid(`“${title}”`), c); void c.saved.then(again, () => {}); closePane(); } catch (e) { pass(failed(e).message); } }
export function Notes({ was, onSave, onClose }: { was: string; onSave: (notes: string) => Promise<unknown>; onClose: () => void }) {
  const [words, type] = useState(was), [busy, set] = useState(false), keep = async () => { set(true); const r = await tried(() => onSave(words.trim())); set(false); if (r.ok) onClose(); };
  return <Sheet title="Your notes" onClose={onClose} footer={<Button kind="go" disabled={busy || words.trim() === was.trim()} onClick={() => { void keep(); }}>Keep the notes</Button>}><div data-shape="f"><Field label="Notes" rows={5} value={words} maxLength={5000} placeholder="What you’d like to remember" onInput={type} /></div></Sheet>;
}
/** The one that's being sent from here, and for a moment after: InFlite may be asked for it before it has it. */
export function useWaited(id: string, here: Saving | undefined, refresh: () => Promise<unknown>): Saving | null {
  const was = useRef<Saving | null>(null), [, looked] = useState(0), waited = here ?? (was.current?.item === id ? was.current : null);
  useEffect(() => { if (here) was.current = here; else if (waited) void refresh().then(() => { was.current = null; looked((n) => n + 1); }); }, [here, id]); return waited;
}
