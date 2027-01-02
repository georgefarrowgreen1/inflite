// Their numbers, for the app to draw. It asks for what the web's own page does (../screens/fitness/numbers.tsx), and changing one opens that page's sheet.
import { useEffect, useState } from 'preact/hooks';
import type { NumberName } from '@inflite/contract';
import { say as pass } from '@inflite/ui';
import { me, online, refresh, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { notNow, numbers } from '../screens/fitness/numbers-kept.ts';
import { ORDER, doneSaid, suggestedOf, zonesWait } from '../screens/fitness/numbers-said.ts';
import { One } from '../screens/fitness/numbers.tsx';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { older } from './bits.ts';
import { asksMore, deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { isZoned, numbersPaper, type Zoned } from './numbers-paper.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const again = () => { void refresh((_, service) => service === 'core'); };
const Numbers: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || !deep14() && asksMore(p.query, ['show', 'sport']) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Whole {...p} />; };
export default Numbers;
function Whole({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, of = useRoute('fitness.numbers', {}), d = of.data, waits = numbers.all.value, shell = useShellSaid(at), [refused, refuse] = useState<number | null | undefined>(undefined), [using, use] = useState(false), [zoned, zone] = useState<Zoned | null>(null), s = d ? suggestedOf(d.suggest, refused, waits) : null;
  useEffect(() => { void notNow.get().then(refuse); }, []);
  // (with nothing known yet it's the web's three questions, which are asked once)
  const none = d && !d.entries.length && !waits.length;
  usePaper(say, none ? null : !d ? of.error && !of.waiting ? lost('Your numbers', of.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined : numbersPaper({ of: d, waits, suggest: s, using, zoned, zonesLate: zonesWait(waits), today, notes: [...shell, ...older(of, online.value, clock)] }), {
    [AGAIN]: () => of.refresh(), zones: (v) => { if (isZoned(v)) zone(v); }, notnow: () => { if (s) { refuse(s.value); void notNow.set(s.value); } },
    use: () => { if (!s || using) return; use(true); return tried(async () => { try { const got = await numbers.put({ what: s.what, day: today, value: s.value }); again(); pass(doneSaid(s.what, s.value, today, today, got?.redone ?? null)); } finally { use(false); } }); },
    ...Object.fromEntries(ORDER.map((w: NumberName) => [`change:${w}`, () => { if (d) sheet((shut) => <One what={w} of={d} onClose={shut} />); }])),
  }); return null;
}
