// The ISA, for the app to draw from 14 on. It goes by what the web's own page does (../screens/money/isa.tsx), and a payment is added, changed and taken away in that page's sheet.
import { me, online, useRoute, type Read } from '../data.ts';
import { sourceOf } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { useSpaces } from '../parts/where.tsx';
import { dayAt } from '../parts/words.ts';
import { isaYears, type IsaYear } from '../screens/money/earn.ts';
import { IsaSheet } from '../screens/money/isa.tsx';
import { isCash, type Answer } from '../screens/money/sums.ts';
import { older } from './bits.ts';
import { isaPaper } from './deep-isa.ts';
import { INVESTED } from './held-bits.ts';
import { Until, isHidden } from './held-page.tsx';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Isa: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Isa;
function Whole(p: MakerProps) { const m = useRoute('money.get', {}); return m.data ? <One {...p} m={m.data} of={m} /> : <Until {...p} of={m} what="Your ISA" up={INVESTED} />; }
function One({ at, say, m, of }: MakerProps & { m: Answer; of: Read<Answer> }) {
  const clock = useNow(), today = dayAt('Europe/London', clock.now), shell = useShellSaid(at), { spaces } = useSpaces(), years = isaYears(m.kept.filter(isCash), me.value?.account ?? '', today) as [IsaYear, ...IsaYear[]], all = years.flatMap((y) => y.all), last = all.find((i) => i.data.category)?.data.category;
  usePaper(say, isaPaper({ hidden: isHidden(), years, allowance: m.isa?.from === years[0].from ? m.isa.allowance : null, today, from: (i) => sourceOf(i, spaces) || undefined, notes: [...shell, ...older(of, online.value, clock)] }), {
    [AGAIN]: () => of.refresh(), add: () => sheet((shut) => <IsaSheet today={today} last={last === 'shares' ? 'shares' : 'cash'} onClose={shut} />), ...Object.fromEntries(all.map((i) => [`isa:${i.id}`, () => sheet((shut) => <IsaSheet item={i} today={today} last="cash" onClose={shut} />)])),
  }); return null;
}
