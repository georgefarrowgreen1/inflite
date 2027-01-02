// Fitness's front page, for the app to draw. It asks for what the web's own does (../screens/fitness/overview.tsx, answer.tsx, off.tsx) and does the same with it.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { keyOf } from '@inflite/client'; import type { Check } from '@inflite/contract';
import { changes, me, online } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { linksOf, offeredTo } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { newAt } from '../parts/home.ts';
import { addDays } from '../parts/words.ts';
import { canSend } from '../screens/fitness/answer.tsx';
import { Asked } from '../screens/fitness/change.tsx';
import { HurtSheet, IllSheet } from '../screens/fitness/off.tsx';
import { dropBreak, felt, giveBack, laterOn, move, notToday, setBreak, tell, useAfter, useAstra, useFitness, useFitnessHome, useForm, useLately, useSources, useTraining, waits } from '../screens/fitness/reads.ts';
import { betterOf, offSaid, stillOf } from '../screens/fitness/season-words.ts';
import { asNow, comingSaid, lateOf, linesOf, mondayOf, sendSaid, stoppedOf, todayOf, trainers } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { answeredOf, fitnessPaper, type Asked as Its } from './fitness-paper.ts';
import { feel, feltNow, ofToday, pressMore, useFitsMore, useKnown, useKnownDated, useKnownGoing } from './fits-more.tsx';
import { fitsPaper, openOf, opens, wasOpen, type FitsAsk, type FitsPress } from './fits-paper.ts';
import { seasonBy } from './fits-race.ts';
import { useLooked } from './disk-first.ts';
import { useBehind } from './front.ts';
import { NIGHTS } from './heart-paper.ts';
import { asksMore, deep14, fits12, front9, glassy, insides, useScene, whole } from './here.ts';
import { sure } from './keep.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { useLeftPart } from './older-page.tsx';
import type { Paper } from './paper.ts';
import { useBlocks } from './outing-blocks.ts';
import { FITS_IDS, type FitsId } from './parts-fits.ts';
import { Onward } from './settled.tsx';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

