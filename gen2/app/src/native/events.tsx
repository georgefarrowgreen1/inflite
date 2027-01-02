// Rides and races in Astra, for the app to draw. It asks for what the web's own page does (../screens/astra/events.tsx), and who's in the next one; and opens its sheets.
import { useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import { call, me, online, refresh, useRoute } from '../data.ts'; import { useNow } from '../parts/now.ts'; import { useSpaces } from '../parts/where.tsx'; import { go } from '../router.ts';
import { cafes } from '../screens/astra/courses.ts'; import { parted } from '../screens/astra/event-words.ts'; import { Meet, eventHref } from '../screens/astra/events.tsx'; import { MakeEvent } from '../screens/astra/make.tsx';
import { older } from './bits.ts'; import { eventsPaper, nextOf } from './events-paper.ts'; import { asksMore, deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

// (one that's begun as it opens, `?new=yes`, is the web page's own sheet, which is read over this as any is)
const Page: Maker = (p) => !me.value || !deep14() && asksMore(p.query, ['new']) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
const FEW = 10, MORE = 40;
function All({ at, say }: MakerProps) {
  const r = useRoute('astra.events', {}), past = useRoute('astra.events', { query: { past: '1' } }), clock = useNow(), { now, zone } = clock, { spaces } = useSpaces(), shell = useShellSaid(at), [most, show] = useState(FEW), [busy, set] = useState(false), guest = me.value?.role === 'guest';
  const all = parted(r.data?.events ?? [], past.data?.events ?? [], now), first = nextOf(all), who = useRoute('astra.event', first ? { params: { id: first.e.id } } : null).data, bases = (r.data?.bases ?? []);
  const known = r.data && (all.yours.length || all.open.length || past.data || past.error);
  const join = async () => { if (busy || !first) return; set(true); if ((await tried(() => call('astra.event.enter', { params: { id: first.e.id }, body: { team: 1 } }))).ok) pass('You’re in. It’s in your calendar.'); set(false); void refresh((n) => n.startsWith('astra.') || n.startsWith('day.')); };
  usePaper(say, known ? eventsPaper({ ...all, bases: bases.map((b) => ({ space: b.space, name: b.name, cafe: cafes.find((c) => c.road === b.cafe)?.name ?? '', mine: b.mine })), spaceOf: (id) => spaces.find((s) => s.id === id)?.name, ...(first && who ? { rows: { id: first.e.id, rows: who.rows } } : {}), now, zone, guest, off: !online.value, busy, most, notes: [...shell, ...older(r, online.value, clock), ...older(past, online.value, clock, 'again:past')] })
    : r.error && !r.waiting ? lost('Your events', r.error, online.value, { up: { href: '/astra', label: 'Astra' } }) : undefined,
    { [AGAIN]: () => r.refresh(), 'again:past': () => past.refresh(), join, more: () => show(most + MORE), new: () => guest || sheet((shut) => <MakeEvent onClose={shut} onMade={(id) => { shut(); go(eventHref(id)); }} />),
      ...Object.fromEntries(bases.filter((b) => b.mine).map((b) => [`meet:${b.space}`, () => sheet((shut) => <Meet of={b} onClose={shut} />)])) });
  return null;
}
