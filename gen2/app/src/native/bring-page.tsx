// Everything from the older InFlite with one press, for the app to draw (../parts/bring-all.tsx). What's sent is only ever what's on the page.
import { online, useRoute } from '../data.ts';
import { RULE, behindOf, goOf, justChats, roomSaid, rowOf, type List, type Line } from '../parts/bring-all.ts';
import { SIGN, useComing, useMuch, useSignIn, useUntold, useWhole } from '../parts/bring-all.tsx';
import { KEEPS, comes, wordsOf, type Move } from '../parts/moved.ts';
import { AGAIN, lost } from './page-bits.ts';
import { bringPaper } from './key-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { usePaper } from './wires.tsx';

const NOW: Record<Line['state'], string> = { done: 'Here', now: 'On its way', waiting: 'Waiting', stuck: 'Needs you' };
function Page(p: MakerProps) { const { l, came, list, away, onBegun } = useComing(); return l ? <Whole {...p} l={l} came={came} away={away} onBegun={onBegun} /> : <Waits {...p} came={came} error={list.error} again={() => list.refresh()} />; }
function Waits({ say, error, again }: MakerProps & { came: boolean; error: ReturnType<typeof useComing>['list']['error']; again: () => void }) { usePaper(say, error ? lost('What can come', error, online.value, { up: { href: '/settings', label: 'Settings' } }) : undefined, { [AGAIN]: again }); return null; }
function Whole({ at, say, l, came, away, onBegun }: MakerProps & { l: List; came: boolean; away: boolean; onBegun: (moves: Move[]) => void }) {
  const { s, doing, areas, begin, notNow } = useWhole(l, came, onBegun), over = useOver(at, doing.error), open = useSignIn(), untold = useUntold(), is = (id: string) => areas.some((x) => x === id), much = useMuch(areas), room = useRoute('files.room', is('files') ? {} : null, { fresh: 60e3 }).data, offered = s.at === 'offer', going = s.at === 'going' || s.at === 'needs', sign = !offered && (s.sign || away && !s.says.includes(KEEPS));
  usePaper(say, bringPaper({ ...over, title: s.title, says: s.says.join(' '), offered, going: going || s.at === 'back' || s.at === 'put', none: s.at === 'none', go: goOf(s.offer, going), busy: doing.busy, ...(sign ? { sign: open ? SIGN : KEEPS, signs: !!open } : {}), lines: offered ? [] : s.lines.map((x) => ({ id: x.id, title: x.title, end: NOW[x.state], detail: x.detail, act: x.act })),
    offer: [...s.offer.map((m) => rowOf(m, much[m.id])), ...(offered && justChats(s.offer) ? wordsOf('chat').happens.map((title, i) => ({ id: `says:${i}`, title, detail: '' })) : [])], notify: untold && s.offer.some((m) => m.parts.some((x) => x.id === 'gen1-reminders' && comes(x))), tight: roomSaid(much.files?.size, room) || undefined, rule: is('mail') ? RULE : undefined,
    put: s.offer.length ? [...s.apart.flatMap((x) => x.href ? [{ id: x.id, title: x.title, detail: x.detail, act: x.act, href: x.href }] : []), ...s.first.map((x) => ({ id: x.id, title: x.title, detail: x.detail, act: 'Look', href: '/settings/moved' }))] : [], hand: !offered && s.hand.some((h) => !h.done) ? s.hand : [], know: offered ? [] : s.know, behind: s.offer.length ? behindOf(s.offer) : s.stayed }), {
    ...FIRST, begin: () => { if (areas.length) begin(areas, 'go'); }, later: notNow, ...(open ? { sign: open } : {}), ...Object.fromEntries(s.lines.filter((x) => x.act === 'again').map((x) => [`again:${x.id}`, () => begin([x.id], x.id)])) });
  return null;
}
export default settledAs(Page);
