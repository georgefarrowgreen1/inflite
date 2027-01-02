// What if, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/what-if.tsx) and does the same with it; an app from before is left to that one, as it was.
import { say as pass } from '@inflite/ui';
import { useRef, useState } from 'preact/hooks';
import type { Season } from '@inflite/contract';
import { failed, newId, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { setRace, told } from '../screens/fitness/race-reads.ts';
import { breakId, setBreak, setDays, useSeason, useTry, type Tried } from '../screens/fitness/reads.ts';
import { older } from './bits.ts';
import { DO, askedOf, firstTry, turnedTo, whatIfPaper, type Press, type Trying, type What } from './deep-what-if.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Part } from './paper.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

/** What the web's own address for it says it begins with. */
const FIRST: Record<string, What> = { race: 'race', break: 'lose', day: 'more' };
const WhatIf: Maker = (p) => deep14() ? <Year {...p} /> : <Not say={p.say} wait={false} />;
export default WhatIf;
function Year(p: MakerProps) {
  const r = useSeason(), s = r.data?.season, shell = useShellSaid(p.at), clock = useNow(), notes = [...shell, ...older(r, online.value, clock)], up = { href: '/fitness/season', label: 'Season' };
  return s ? <Whole {...p} was={s} notes={notes} again={() => { void r.refresh(); }} /> : <Wait say={p.say} paper={r.error && !r.waiting ? lost('Your season', r.error, online.value, { up }) : undefined} again={() => { void r.refresh(); }} />;
}
const Wait = ({ say, paper, again }: { say: MakerProps['say']; paper: Parameters<typeof usePaper>[1]; again: () => void }) => { usePaper(say, paper, { [AGAIN]: again }); return null; };
function Whole({ query, say, was, notes, again }: MakerProps & { was: Season; notes: Part[]; again: () => void }) {
  const { today } = useNow(), [t, set] = useState<Trying>(() => firstTry(was, today, DO.find((d) => d.id === query.do)?.id ?? FIRST[query.do ?? ''] ?? 'lose')), [ids] = useState(() => ({ race: `rac_${newId('key')}`, stretch: breakId() })), [busy, does_] = useState(false), [wrong, err] = useState<{ message: string } | null>(null), had = was.breaks.find((b) => b.kind === 'ill' && !b.to && b.from <= today) ?? null;
  const { ask } = askedOf(t, today, was, had), { of, ready, error, again: retry } = useTry(ask), last = useRef<{ of: Tried; ask: Trying } | null>(null), got = whatIfPaper({ was, ask: t, of: ready ? of : null, ready, last: last.current, error: ask && error ? { message: error.message, again: !error.field } : wrong, online: online.value, busy, today, had, notes }), on = (to: Partial<Trying>) => { err(null); set((x) => ({ ...x, ...to })); };
  if (ready && of) last.current = { of, ask: t };
  const real = async () => {
    if (busy || !ask || !of || !ready) return; does_(true); err(null);
    try {
      if (ask.do === 'race') { const { do: _, ...now } = ask, { race, journal } = await setRace(ids.race, null, { ...now, matters: t.matters }); told(`Your season’s changed. “${race.name}” is in it`, journal); } else if (ask.do === 'break') { const { do: _, ...stretch } = ask; await setBreak(stretch, t.is === 'ill' ? had : null, t.is === 'ill' ? undefined : 'Your season’s changed', ids.stretch); } else if (of.days) await setDays(of.days); else pass('That’s how it is already');
      go('/fitness/season');
    } catch (e) { err(failed(e)); } finally { does_(false); }
  };
  const press = (p: Press) => (value = '') => p === 'real' ? real() : p === 'again' ? again() : p === 'retry' ? retry() : p === 'is' ? DO.some((d) => d.id === value) && on({ is: value as What }) : 'turn' in p ? on(turnedTo(t, p.turn, today)) : on({ [p.set]: value } as Partial<Trying>);
  const does: Does = { [AGAIN]: again, ...Object.fromEntries(Object.entries(got.does).map(([k, p]) => [k, press(p)])) }; usePaper(say, got.paper, does); return null;
}
