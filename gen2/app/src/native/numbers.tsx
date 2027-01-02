// Their numbers, for the app to draw. It asks for what the web's own page does (../screens/fitness/numbers.tsx), and changing one opens that page's sheet.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { NumberName } from '@inflite/contract';
import { say as pass } from '@inflite/ui';
import { failed, me, online, refresh, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { firstSaid, keepFirst, notNow, numbers, wasAsked } from '../screens/fitness/numbers-kept.ts';
import { ORDER, doneSaid, suggestedOf, zonesWait } from '../screens/fitness/numbers-said.ts';
import { One } from '../screens/fitness/numbers.tsx';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { older } from './bits.ts';
import { asksMore, deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { BEGIN, firstPaper, toldFirst, type Press } from './deep-numbers.ts';
import { isZoned, numbersPaper, type Zoned } from './numbers-paper.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const again = () => { void refresh((_, service) => service === 'core'); };
const Numbers: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || !deep14() && asksMore(p.query, ['show', 'sport']) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Whole {...p} />; };
export default Numbers;
function Whole(p: MakerProps) {
  const { today } = useNow(), d = useRoute('fitness.numbers', {}).data, [asked, done] = useState<boolean | undefined>(undefined), asking = useRef(false), deep = deep14(), none = !!d && !d.entries.length && !numbers.all.value.length; useEffect(() => { void wasAsked.get().then(done); }, []);
  // (with nothing known yet it's three questions, asked once. They stay until all three have gone, though the first of them is here already)
  if (d) asking.current = deep && asked === false && (asking.current || none); return asking.current ? <First say={p.say} today={today} onDone={() => { void wasAsked.set(); done(true); }} /> : deep && none && asked === undefined ? <Not say={p.say} wait /> : <Known {...p} />;
}
function Known({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, of = useRoute('fitness.numbers', {}), d = of.data, waits = numbers.all.value, shell = useShellSaid(at), [refused, refuse] = useState<number | null | undefined>(undefined), [using, use] = useState(false), [zoned, zone] = useState<Zoned | null>(null), s = d ? suggestedOf(d.suggest, refused, waits) : null;
  useEffect(() => { void notNow.get().then(refuse); }, []);
  const none = d && !d.entries.length && !waits.length;
  usePaper(say, none && !deep14() ? null : !d ? of.error && !of.waiting ? lost('Your numbers', of.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined : numbersPaper({ of: d, waits, suggest: s, using, zoned, zonesLate: zonesWait(waits), today, notes: [...shell, ...older(of, online.value, clock)] }), {
    [AGAIN]: () => of.refresh(), zones: (v) => { if (isZoned(v)) zone(v); }, notnow: () => { if (s) { refuse(s.value); void notNow.set(s.value); } },
    use: () => { if (!s || using) return; use(true); return tried(async () => { try { const got = await numbers.put({ what: s.what, day: today, value: s.value }); again(); pass(doneSaid(s.what, s.value, today, today, got?.redone ?? null)); } finally { use(false); } }); },
    ...Object.fromEntries(ORDER.map((w: NumberName) => [`change:${w}`, () => { if (d) sheet((shut) => <One what={w} of={d} onClose={shut} />); }])),
  }); return null;
}
/** The three of them (./deep-numbers.ts), kept together at the end. */
function First({ say, today, onDone }: Pick<MakerProps, 'say'> & { today: string; onDone: () => void }) {
  const [s, put] = useState(BEGIN), [busy, be] = useState(false), [error, wrong] = useState<string | null>(null), got = firstPaper({ s, busy, error });
  const press = (p: Press) => (value = '') => { const r = toldFirst(s, p, value); if (!r || busy) return; wrong(null); put(r.s); if (!r.keep) return; be(true); return keepFirst(r.s.v, today).then(() => { pass(firstSaid(Object.values(r.s.v).some((x) => x))); onDone(); }, (e: unknown) => wrong(failed(e).message)).finally(() => { be(false); again(); }); };
  usePaper(say, got.paper, Object.fromEntries(Object.entries(got.does).map(([k, p]) => [k, press(p)]))); return null;
}
