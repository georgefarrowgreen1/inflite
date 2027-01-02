// What was checked for a plan, for the app to draw. It asks for what the web's own page does (../screens/checked.tsx).
import { me, online, useRoute } from '../data.ts'; import { useNow } from '../parts/now.ts';
import { older } from './bits.ts'; import { checkedPaper } from './checked-paper.ts'; import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || !p.id || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <One key={p.id} {...p} />;
export default Page;
function One({ at, id, say }: MakerProps) {
  const r = useRoute('plans.checked', { params: { id: id! } }), hit = useRoute('plans.hidden', r.data?.waiting ? { params: { id: id! } } : null), clock = useNow(), shell = useShellSaid(at);
  // (what it runs into is said before the times are read as good ones, so while that's being found out the page isn't said)
  const w = r.data && (!r.data.waiting || hit.data || hit.error && !hit.waiting) ? r.data : undefined;
  usePaper(say, w ? checkedPaper({ id: id!, checked: w, clashes: hit.data?.clashes ?? [], unsure: w.waiting && !hit.data, clock, notes: [...shell, ...older(r, online.value, clock)] }) : r.error && !r.waiting && !r.data ? lost(r.error.code === 'not_found' ? 'That plan' : 'What was checked', r.error, online.value, { up: { href: '/ask', label: 'Ask' } }) : undefined, { [AGAIN]: () => r.refresh() }); return null;
}
