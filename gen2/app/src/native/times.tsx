// Times in Astra, for the app to draw. It asks for what the web's own page does (../screens/astra/times.tsx), and shares a time as it does.
import { useState } from 'preact/hooks'; import { say as pass } from '@inflite/ui';
import { failed, me, online, useRoute } from '../data.ts'; import { useLatest } from '../parts/doing.tsx'; import { useNow } from '../parts/now.ts';
import { courseOf } from '../screens/astra/courses.ts'; import { useHere } from '../screens/astra/here.ts'; import { against, clock, nameOf } from '../screens/astra/times-say.ts'; import { bestOf, racedSaid, shares, toursOf, winsOf } from '../screens/astra/times.tsx';
import { older } from './bits.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { timesPaper } from './times-paper.ts'; import { Not, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, query, say }: MakerProps) {
  const home = useRoute('astra.home', {}, { fresh: 60e3 }), here = useHere(), now = useNow(), shell = useShellSaid(at), [picked, pick] = useState(''), [week, set] = useState(query.show === 'week'), [all, more] = useState(false), mine = bestOf(home.data?.times ?? [], here?.book);
  const course = picked || (query.course && courseOf(query.course) ? query.course : [home.data?.times[0]?.course, here?.last?.route, 'riviera'].find((c) => c && courseOf(c))!), known = !!home.data || !!home.error && !!here;
  const board = useRoute('astra.board', known ? { params: { course }, query: week ? { week: '1' } : {} } : null, { fresh: 30e3 }), own = mine.find((t) => t.course === course), share = useLatest(async (on: boolean) => { try { await shares(course, on); } catch (e) { pass(failed(e).message); throw e; } });
  const scope = share.shown === null ? own?.scope : share.shown ? 'friends' : 'me', to = (c: string) => { if (courseOf(c)) { share.clear(); pick(c); } };
  usePaper(say, !known ? home.error && !home.waiting ? lost('Your times', home.error, online.value, { up: { href: '/astra', label: 'Astra' } }) : undefined
    : timesPaper({ course, week, ...(board.data ? { times: board.data.times } : board.error && !board.waiting ? { error: board.error.code === 'offline' ? 'They need a connection.' : board.error.message } : {}), own: mine.map((t) => ({ course: t.course, name: nameOf(t.course), seconds: t.seconds, ...(t.made ? { made: t.made } : {}), ...(t.scope ? { scope: t.course === course && scope ? scope : t.scope } : {}) })), zone: now.zone, today: now.today, off: !online.value,
      ...(here ? { won: { figures: winsOf(here.book), honours: here.book.honours ?? [], tours: toursOf(here.book), raced: racedSaid(here.book) } } : {}), all, clock, against, notes: [...shell, ...older(home, online.value, now), ...(board.data ? older(board, online.value, now, 'again:board') : [])] }),
    { [AGAIN]: () => home.refresh(), 'again:board': () => board.refresh(), when: (v) => { if (v) set(v === 'week'); }, course: (v) => { if (v) to(v); }, 'share:friends': () => share.put(true), 'share:me': () => share.put(false), 'medals:all': () => more(true), ...Object.fromEntries(mine.map((t) => [`own:${t.course}`, () => to(t.course)])) });
  return null;
}
