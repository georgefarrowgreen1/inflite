// An item wherever it's listed: as a row, or as a line of a day. Each opens in its own place, says where it came from and
// whether it's sealed or shared, and is marked while it's the open one.
import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Avatar, Moment as Line, Person, PictureRoom, Rows, Thing, say, type MenuItem } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { home } from '../chat/home.ts';
import { sifted } from '@inflite/client';
import { failed, load, useHad, useRoute } from '../data.ts';
import { at, besideNow, go } from '../router.ts';
import { Acts } from './acts.tsx';
import { detailOf, glyphOf, hrefOf, kindName, kindOf, type Moment } from './kinds.ts';
import { draws, expects, facesOf } from './day-pictures.ts';
import { slotName } from './days.ts';
import { faceOf } from './faces.ts';
import { LOOK, homeOf } from './home.ts';
import { useNow } from './now.ts';
import { dayAt, timeAt } from './words.ts';

/** Whether this address is what's beside its list: the open item, what an open page is about, or what's shown there while nothing's open. Follows it. */
export const isOpen = (href: string) => { const w = at.value; return w.pane ? w.path === href || w.inside === href : besideNow() === href; };
/** For the screen at /item/…: a note, a trip or a person opened there goes on to its own screen. True while it's going. */
export function useOwnScreen(item: Item | null | undefined): boolean { const to = item ? hrefOf(item) : '', moves = !!to && !to.startsWith('/item/') && !to.startsWith('/file/') && at.value.path.startsWith('/item/'); useEffect(() => { if (moves) go(to, { replace: true }); }, [moves, to]); return moves; }
const isItem = (x: Item | Brief): x is Item => 'data' in x;
/** One thing in a list: a tile with what it is, or a circle for a person or a business. An Item and a Brief look the same; `detail` and `end` say something else instead. */
export function ItemRow({ of, detail, end }: { of: Item | Brief; detail?: ComponentChildren; end?: ComponentChildren }) {
  const { zone, now } = useNow(), href = hrefOf(of), said = detail ?? (isItem(of) ? detailOf(of, zone, now) : of.detail), kind = kindOf(of), name = kindName(of), title = of.title || 'Untitled';
  const row = { detail: said || undefined, end: end ?? (isItem(of) ? name : of.end ?? (kind === 'document' ? undefined : name)), href, on: isOpen(href), sealed: of.sealed };
  return kind === 'person' || kind === 'business' ? <Someone {...row} id={of.id} name={title} group={kind === 'business'} /> : <Thing {...row} glyph={glyphOf(of)} title={title} />;
}
/** (whose account it is comes from the list of people, never from the record: anyone can write that in one that's shared) */
function Someone(p: Parameters<typeof Person>[0]) { const { data } = useRoute('people.list', {}, { fresh: 60e3 }); return <Person {...p} src={faceOf(data?.people.find((x) => x.id === p.id)?.account)} />; }
export const ItemRows = ({ all }: { all: (Item | Brief)[] }) => <Rows>{all.map((x) => <ItemRow key={x.id} of={x} />)}</Rows>;

/* ---- what a line of a day is drawn with ---- */
type Pictures = typeof import('./day-pictures.tsx'); let pictures: Pictures | undefined;
/** What draws them, fetched once there's one to draw and the day itself is there. Null when it can't be had: a day reads as well without. */
export function usePictures(): Pictures | null | undefined { const [is, set] = useState<Pictures | null | undefined>(pictures); useEffect(() => { if (is) return; let on = true; void load.quietly(() => import('./day-pictures.tsx')).then((m) => { pictures = m; if (on) set(m); }, () => { if (on) set(null); }); return () => { on = false; }; }, []); return is; }
/** A session of theirs that's still to do: its shape, and the route it's on. Its room is kept while it's on its way, unless it's known that their training is still in the older InFlite. */
export function Session({ of: m, day, small }: { of: Moment; day: string; small?: boolean }) {
  const P = usePictures(), { data } = useHad('fitness.get', LOOK); return P ? <P.Training key={m.id} of={m} day={day} small={small} /> : P === null || !expects(m) || homeOf({ data, error: null }) === 'older' ? null : <PictureRoom small={small} />;
}
/** The faces of whoever's on it. Their names are in the line itself. */
function Faces({ of: all }: { of: { id: string; name: string }[] }) { const { data } = useRoute('people.list', {}, { fresh: 60e3 }); return <>{all.map((p) => <Avatar key={p.id} id={p.id} name={p.name} src={faceOf(data?.people.find((x) => x.id === p.id)?.account)} size="small" />)}</>; }
/** One line of a day, as core gives it, with what can be done about it. `quiet` leaves the buttons out. `day`: the one it's under, when that isn't the day it begins. */
export function MomentLine({ of: m, zone, day, quiet }: { of: Moment; zone: string; day?: string; quiet?: boolean }) {
  const href = hrefOf(m), shared = m.space !== 'me', time = m.slot === 'timed' && m.at ? timeAt(zone, m.at) : slotName(m), on = day ?? (m.at && dayAt(zone, Date.parse(m.at))), faces = facesOf(m), picture = on && draws(m) ? <Session of={m} day={on} /> : faces.length ? <Faces of={faces} /> : undefined;
  return <Line time={time} dateTime={m.slot === 'timed' ? m.at : undefined} title={m.title} detail={m.detail} picture={picture} source={m.from ?? (m.sealed ? 'Sealed' : undefined)} sealed={m.sealed} shared={shared} href={href} on={isOpen(href)} past={m.past} actions={!quiet && m.actions.length ? <Acts actions={m.actions} title={m.title} /> : undefined} />;
}

const SENDS = new Set(['event', 'task', 'place', 'trip', 'note', 'list', 'file']);
/** Whether there's something of it to send: a copy of what it says, or for anything in a space, the thing itself. (What's sealed is for one person, and mail is somebody else's words.) */
const sends = (i: Item) => !i.sealed && i.type !== 'message' && (i.space !== 'me' || SENDS.has(i.type === 'document' ? i.data.kind : i.type));
/** "Send in a chat", for the menu of whatever's open, and the sheet it opens. Nothing at all while chats are in the older InFlite. `on`: the day it was opened at. `first`: waited for, so that what's sent is what was just written. */
export function useSendChat(item: Item | null | undefined, { on, first }: { on?: string; first?: () => Promise<unknown> } = {}): { entry: MenuItem[]; sheet: ComponentChildren } {
  const [Sheet, set] = useState<{ is: ComponentType<{ item: Item; on?: string; onClose: () => void }> } | null>(null); if (!item || home.value !== 'here' || !sifted('chats', true) || !sends(item)) return { entry: [], sheet: null };
  const open = async () => { try { await first?.(); const { SendChat } = await load(() => import('./send-chat.tsx')); set({ is: SendChat }); } catch (e) { say(failed(e).message); } };
  return { entry: [{ label: item.type === 'document' && item.data.kind === 'file' ? 'Send it in a chat' : 'Send in a chat', glyph: 'chat', onPick: () => { void open(); } }], sheet: Sheet && <Sheet.is item={item} on={on} onClose={() => set(null)} /> };
}
