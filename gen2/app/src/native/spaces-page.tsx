// Spaces, for the app to draw, and one of them (?space=). What's asked first is asked by the web's own sheets (../parts/members.tsx, ../parts/invite.tsx).
import { me, online, useRoute } from '../data.ts';
import { faceOf } from '../parts/faces.ts';
import { Invite } from '../parts/invite.tsx';
import { InSpace, Rename } from '../parts/members.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { Make } from '../screens/settings/spaces.tsx';
import { older } from './bits.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP, type Page as Paper } from './settled-bits.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { spacePaper, spacesPaper } from './spaces-paper.ts';
import { picOf, sheet, usePaper } from './wires.tsx';

const GONE: Paper = { title: 'Spaces', look: 'plain', up: { href: '/settings/spaces', label: 'Spaces' }, parts: [{ id: 'stand:gone', k: 'say', text: 'That space isn’t here. It may have been closed, or you’re not in it any more.' }] };
function Page({ at, say, query }: MakerProps) {
  const who = me.value!, guest = who.role === 'guest', all = useRoute('spaces.list', {}), names = useNames(), people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people ?? [], clock = useNow(), over = useOver(at), id = query.space, spaces = all.data?.spaces, s = id ? spaces?.find((x) => x.id === id && x.kind !== 'private') : undefined, o = { ...over, notes: [...over.notes, ...older(all, online.value, clock)] };
  const left = () => go('/settings/spaces', { replace: true }), ask = (what: Parameters<typeof InSpace>[0]['what']) => () => s && sheet((shut) => <InSpace of={s} what={what} onClose={shut} onLeft={left} />);
  const known = (account: string) => { const p = people.find((x) => x.account === account), pic = picOf(faceOf(account)); return { name: names.full(account), ...(pic ? { pic } : {}), ...(p ? { href: `/people/${p.id}` } : {}) }; };
  usePaper(say, !spaces ? all.error && !all.waiting ? lost(id ? 'That space' : 'Your spaces', all.error, online.value, { up: UP }) : undefined : s ? spacePaper({ ...o, of: s, me: who.account, guest, who: Object.fromEntries(s.members.map((m) => [m.account, known(m.account)])) }) : id ? GONE : spacesPaper({ ...o, spaces, me: who.account, guest }),
    { ...FIRST, [AGAIN]: () => all.refresh(), make: () => sheet((shut) => <Make onClose={shut} />), invite: () => s && sheet((shut) => <Invite space={s.id} spaces={spaces!} onClose={shut} />), rename: () => s && sheet((shut) => <Rename of={s} onClose={shut} />), leave: ask('leave'), close: ask('close'),
      ...Object.fromEntries((s?.members ?? []).map((m) => [`who:${m.account}`, ask(m)])) });
  return null;
}
export default settledAs(Page);
