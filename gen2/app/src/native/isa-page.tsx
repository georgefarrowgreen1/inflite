// The ISA, for the app to draw from 14 on. It goes by what the web's own page does (../screens/money/isa.tsx), and a payment is added, changed and taken away in that page's sheet.
import { me } from '../data.ts';
import { sourceOf } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { useSpaces } from '../parts/where.tsx';
import { dayAt } from '../parts/words.ts';
import { isaYears, type IsaYear } from '../screens/money/earn.ts';
import { IsaSheet } from '../screens/money/isa.tsx';
import { isCash } from '../screens/money/sums.ts';
import { isaPaper } from './deep-isa.ts';
import { INVESTED } from './money-alike.ts';
import { inMoney, useMoneyPaper, type Inner } from './money-bits.ts';
import { sheet } from './wires.tsx';

export default inMoney({ what: 'ISA', up: INVESTED }, ({ say, m, of, notes }: Inner) => {
  const today = dayAt('Europe/London', useNow().now), { spaces } = useSpaces(), years = isaYears(m.kept.filter(isCash), me.value?.account ?? '', today) as [IsaYear, ...IsaYear[]], all = years.flatMap((y) => y.all), last = all.find((i) => i.data.category)?.data.category;
  useMoneyPaper({ say, of }, isaPaper({ years, allowance: m.isa?.from === years[0].from ? m.isa.allowance : null, today, from: (i) => sourceOf(i, spaces) || undefined, notes }), {
    add: () => sheet((shut) => <IsaSheet today={today} last={last === 'shares' ? 'shares' : 'cash'} onClose={shut} />), ...Object.fromEntries(all.map((i) => [`isa:${i.id}`, () => sheet((shut) => <IsaSheet item={i} today={today} last="cash" onClose={shut} />)])),
  }); return null;
});
