// A space, for the app to draw. It asks for what the web's own page does (../screens/space.tsx), and what's changed in it. All of its calendar, all that's kept there and changing who's in it are that page's own, by its `show`.
import { useEffect, useState } from 'preact/hooks';
import { kept as store, me, online, useRoute } from '../data.ts'; import { ahead, tickOf } from '../parts/days.ts'; import { useDays, useTicks } from '../parts/days.tsx'; import { faceOf } from '../parts/faces.ts'; import { Words } from '../parts/fit/outing.tsx'; import { like, waiting } from '../parts/fit/said.ts'; import { PickYours } from '../parts/fit/together.tsx'; import type { Space } from '../parts/kinds.ts'; import { ROLE } from '../parts/members.tsx'; import { useNames } from '../parts/names.ts'; import { useNow } from '../parts/now.ts';
import { addDoes } from './add-menu.tsx'; import { older } from './bits.ts'; import { shareOf } from './friends-paper.ts'; import { asksMore, deep14 } from './here.ts'; import type { Does, Maker, MakerProps } from './made.ts'; import { SHOWN, SpaceMore } from './space-more.tsx'; import { AGAIN, lost } from './page-bits.ts'; import type { Face } from './paper.ts'; import { looksAgain, soonIn, spacePaper, tickId, type Looked } from './space-paper.ts'; import { Not, picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

const UP = { href: '/library', label: 'Library' };
const Page: Maker = (p) => {
  const more = deep14() && SHOWN.includes(p.query.show ?? ''), ok = !!me.value && !!p.id && (deep14() || !asksMore(p.query, ['day', 'show'])), r = useRoute('spaces.list', ok ? {} : null), s = r.data?.spaces.find((x) => x.id === p.id), clock = useNow(), wrong = ok && !r.data && !!r.error && !r.waiting;
  if (!ok || r.data && (!s || s.kind === 'private')) return <Not say={p.say} wait={false} />; if (!s) return wrong ? <Lost say={p.say} error={r.error!} again={() => r.refresh()} /> : <Not say={p.say} wait />;
  if (more) return <SpaceMore {...p} space={s} spaces={r.data!.spaces} notes={older(r, online.value, clock, 'space:again')} />;
  return <One key={s.id} {...p} space={s} notes={older(r, online.value, clock, 'space:again')} again={() => r.refresh()} />;
};
export default Page;
function Lost({ say, error, again }: { say: MakerProps['say']; error: { code: string; message: string }; again: () => unknown }) { usePaper(say, lost('This space', error, online.value, { up: UP }), { [AGAIN]: again }); return null; }
const NAME = 'spaces-looked';
/** When they last looked at it here, once that's been read; and that they have now. */
function useLooked(id: string, shows: boolean): Looked | undefined {
  const [is, set] = useState<Looked>(); useEffect(() => { if (!shows) return; let on = true; void store.get<Record<string, Looked>>(NAME).catch(() => undefined).then((all) => { const next = looksAgain(all?.[id], Date.now()); if (on) set(next); if (next !== all?.[id]) void store.set(NAME, { ...all, [id]: next }).catch(() => {}); }); return () => { on = false; }; }, [id, shows]); return is;
}
function One({ at, say, shows, space: s, notes, again }: MakerProps & { space: Space; notes: ReturnType<typeof older>; again: () => Promise<void> }) {
  const clock = useNow(), { now, today } = clock, own = me.value?.account ?? '', names = useNames(), shell = useShellSaid(at), looked = useLooked(s.id, shows), [week, next] = ahead(today, 0), a = useDays(week!, s.id), b = useDays(next!, s.id), { isOn, does: ticks } = useTicks(), people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people ?? [];
  const kept = useRoute('library.get', { query: { space: s.id, kind: 'all' } }), news = useRoute('journal.list', { query: { space: s.id } }), shared = useRoute('share.list', { query: { space: s.id, limit: 3 } }), mine = useRoute('fitness.activities', shared.data && (shared.data.outings.length || s.kind === 'group') ? { query: { limit: 10 } } : null, { fresh: 60e3 }).data?.activities ?? [];
  const face = (account: string, name: string): Face => { const pic = picOf(faceOf(account)); return { id: account, name, ...(pic ? { pic } : {}) }; }, days = a.data && [...a.data.days, ...b.data?.days ?? []], jobs = waiting.value, shares = (shared.data?.outings ?? []).map((o) => ({ o, s: shareOf(o, { today, jobs, face }) }));
  const does: Does = { ...addDoes({ space: s.id, over: { day: today } }), share: () => sheet((shut) => <PickYours all={mine} space={s.id} onClose={shut} />), again: () => Promise.all([a, b, kept].filter((x) => x.error).map((x) => x.refresh())), 'space:again': again };
  for (const { m } of days ? soonIn(days, today, now) : []) { const x = tickOf(m); if (x) does[tickId(m)] = () => ticks(m, x); }
  for (const { o, s: x } of shares) { does[x.talk.id] = () => sheet((shut) => <Words of={o} onClose={shut} />); if (x.like) does[x.like.id] = () => like(o, !x.like!.on); }
  usePaper(say, !a.data && !a.error && !kept.data ? undefined : spacePaper({
    space: s, me: own, clock, today, looked, news: news.data?.entries, days, away: a.data?.missing ?? [], isOn, kept: kept.data?.items, shares: shares.map((x) => x.s), own: mine.length > 0, notes: [...shell, ...notes],
    who: s.members.map((m) => { const known = people.find((p) => p.account === m.account); return { face: face(m.account, m.account === own ? m.name : names.full(m.account)), says: ROLE[m.role], ...(m.account === own || !known ? {} : { href: `/people/${known.id}` }) }; }), faceIn: (who) => { const m = s.members.find((x) => x.name === who) ?? s.members.find((x) => names.full(x.account) === who); return m && face(m.account, m.name); },
    wrong: [...(!a.data && a.error && !a.waiting ? [{ id: 'calendar', text: `Its calendar couldn’t be opened. ${a.error.message}` }] : []), ...(!kept.data && kept.error && !kept.waiting ? [{ id: 'library', text: `Its library couldn’t be opened. ${kept.error.message}` }] : [])],
  }), does); return null;
}
