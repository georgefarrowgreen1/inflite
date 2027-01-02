// What they did in a race against the plan they had, for the app to draw from 14 on, at the race's own address with ?show=plan. It asks for what the web's own does (Held in ../screens/fitness/pacing.tsx).
import { useEffect, useState } from 'preact/hooks';
import type { Race } from '@inflite/contract';
import { failed, online, useRoute, type CallFailed } from '../data.ts';
import { pace, type Beside } from '../parts/fit/read.ts';
import { askedOf, type Paced } from '../screens/fitness/race.ts';
import { ResultSheet } from '../screens/fitness/race-sheets.tsx';
import { againstPaper } from './deep-race-plan.ts';
import type { MakerProps } from './made.ts';
import { AGAIN } from './page-bits.ts';
import type { Part } from './paper.ts';
import { sheet, usePaper } from './wires.tsx';

export function Against({ say, race: r, paced: p, metres, notes }: Pick<MakerProps, 'say'> & { race: Race; paced: Paced; metres?: number | undefined; notes: Part[] }) {
  const ask = askedOf(p), id = r.result?.activity, a = useRoute('fitness.activity', id && ask ? { params: { id } } : null), [got, set] = useState<Beside | null | undefined>(undefined), [error, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), its = a.data;
  useEffect(() => { if (!its || !ask) return; let on = true; fail(null); set(undefined); void pace.beside(its, ask, { in: 'against' }).then((b) => { if (on && b !== undefined) set(b); }, (e: unknown) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [its?.id, its?.version, p.at, p.secs, tries]);
  usePaper(say, againstPaper({ id: r.id, title: r.name, paced: p, seconds: r.result?.seconds ?? null, got, can: !!ask, went: !!id, trouble: error ?? (id && ask && !its && !a.waiting ? a.error : null) ?? null, online: online.value, notes }), { [AGAIN]: () => { void a.refresh(); again((n) => n + 1); }, result: () => { sheet((shut) => <ResultSheet race={r} paced={p} {...(metres === undefined ? {} : { metres })} onClose={shut} />); } }); return null;
}
