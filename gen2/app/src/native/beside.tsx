// One part of something they've done, and all of it beside another like it, for the app to draw from 14 on (./beside-paper.ts). Which is in the address: `?lap=2`, `?best=power 300`, `?beside=itm_…`. Its samples, and the others', are fetched as the web's own page fetches them (../screens/fitness/through.tsx).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FitActivity } from '@inflite/contract';
import { failed, online } from '../data.ts';
import { traces } from '../parts/fit/read.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { bestsOf, lapsOf } from '../screens/fitness/done.ts';
import { besideKinds, besideOf, bestOf, sameRoad, stretchOf, wayOf, wentSaid, type Beside, type Each, type Stretch } from '../screens/fitness/stretch.ts';
import { useThrough } from '../screens/fitness/through.tsx';
import { partOf, twoOf, type Beat } from './beside-paper.ts';
import { cap } from '../parts/words.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { usePaper, useShellSaid } from './wires.tsx';

type Its = MakerProps & { of: FitActivity };
/** Whether it's one of these that's asked for. */
export const isBeside = (q: MakerProps['query'], a: FitActivity): boolean => q.beside ? a.same.some((x) => x.id === q.beside) : !!q.lap || !!q.best;
export function BesideOf(p: Its) { return p.query.beside ? <Two key={p.query.beside} {...p} /> : <Part key={`${p.query.lap} ${p.query.best}`} {...p} />; }

/** Which part of it, and what it's called. Null where there's no such part. */
function partIs(a: FitActivity, each: Each, q: MakerProps['query']): { stretch: Stretch; name: string } | null {
  const lap = q.lap && lapsOf(a).find((l) => String(l.n) === q.lap); if (lap) return { stretch: lap.at, name: `Lap ${lap.n}` };
  const best = q.best && bestsOf(a).find((b) => b.key === q.best), stretch = best && bestOf(each, best.of); return best && stretch ? { stretch, name: best.title } : null;
}
function Part({ at, say, query, of: a }: Its) {
  const { today } = useNow(), t = useThrough(a, 'app'), shell = useShellSaid(at), [lane, look] = useState(''), [others, have] = useState<Beat[] | null>(null), [why, because] = useState(''), [n, count] = useState(0), it = useMemo(() => t.got ? partIs(a, t.got.each, query) : null, [t.got, a]), up = { up: { href: at, label: a.title } }, of = it && `${it.stretch.from} ${it.stretch.to}`;
  // (one that went the same way is looked at where it was on that road, and any other at its best for as long)
  useEffect(() => { if (!it) return; let on = true; void (async () => {
    have(null); const out: Beat[] = []; let missed = 0, bad = 0; for (const x of a.same.slice(0, 5)) try {
      const g = await traces({ id: x.id, sport: a.sport, indoor: a.indoor, recorded: true }, { in: 'compare' }); if (!on) return; if (!g) continue; const w = t.way && x.route ? wayOf(g.s) : null, road = w && sameRoad(t.way!, it.stretch, w), s = road ?? bestOf(g.each, { secs: it.stretch.to - it.stretch.from }), went = s && stretchOf(g.each, s); if (went) out.push({ id: x.id, title: x.title, day: x.day, secs: went.secs, said: wentSaid(went, a.sport), road: !!road });
    } catch (e) { if (failed(e).code === 'offline') missed++; else bad++; }
    if (!on) return; have(out); because(missed ? out.length ? 'The rest need a connection the first time.' : 'Comparing needs a connection the first time.' : bad ? out.length ? 'The rest couldn’t be read just now.' : 'The others couldn’t be read just now.' : out.length ? '' : 'None of the others has a stretch like it.');
  })(); return () => { on = false; }; }, [of, n]);
  const none = t.error && !t.got ? t.error : t.got === null || t.got && !it ? { code: 'not_found', message: '' } : null;
  usePaper(say, t.got && it ? partOf({ a, each: t.got.each, lanes: t.lanes, ...it, lane, others, why, today, notes: shell, up: at }) : none ? lost('That part of it', none, online.value, up) : undefined, { [AGAIN]: () => { t.again(); count(n + 1); }, lane: (v) => look(v ?? '') }); return null;
}
function Two({ at, say, query, of: a }: Its) {
  const { today } = useNow(), t = useThrough(a, 'app'), shell = useShellSaid(at), other = a.same.find((x) => x.id === query.beside)!, [theirs, set] = useState<Each | null | undefined>(undefined), [lostOf, lose] = useState<string | null>(null), [by, choose] = useState<Beside | null>(null), [n, count] = useState(0), live = useRef(true);
  useEffect(() => { live.current = true; set(undefined); lose(null); traces({ id: other.id, sport: a.sport, indoor: a.indoor, recorded: true }, { in: 'together' }).then((g) => { if (live.current && g !== undefined) set(g?.each ?? null); }, (e: unknown) => { const f = failed(e); if (live.current) lose(f.code === 'offline' ? 'It needs a connection the first time.' : f.message); }); return () => { live.current = false; }; }, [other.id, n]);
  const mine = t.got?.each, kinds = useMemo(() => mine && theirs ? besideKinds(mine, theirs) : [], [mine, theirs]), kind = by && kinds.includes(by) ? by : kinds[0] ?? 'power', both = useMemo(() => t.got === undefined && !t.error || theirs === undefined ? undefined : mine && theirs && kinds.length ? besideOf(mine, theirs, kind, a.sport) : null, [t.got, t.error, mine, theirs, kind]);
  usePaper(say, twoOf({ a, other, both, kinds, kind, lost: lostOf ?? (t.error && !t.got ? cap(t.error.code === 'offline' ? 'the detail needs a connection the first time.' : t.error.message) : null), today, notes: shell, at }), { [AGAIN]: () => { t.again(); count(n + 1); }, kind: (v) => { if (v) choose(v as Beside); }, ...Object.fromEntries(a.same.map((x) => [`beside:${x.id}`, () => go(`${at}?beside=${encodeURIComponent(x.id)}`, { replace: true, still: true })])) }); return null;
}
