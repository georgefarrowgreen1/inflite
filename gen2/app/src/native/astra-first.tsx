// What Astra's front page is where there's no front page to show yet: what's asked before a first ride, a garage that's two, a device that can't draw it, and one it isn't on yet.
// Each does what the web's own does (../screens/astra/home.tsx, asks.tsx), for an app that draws them itself (`can.native` 14).
import { useEffect, useState } from 'preact/hooks';
import { call, confirmThen, failed, refresh, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { dayAt, dayShort, timeAt } from '../parts/words.ts';
import { go } from '../router.ts';
import { factsOf } from '../screens/astra/asks.tsx';
import { chooseGarage, type Here, type HereGarage } from '../screens/astra/here.ts';
import { canPair } from '../screens/astra/home.tsx';
import { cannotPaper, firstPaper, notHerePaper, whichPaper, wrongPaper } from './deep-astra.ts';
import type { Does } from './made.ts';
import type { Part } from './paper.ts';
import type { Page } from './page-bits.ts';

export type Gap = 'copy' | 'cannot' | 'away' | 'which' | 'first' | null;
type Typed = { weight?: string; height?: string };
/** What it is, and what each thing on it does. `rest`: what's still worth having where it can't be ridden. */
export function useGap(gap: Gap, o: { here: Here | null; shell: Part[]; rest: Part[]; again: () => void; later: () => void }): { paper: Page | null; does: Does } {
  const { today, zone } = useNow(), known = useRoute('fitness.get', gap === 'first' ? {} : null, { fresh: 60e3 }).data?.numbers, [typed, type] = useState<Typed>({}), [bad, wrong] = useState<Typed>({}), [tried, tryIt] = useState(false), [busy, is] = useState(false), [error, fail] = useState(''), [on, choose] = useState('');
  useEffect(() => { fail(''); is(false); }, [gap]);
  const shown = { weight: typed.weight ?? String(known?.weight?.value ?? ''), height: typed.height ?? String(known?.height?.value ?? '') };
  /** They're kept, and then it's ridden: or, where they couldn't be, it can be ridden without. */
  const ride = async (to: string) => {
    if (busy) return; if (tried) return go(to); const n = { weight: Number(shown.weight.replace(',', '.')), height: Number(shown.height.replace(',', '.')) }, off: Typed = { ...(shown.weight.trim() && !(n.weight >= 25 && n.weight <= 250) ? { weight: 'This is in kilos, from 25 to 250.' } : {}), ...(shown.height.trim() && !(n.height >= 100 && n.height <= 235) ? { height: 'This is in centimetres, from 100 to 235.' } : {}) };
    wrong(off); if (off.weight || off.height) return; const all = (['weight', 'height'] as const).filter((k) => shown[k].trim() && n[k] !== known?.[k]?.value); if (!all.length) return go(to); is(true); fail('');
    try { for (const what of all) await confirmThen(() => call('fitness.number.set', { params: { what, day: today }, body: { value: n[what] } })); void refresh((x) => x === 'fitness.get' || x === 'fitness.numbers'); go(to); } catch (e) { fail(failed(e).message); tryIt(true); } finally { is(false); }
  };
  const typing = (k: 'weight' | 'height') => (v = '') => { type((t) => ({ ...t, [k]: v })); wrong((b) => { const { [k]: _, ...rest } = b; return rest; }); tryIt(false); };
  const asks = o.here?.asks, when = (g: HereGarage) => { if (g.at === null) return {}; const day = dayShort(dayAt(zone, g.at), today); return { when: `Changed ${day} at ${timeAt(zone, g.at)}` }; };
  switch (gap) {
    case 'copy': return { paper: wrongPaper('other', 'Astra isn’t in this copy of InFlite.'), does: { leave: () => go('/') } };
    case 'cannot': return { paper: cannotPaper([...o.shell, ...o.rest]), does: {} };
    case 'away': return { paper: notHerePaper(undefined, true), does: { again: o.again } };
    case 'which': return asks ? { paper: whichPaper([{ id: 'here', title: 'The one on this iPhone', ...when(asks.here), facts: factsOf(asks.here.setup, asks.theirs.setup) }, { id: 'theirs', title: 'The one on your other device', ...when(asks.theirs), facts: factsOf(asks.theirs.setup, asks.here.setup) }], on, busy, error || undefined),
      does: { which: (v = '') => choose(v), later: o.later, keep: async () => { if (busy || on !== 'here' && on !== 'theirs') return; is(true); fail(''); try { await chooseGarage(on); } catch (e) { fail(failed(e).message); } finally { is(false); } } } } : { paper: null, does: {} };
    case 'first': return { paper: firstPaper({ ...shown, bad, busy, tried, ...(error ? { error } : {}), pairs: canPair(), shell: o.shell }), does: { weight: typing('weight'), height: typing('height'), ride: () => ride('/astra/ride'), look: () => ride('/astra/ride?look=yes') } };
    default: return { paper: null, does: {} };
  }
}
