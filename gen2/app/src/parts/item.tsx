// An item wherever it's listed: as a row, or as a line of a day. Each opens in its own place, says where it came from and
// whether it's sealed or shared, and is marked while it's the open one.
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Moment as Line, Person, Rows, Thing } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { useRoute } from '../data.ts';
import { at, besideNow, go } from '../router.ts';
import { Acts } from './acts.tsx';
import { detailOf, glyphOf, hrefOf, kindName, kindOf, type Moment } from './kinds.ts';
import { slotName } from './days.ts';
import { faceOf } from './faces.ts';
import { useNow } from './now.ts';
import { timeAt } from './words.ts';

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
/** One line of a day, as core gives it, with what can be done about it. `quiet` leaves the buttons out. */
export function MomentLine({ of: m, zone, quiet }: { of: Moment; zone: string; quiet?: boolean }) {
  const href = hrefOf(m), shared = m.space !== 'me', time = m.slot === 'timed' && m.at ? timeAt(zone, m.at) : slotName(m);
  return <Line time={time} dateTime={m.slot === 'timed' ? m.at : undefined} title={m.title} detail={m.detail} source={m.from ?? (m.sealed ? 'Sealed' : undefined)} sealed={m.sealed} shared={shared} href={href} on={isOpen(href)} past={m.past} actions={!quiet && m.actions.length ? <Acts actions={m.actions} title={m.title} /> : undefined} />;
}
