// What one space's people have done, for an app with the rebuilt pages to draw: the month so far, for those who've said yes to it, what's coming up and what's been shared there (../screens/fitness/friends.tsx, ../parts/fit/together.tsx). What's on it is in ./deep-friends.ts.
import { useState } from 'preact/hooks';
import { call, failed, me, online, refresh, useRoute } from '../data.ts';
import { ahead } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { faceOf } from '../parts/faces.ts';
import { useLatest } from '../parts/doing.tsx';
import { Words } from '../parts/fit/outing.tsx';
import { like, waiting } from '../parts/fit/said.ts';
import { PickYours } from '../parts/fit/together.tsx';
import type { Space } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { whoIsIn } from '../parts/rights.ts';
import { older } from './bits.ts';
import { friendsSpacePaper } from './deep-friends.ts';
import { shareOf } from './friends-paper.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import type { Face } from './paper.ts';
import { Not, picOf, sheet, usePages, usePaper, useShellSaid } from './wires.tsx';

const PAGE = 20, UP = { href: '/fitness/friends', label: 'Friends' };
const Page: Maker = (p) => !deep14() || !me.value || !p.id ? <Not say={p.say} wait={false} /> : <Which {...p} />;
export default Page;
function Which(p: MakerProps) { const r = useRoute('spaces.list', {}, { fresh: 60e3 }), s = r.data?.spaces.find((x) => x.id === p.id && x.kind !== 'private'); return s ? <One key={s.id} {...p} of={s} /> : r.data || r.error && !r.waiting ? <Lost say={p.say} error={r.data ? { code: 'not_found', message: '' } : r.error!} again={() => r.refresh()} /> : <Not say={p.say} wait />; }
function Lost({ say, error, again }: { say: MakerProps['say']; error: { code: string; message: string }; again: () => unknown }) { usePaper(say, lost('This space', error, online.value, { up: UP }), { [AGAIN]: again }); return null; }
function One({ at, say, of: s }: MakerProps & { of: Space }) {
  const clock = useNow(), { today, now, zone } = clock, own = me.value?.account ?? '', shell = useShellSaid(at), month = today.slice(0, 7), board = useRoute('share.board', { params: { id: s.id }, query: { month } }, { hold: true }), [wrong, fail] = useState('');
  const save = useLatest(async (x: { on: boolean; every: boolean }) => { await call('share.board.set', { params: { id: s.id }, body: x }); await refresh((n) => n === 'share.board'); }), set = save.shown ?? board.data;
  const read = (cursor?: string) => useRoute('share.list', { query: { space: s.id, ...(cursor ? { cursor } : {}), limit: PAGE } }, { hold: true }), first = read(), rest = usePages(first.data?.next, (x) => x.next, read, `shares ${s.id}`), mine = useRoute('fitness.activities', { query: { limit: 10 } }, { fresh: 60e3 }).data?.activities ?? [], [week, next] = ahead(today, 0), a = useDays(week!, s.id), b = useDays(next!, s.id);
  const face = (account: string, name: string): Face => { const pic = picOf(faceOf(account)); return { id: account, name, ...(pic ? { pic } : {}) }; }, all = first.data && [...first.data.outings, ...rest.pages.flatMap((p) => p.outings)].filter((o, i, x) => x.findIndex((y) => y.id === o.id) === i), jobs = waiting.value;
  const turn = (x: Partial<{ on: boolean; every: boolean }>) => { if (set) { fail(''); save.put({ on: set.on, every: set.every, ...x }); } }, does: Does = { more: rest.on, share: () => sheet((shut) => <PickYours all={mine} space={s.id} onClose={shut} />), on: (v) => turn({ on: v === 'on' }), every: (v) => turn({ every: v === 'on' }), [AGAIN]: () => Promise.all([first, board].filter((x) => x.error).map((x) => x.refresh())) };
  for (const o of all ?? []) { const x = shareOf(o, { today, jobs, face }); does[x.talk.id] = () => sheet((shut) => <Words of={o} onClose={shut} />); if (x.like) does[x.like.id] = () => like(o, !x.like!.on); }
  usePaper(say, !all && !first.error && !board.data ? undefined : friendsSpacePaper({ space: s, says: whoIsIn(s, own), today, now, zone, me: own, face, rows: board.data?.rows, ...(set ? { set: { on: set.on, every: set.every } } : {}), trouble: save.error ? failed(save.error).message : wrong, days: a.data && [...a.data.days, ...b.data?.days ?? []], ...(all ? { shares: all.map((o) => shareOf(o, { today, jobs, face })) } : {}), ...(!all && first.error && !first.waiting ? { wrong: failed(first.error).message } : {}), more: rest.more, busy: rest.busy, own: mine.length > 0, off: !online.value, notes: [...shell, ...(first.data ? older(first, online.value, clock) : [])] }), does); return <>{rest.draws}</>;
}
