// Explore, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/explore.tsx), and what's chosen is in the address as that has it, so each opens what the other was showing.
import { Row, Rows, Sheet } from '@inflite/ui';
import { online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { go } from '../router.ts';
import { spanFor } from '../screens/fitness/explore-said.ts';
import { useDated, useSports } from '../screens/fitness/going.tsx';
import type { Ridden } from '../screens/fitness/says.ts';
import { older } from './bits.ts';
import { explorePaper, type Choice } from './deep-explore.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const UP = { up: { href: '/fitness/progress', label: 'Progress' } }, isSport = (s: string | undefined): s is Ridden => s === 'ride' || s === 'run' || s === 'swim';
const Explore: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Explore;
/** One of them, in the kit's own shape for that. */
const Pick = ({ title, all, onPick, onClose }: { title: string; all: Choice[]; onPick: (id: string) => void; onClose: () => void }) => <Sheet title={title} onClose={onClose}><div data-shape="c"><Rows>{all.map((c) => <Row key={c.id} title={c.label} on={c.on} onOpen={() => { onClose(); onPick(c.id); }} />)}</Rows></div></Sheet>;
function Whole({ at, say, query }: MakerProps) {
  const clock = useNow(), { today } = clock, all = useSports(), { sports } = all, asked = query.sport, sport = isSport(asked) && (sports.includes(asked) || all.waiting) ? asked : all.first ?? (all.waiting ? null : sports[0] ?? 'ride'), of = useDated('fitness.figures', `figures ${sport}`, sport && { query: { sport, ...spanFor(today) } }), shell = useShellSaid(at);
  const made = sport && of.data ? explorePaper({ all: of.data.activities, sport, sports, query, today, known: of.of?.query ? addDays(of.of.query.to, -1) : today, notes: [...shell, ...older(of, online.value, clock)] }) : null, error = !sports.length && !all.waiting && all.error || (!of.waiting ? of.error : null);
  const to = (next: Record<string, string | undefined>) => { const s = new URLSearchParams(); for (const [k, v] of Object.entries({ ...query, ...next })) if (v) s.set(k, v); go(`${at}${s.size ? `?${s}` : ''}`, { replace: true, still: true }); }, now = made?.now;
  const first = (id: string) => now?.with ? to(id === now.with ? { across: id, up: now.show } : { across: id, show: id }) : to({ show: id, across: id }), second = (id: string) => to({ across: now?.show, up: id || undefined });
  usePaper(say, made ? made.paper : error ? lost('What you’ve done', error, online.value, UP) : undefined, { [AGAIN]: () => { void of.refresh(); all.refresh(); }, by: (v) => to({ by: v }), ...Object.fromEntries(sports.map((s) => [`sport:${s}`, () => to({ sport: s })])),
    'pick:show': () => { if (made) sheet((shut) => <Pick title={now?.with ? 'Along the bottom' : 'What to look at'} all={made.choices.show} onPick={first} onClose={shut} />); }, 'pick:with': () => { if (made) sheet((shut) => <Pick title={now?.with ? 'Up the side' : 'Set against'} all={[{ id: '', label: 'Nothing', on: !now?.with }, ...made.choices.with]} onPick={second} onClose={shut} />); } }); return null;
}
