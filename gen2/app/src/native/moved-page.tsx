// What's moved from the older InFlite, and what can, for the app to draw (../screens/settings/moved.tsx). Each has all there is to say of it, and to press, on a sheet.
import { useEffect } from 'preact/hooks';
import type { MoveId } from '@inflite/contract';
import { Sheet, Text } from '@inflite/ui';
import { me, online, useRoute } from '../data.ts';
import OnThisDevice from '../left/here.tsx';
import { how } from '../left/state.ts';
import { isOf, type Is, type List } from '../parts/bring-all.ts';
import { chatOf, keepsTrying, leadOf, standsOf, titleOf, wordsFor, type Move } from '../parts/moved.ts';
import { useNow } from '../parts/now.ts';
import { OneMove, hereSaid, useMorning, useMoves, useMoving } from '../screens/settings/moved.tsx';
import { NotSent, useNotSent } from '../screens/settings/moved-chats.tsx';
import { movedPaper } from './key-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { AGAIN, lost } from './page-bits.ts';
import { sheet, usePaper } from './wires.tsx';

/** How one stands, in a word or two. */
const IS: Record<Is, string> = { offered: 'Can come', going: 'On its way', needs: 'Needs you', sign: 'Needs you', ready: 'Ready', back: 'Going back', part: 'Partly here', here: 'Here' }, AREA: Partial<Record<MoveId, 'mail' | 'chats' | 'money'>> = { mail: 'mail', chat: 'chats', money: 'money' };
/** What's over it says it again if it's left open as it changes, so it reads the list for itself. */
function Its({ id, title, shut }: { id: MoveId; title: string; shut: () => void }) { const { data } = useRoute('moves.list', {}); return <Sheet of={AREA[id] ?? ''} title={title} onClose={shut}>{data ? <OneMove id={id} of={data} /> : <Text>Looking</Text>}</Sheet>; }
function Left({ shut }: { shut: () => void }) { const left = useNotSent(); useEffect(() => { if (!left) shut(); }, [left]); return <Sheet of="chats" title="Messages that weren’t sent" onClose={shut}><NotSent /></Sheet>; }
const NONE: List = { moves: [] };

function Page({ at, say }: MakerProps) {
  const { here, of, title, looking, none } = useMoving(), { all, must, whole } = useMoves(of.data ?? NONE), { now, zone } = useNow(), h = how.value, unsent = useNotSent(), over = useOver(at, of.data ? of.error?.code === 'offline' ? null : of.error : null), morning = useMorning(all.some((m) => m.state === 'moving' || m.state === 'returning'));
  // (Mail's is the owner's, as it is there)
  const mine = all.filter((m) => m.id !== 'mail' || me.value?.role === 'owner'), line = (m: Move) => m.id === 'chat' ? chatOf(m, { now, zone }).lines[0] : m.state === 'offered' ? wordsFor(m.id, !!must?.includes(m.id)).says[0] : m.state === 'moved' ? standsOf(m, now, zone).when : leadOf(m)[0];
  usePaper(say, !of.data && of.error && !here ? lost('What’s moving', of.error, online.value, { up: { href: '/settings', label: 'Settings' } }) : !of.data && !here || looking && !here && !mine.length ? undefined : movedPaper({ ...over, title, ...(h && here ? { here: hereSaid(h) ?? (h.found ? 'Everything has come across' : 'Another person’s things are on it') } : {}), unsent, ...(none && !mine.length ? { none } : {}), ...(whole ? { whole } : {}), ...(morning ? { morning } : {}),
    rows: mine.map((m) => ({ id: m.id, title: titleOf(m, keepsTrying(m, !!must?.includes(m.id))), detail: line(m) ?? '', end: IS[isOf(m)] })) }), {
    ...FIRST, [AGAIN]: () => of.refresh(), here: () => sheet((shut) => <Sheet of="" title="On this iPhone" onClose={shut}><OnThisDevice /></Sheet>), unsent: () => sheet((shut) => <Left shut={shut} />),
    ...Object.fromEntries(mine.map((m) => [`move:${m.id}`, () => sheet((shut) => <Its id={m.id} title={wordsFor(m.id, false).title} shut={shut} />)])) });
  return null;
}
export default settledAs(Page);
