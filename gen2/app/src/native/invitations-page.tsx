// Invitations, for the app to draw. Asking someone, and taking one back, are the web's own sheets (../parts/invite.tsx).
import { me, online, useRoute } from '../data.ts';
import { useDoing } from '../parts/doing.tsx';
import { Invite, TakeBack } from '../parts/invite.tsx';
import { useNow } from '../parts/now.ts';
import { useSpaces } from '../parts/where.tsx';
import { go } from '../router.ts';
import { older } from './bits.ts';
import type { MakerProps } from './made.ts';
import { AGAIN } from './page-bits.ts';
import { FIRST, settledAs, useOver, coming } from './settled.tsx';
import { invitationsPaper } from './spaces-paper.ts';
import { sheet, usePaper } from './wires.tsx';

type Sent = { id: string; name?: string; expires: string };
function Back({ of, shut }: { of: Sent; shut: () => void }) { const doing = useDoing(); return <TakeBack of={of} doing={doing} onClose={shut} />; }
/** (the spaces may come after it's opened) */
function Ask({ space, shut }: { space?: string | undefined; shut: () => void }) { const { spaces } = useSpaces(); return <Invite {...(space ? { space } : {})} spaces={spaces} onClose={shut} />; }
function Page({ at, say, query }: MakerProps) {
  const guest = me.value!.role === 'guest', all = useRoute('invite.list', guest ? null : {}), clock = useNow(), over = useOver(at), invites = all.data?.invites ?? null, space = query.space;
  const ask = () => sheet((shut) => <Ask space={space} shut={() => { shut(); if (space) go('/settings/invitations', { replace: true }); }} />);
  // (where a space's own page led here to ask somebody into it, the web's page under this one has opened that sheet already)
  usePaper(say, invitationsPaper({ ...over, waits: !guest && coming(all), notes: [...over.notes, ...(all.data ? older(all, online.value, clock) : [])], guest, invites, lost: !all.data && all.error && !all.waiting ? all.error.code === 'offline' ? 'The ones you’ve sent show here once there’s a connection.' : `The ones you’ve sent couldn’t be read. ${all.error.message}` : undefined, ...clock }),
    { ...FIRST, [AGAIN]: () => all.refresh(), invite: ask, ...Object.fromEntries((invites ?? []).filter((i) => i.state === 'open').map((i) => [`back:${i.id}`, () => sheet((shut) => <Back of={{ id: i.id, ...(i.name ? { name: i.name } : {}), expires: i.expires }} shut={shut} />)])) });
  return null;
}
export default settledAs(Page);