/** While someone's training is in the older InFlite still, its own pages have it, and the app shows those. */
/** (what the older Fitness had after a ? here is a page of its own now, and from 14 it's gone straight to, as on the web) */
const Fitness: Maker = (p) => { const { is, error } = useFitnessHome(), to = deep14() && is === 'here' && p.shows ? newAt({}, p.query) : null; return to ? <Onward say={p.say} to={to} /> : !me.value || !deep14() && asksMore(p.query, ['from', 'plan', 'show']) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Front {...p} />; };
export default Fitness;
/** How long Fitness shows before the rest of its seven pages is asked for: nobody who only goes by waits on it, or has it asked for. */
const REST = 1000;
function Front({ at, say, shows }: MakerProps) {
  const clock = useNow(), { today, zone, now } = clock, f = useFitness(), from = mondayOf(today), asked = useTraining(from), front = front9(), lately = useLately(front ? 10 : 3), sources = useSources(), form = useForm(addDays(today, -41), addDays(today, 1)), scene = useScene('ridge'), astra = useAstra() === 'here', shell = useShellSaid(at), glass = glassy(), seven = fits12(), who = me.value?.account ?? '', [open, turn] = useState<FitsId>(() => openOf(who)), [rested, rest] = useState(() => wasOpen(who)), on = seven && shows && rested, early = glass && !front, year = useKnown('season.get', seven || early ? {} : null, on || early), behind = useBehind(front, clock), blocks = useBlocks(front ? lately.data?.activities ?? [] : [], today);
  // (left open over Sunday night, what's held is last week's: it isn't “This week”, and nor is it one that's lost till it couldn't be read)
  const w = seven && asked.data && asked.data.from !== from ? { ...asked, data: undefined } : asked;
  // (for an app that has it as seven pages, and only while it shows: made ready beforehand, it asks for just what an older one's does. Come back to from one of their pages, it's all wanted at once. What this device has of the rest already is on them from the first)
  useEffect(() => { if (!seven || !shows || rested) return; const t = setTimeout(() => { opens(who, openOf(who)); rest(true); }, REST); return () => clearTimeout(t); }, [seven, shows, rested]);
  const nights = useKnownDated('fitness.nights', 'nights two weeks', seven ? { query: { from: addDays(today, 1 - NIGHTS), to: addDays(today, 1) } } : null, on), months = useKnownGoing(seven ? 'all' : null, '12m', today, on), season = seven ? seasonBy({ data: year.data?.season, at: year.at }, f, today) : year.data?.season ?? null, splits = useMemo(() => new Map(w.data?.days.flatMap((x) => x.split ? [[x.date, x.split] as const] : [])), [w.data]);
  const left = useLeftPart(deep14() && shows);
  const [telling, tells] = useState<Partial<Check> | null>(null), [later, wait] = useState(laterOn), [busy, does_] = useState(false), [kept, keep] = useState(''), sessions = w.data?.days.flatMap((x) => x.sessions) ?? [], d = f.data && asNow(f.data, sessions, changes.value, zone, today), all = sources.data?.connections, role = me.value?.role;
  const week = w.data ? linesOf(w.data, zone, today, changes.value) : null, late = lately.data ? lateOf(lately.data.activities, week ?? [], zone, Infinity) : null, /* (as they've just said they felt, till InFlite has it) */ done = seven && late ? late.map((x) => { const said = feltNow(x.id); return said ? { ...x, effort: said } : x; }) : late, t = d && todayOf(d), it = t?.is === 'done' ? done?.find((x) => x.id === t.at) : undefined, after = useAfter(it?.id ?? null).data, rest_ = useFitsMore({ seven, on, open, f: f.data, done, owner: role === 'owner', zone, today, season }), s = t?.is === 'session' ? t.session : null, plan = w.data?.plan;
  const its: Its | undefined = d && {
    f: d, fresh: f.data!.today.day === today, today, now, zone, online: online.value, astra, inside: insides(), week, ahead: sessions, weekLost: !!w.error && !w.waiting, done, after, kept: !!after?.changed && kept === it?.id, form: form.data?.days ?? [], waits: !!s && waits(s.id), telling, later: later === today, busy, owner: role === 'owner', guest: role === 'guest', notes: [...shell, ...older(f, online.value, clock), ...left.parts],
    ...(plan ? { plan: `${plan.name}${plan.week && plan.of ? `, week ${plan.week} of ${plan.of}` : ''}` } : {}), sources: all ? trainers(offeredTo(linksOf(all, false), role)) : null, stopped: all ? stoppedOf(all) : [], coming: all ? comingSaid(all, d.count, d.waiting) : null, sendSaid: s && canSend(d, s, { zone, today }) ? sendSaid(all ?? []) : null, ...(scene ? { scene } : {}), glass, season, whole: whole(), ...(front ? { front: behind, blocks } : {}),
  };
  // (what's kept is made of today's answers alone, so where any of these is of another day, it's all worked out again without that. It's only for the moment before today's is in, or with no connection)
  const days = { zone, today }, all_ = [w, lately, form, year, months, nights, ...rest_.all], as = (a: Its, x: Omit<FitsAsk, 'a' | 'day'>): FitsAsk => ({ a, day: answeredOf({ ...a, front: behind }), ...x }), alone = (): FitsAsk => as({ ...its!, week: ofToday(w, days) && its!.week, weekLost: false, done: ofToday(lately, days) && its!.done, form: ofToday(form, days)?.days ?? [] }, { six: ofToday(form, days), year: ofToday(months, days), season: ofToday(year, days) && season, nights: ofToday(nights, days), splits, more: rest_.kept });
  const got: { paper: Omit<Paper, 'at'>; does: Record<string, FitsPress>; kept?: Omit<Paper, 'at'> } | undefined = its && (seven ? fitsPaper(as(its, { six: form.data ?? null, year: months.data ?? null, season, nights: nights.data ?? null, nightsLost: nights.lost, splits, more: rest_.more }), its.fresh && all_.some((x) => x.data !== undefined && !ofToday<unknown>(x, days)) ? alone() : undefined) : fitnessPaper(its));
  const looked = useLooked(seven && !!f.data, [w.data ? undefined : keyOf('fitness.week', { query: { from } }), lately.data ? undefined : keyOf('fitness.activities', { query: { limit: 10 } }), form.data ? undefined : keyOf('fitness.progress', { query: { from: addDays(today, -41), to: addDays(today, 1) } }), year.missing, months.missing, nights.missing, ...rest_.all.map((x) => x.missing)]);
  // (one thing at a time, and what went wrong with it is said in passing)
  const run = async <T,>(go: () => Promise<T>) => { if (busy) return { ok: false as const }; does_(true); try { return await tried(go); } finally { does_(false); } }, check = d?.today.check, off = d?.today.off;
  const press = (p: FitsPress) => async (value?: string) => {
    if (p === 'ill' || p === 'hurt') { const had = off && offSaid(off, today) ? off : undefined; return sheet((shut) => p === 'ill' ? <IllSheet had={had} onClose={shut} /> : <HurtSheet was={had} settings={d!.settings} onClose={shut} />); } if (p === 'week') return w.refresh(); if (p === 'ask') return tells(check ?? {});
    if (p === 'later') { if (!telling || !check) { notToday(today); wait(today); } return tells(null); } if (p === 'save') { const r = await run(() => tell(today, telling as Check)); if (r.ok) { tells(null); pass(r.got ?? 'Your plan stays as it is'); } return; }
    if ('add' in p) return run(() => pressMore(p)); if ('feltRide' in p) return tried(() => pressMore(p, value));
    if ('tell' in p) return value === undefined ? undefined : tells({ ...telling ?? {}, [p.tell]: Number(value) }); if ('back' in p) return run(() => giveBack(p.back)); if ('move' in p) return move(p.move.of, today, p.move.to); if ('change' in p) return sheet((shut) => <Asked ask={{ is: 'change', of: p.change }} onClose={shut} />); if ('send' in p) return sheet((shut) => <Asked ask={{ is: 'send', of: p.send }} onClose={shut} />);
    if ('felt' in p) return value ? seven ? tried(() => feel(p.felt, Number(value))) : run(() => felt(p.felt, Number(value))) : undefined; if ('undo' in p) { if ((await run(() => putBack(p.undo))).ok) keep(it?.id ?? ''); return; } if ('still' in p) return run(() => setBreak(stillOf(p.still, today), p.still, 'A few days more, then'));
    const over = betterOf(p.over, today); return run(() => over ? setBreak(over, p.over, 'Good. Easy days first') : dropBreak(p.over, 'Good'));
  };
  const does: Does = { [AGAIN]: () => f.refresh(), ...left.does, ...(seven ? { page: (v?: string) => { const to = FITS_IDS.find((x) => x === v); if (to) { opens(who, to); turn(to); } } } : {}), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, press(p)])) }; usePaper(say, !looked ? undefined : got?.paper ?? (f.error && !f.waiting ? lost('Your training', f.error, online.value, scene ? { scene } : {}) : undefined), does, sure(f, w, lately) && (!seven || sure(form, year, nights, months, ...rest_.all)) ? got?.kept : undefined); return null;
}
