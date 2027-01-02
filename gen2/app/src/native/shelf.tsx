// Library for an app at 13: what's asked for, and what each thing that's pressed does. What it says is ./shelf-paper.ts's. Every page asks as the page it's of does, so it's one answer for both, and none
// of them waits for another. What's asked for is little until they've been here a moment, and then the page that's open and the ones beside it have the rest of theirs.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChild } from 'preact';
import { keyOf } from '@inflite/client'; import type { Item } from '@inflite/contract';
import { say as pass } from '@inflite/ui';
import { changes, failed, items, load, me, online, useItem, useRoute, type Read } from '../data.ts';
import { act } from '../parts/acts.tsx';
import { useUnlock } from '../parts/locked.tsx';
import { said } from '../parts/mail.ts';
import { useMailAccess } from '../parts/mail-access.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { under } from '../parts/post.ts';
import { useOpened } from '../parts/sealed.ts';
import type { Trip } from '../parts/trip.ts';
import { useSpaces } from '../parts/where.tsx';
import { addDays, daysFrom } from '../parts/words.ts';
import { shownAt } from '../screens/item/file.tsx';
import { useOwn } from '../screens/mail/shared.tsx';
import { useLooked } from './disk-first.ts';
import { sure as isSure } from './keep.ts';
import { opensLocks } from './lock-acts.ts';
import { isShut } from './locks.ts';
import type { Does } from './made.ts';
import type { Paper, Part } from './paper.ts';
import { SHELF_IDS, type ShelfId } from './parts-shelf.ts';
import { answered, INBOX, usePost, usePurse } from './rooms.tsx';
import { mayAsk } from './rooms-paper.ts';
import { keptShelf } from './shelf-kept.ts';
import { byOf, coversOf, facesOf, foldersOf, inBy, isOdd, isUntold, jotsOf, monthOf, newLeft, opens, openOf, shelfPaper, todosOf, tripsBy, tripsFirst, wasOpen, type FileLook, type Known, type ListIn, type MailIn, type MoneyIn, type Thing } from './shelf-paper.ts';
import { picOf } from './wires.tsx';

const MIN = 60e3, /** as Fitness has it: nobody who only goes by has the rest asked for */ REST = 1000, /** and how long a page is grey for what's still being read of it */ LATE = 6000, FIRST = { file: 3, note: 1, list: 4, trip: 6 }, ALL = { file: 10, note: 6, list: 5, trip: 12 }, THREADS = 3;
type Doc = Extract<Item, { type: 'document' }>; type Money = typeof import('../screens/money.tsx'); type Sums = typeof import('../screens/money/front.tsx');
/** Nothing's been had of it, and nothing's on its way: it couldn't be read, or there's no connection to read it by. */
const noneOf = (r: Read<unknown>): { none: 'lost' | 'away' } | null => r.data === undefined && r.error && !r.waiting ? { none: online.value ? 'lost' : 'away' } : null;

/** One of what's kept, whole, as it comes. Null: it isn't there. */
function One({ id, on }: { id: string; on: (id: string, is: Item | null) => void }) { const { item } = useItem(id); useEffect(() => { if (item !== undefined) on(id, item); }, [item]); return null; }
/** What a file is, how big, and what it looks like where it's a picture. */
function OneFile({ id, on }: { id: string; on: (id: string, is: FileLook) => void }) {
  const { item: i } = useItem(id), file = i?.type === 'document' && i.data.kind === 'file' && !i.sealed ? i : undefined, pic = file?.data.mime?.startsWith('image/') ? picOf(shownAt(file as Parameters<typeof shownAt>[0])) : undefined, is: FileLook = { ...(file?.data.mime ? { mime: file.data.mime } : {}), ...(file?.data.size === undefined ? {} : { size: file.data.size }), ...(pic ? { pic } : {}), ...(file ? { created: file.created } : {}) }, key = JSON.stringify(is);
  useEffect(() => { if (file) on(id, is); }, [key, !!file]); return null;
}
/** What's in a folder. */
function Inside({ id, on }: { id: string; on: (id: string, is: Thing[]) => void }) { const all = useRoute('library.get', { query: { kind: 'all', folder: id } }, { fresh: MIN }).data?.items; useEffect(() => { if (all) on(id, all); }, [all]); return null; }
/** What the last letter in one of them says; and, of one that's been answered from here, whether that answer has been taken back: then it wants one again. */
function Said({ id, own, on, back }: { id: string; own: ReadonlySet<string>; on: (id: string, words: string) => void; back: (id: string) => void }) {
  const t = useRoute('mail.thread', { params: { id }, query: { images: '0' } }, { fresh: 5 * MIN }), last = t.data?.messages.filter((m) => m.state !== 'draft').at(-1), theirs = t.data?.messages.findLast((m) => m.state === 'received' && !own.has(m.from.address.toLowerCase())), words = theirs ? said(theirs.text).words : '', when = answered.get(id), going = under.value.some((j) => j.do === 'send' && j.draft.reply === id), at = t.at, on_ = online.value;
  useEffect(() => { if (words) on(id, words); }, [words]);
  // (it's on its way for as long as it's waiting here, and by the time it isn't the conversation's been read again with it in. With no connection it can only have been taken back, once it's had the moment it takes to be put with what waits)
  useEffect(() => { if (when !== undefined && !going && last?.state === 'received' && Date.parse(last.at) <= when && (at > when || !on_ && Date.now() - when > 5000)) back(id); }, [when, going, last, at, on_]); return null;
}

/** Money's own page, which has what's done to a bill and what's added to it. It's here only once one of those is wanted. */
const overMoney = (form: 'bill' | 'payment') => () => { void load(() => import('./money.tsx')).then((m) => m.over({ is: 'add', form }), (e: unknown) => pass(failed(e).message)); };
/** The month as Money has it, a day at a time, and what pays the bill that's due. */
function useMoney(on: boolean): { purse: Known<MoneyIn>; banked: boolean; does: Does; refresh: () => void } {
  const { today } = useNow(), r = useRoute('money.get', on ? {} : null, { fresh: 5 * MIN }), m = r.data, its = usePurse(on), [sums, got] = useState<Sums>(), [page, turn] = useState<Money>(), [lost, fail] = useState(false), wants = !!m && !sums, more = !!m && !page && (its === null || !!its?.soon), refresh = () => { void r.refresh(); };
  useEffect(() => { if (wants) void load.quietly(() => import('../screens/money/front.tsx')).then((x) => got(() => x), () => fail(true)); }, [wants]); useEffect(() => { if (more) void load.quietly(() => import('../screens/money.tsx')).then((x) => turn(() => x), () => fail(true)); }, [more]);
  if (!on) return { purse: { none: 'hidden' }, banked: false, does: {}, refresh }; if (!m) return { purse: noneOf(r), banked: false, does: {}, refresh }; if (its === null) return { purse: page ? { none: 'empty' } : lost ? { none: 'lost' } : null, banked: !!page && !page.nothing(m), does: {}, refresh }; if (!its || !sums) return { purse: lost ? { none: 'lost' } : null, banked: false, does: {}, refresh };
  // (all of the month where InFlite says it a day at a time. An older one doesn't, and then it's out of what it sent, which is all of it or there's no line)
  const now = sums.monthNow(m, today), key = today.slice(0, 7), by = now && inBy(m.month.by, key, now.currency), long = daysFrom(`${key}-01`, `${addDays(`${key}-28`, 4).slice(0, 7)}-01`), { list, ids } = sums.comingUp(m, today), out = list.filter((i) => i.data.amount < 0), own = now ? now.all.filter((i) => i.data.currency === now.currency) : [];
  const days = !now ? null : by ?? byOf(own.map((i) => ({ day: i.allDay, amount: i.data.amount, title: i.title, category: i.data.category })), today);
  const month = !now || !now.top || !days ? null : monthOf({ today, long, currency: now.currency, in: now.x.in, out: now.x.out, bills: out.flatMap((i) => i.data.due && i.data.due >= today && i.data.currency === now.currency ? [{ id: `bill:${i.id}`, day: i.data.due, amount: i.data.amount }] : []), ...days });
  const first = its.soon ? out[0] : undefined, pay = first && ids.has(first.id) && page ? page.payHere(m, first, today) : null; return { refresh, banked: true, purse: { is: { ...its, month, ...(pay ? { pay: pay.label } : {}) } }, does: first && pay ? { [`pay:${first.id}`]: () => act(pay, first.title) } : {} };
}

/** `notes`: what the shell and an older copy have to say, over every page. `now`: room, uploads and what's on its way, on All and Files. `adds`: what each thing in + does. As `useRooms` is, in ./rooms.tsx: undefined, nothing of it's known yet. `kept`: as the app may keep it, once all it's made from is here and right. */
export function useShelf({ shows, notes, now: news, adds }: { shows: boolean; notes: Part[]; now: Part[]; adds: Does }): { paper: Omit<Paper, 'at'> | null | undefined; kept?: Omit<Paper, 'at'> | undefined; does: Does; draws: ComponentChild } {
  const { today, zone, now } = useNow(), who = me.value?.account ?? '', guest = me.value?.role === 'guest', mayMail = useMayMail() && !guest, mailShut = useMailAccess().may === true && !guest && isShut('mail'), moneyShut = isShut('money'), mail = mayMail || mailShut, noMoney = !!me.value?.day?.off?.includes('money'), [open, turn] = useState<ShelfId>(() => openOf(who)), [rested, rest] = useState(() => wasOpen(who)), on = shows && rested, on_ = online.value;
  useEffect(() => { if (!shows || rested) return; const t = setTimeout(() => { opens(who, openOf(who)); rest(true); }, REST); return () => clearTimeout(t); }, [shows, rested]);
  const of = (kind: 'file' | 'note' | 'list' | 'trip') => useRoute('library.get', { query: { kind, space: undefined } }, { fresh: MIN }), first = useRoute('library.get', { query: { kind: 'all', space: undefined } }), files = of('file'), jots = of('note'), lists = of('list'), trips = of('trip'), inbox = useRoute('mail.list', mayMail ? { query: INBOX } : null, { fresh: MIN });
  const post = usePost(mayMail, true), money = useMoney(!noMoney && !moneyShut), { own } = useOwn(), { may } = useSpaces(), lock = useUnlock(), trouble = (lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message; useEffect(() => { if (trouble) pass(trouble); }, [trouble]);
  const [docs, putDoc] = useState<ReadonlyMap<string, Item | null>>(new Map()), [looks, putLook] = useState<ReadonlyMap<string, FileLook>>(new Map()), [inside, putIn] = useState<ReadonlyMap<string, Thing[]>>(new Map()), [words, putWords] = useState<ReadonlyMap<string, string>>(new Map()), [held, hold] = useState<ReadonlySet<string>>(new Set()), [, again] = useState(0), [late, wait] = useState(false), todos = useRef(new Map<string, { done: number; left: number }>()), order = useRef<string[] | undefined>(undefined);
  const pinned = first.data?.pinned ?? [], papers = files.data?.items ?? [], sheets = jotsOf(jots.data?.items ?? []), sealed = [...pinned, ...sheets, ...lists.data?.items ?? []].some((x) => x.sealed), opened = useOpened(`${first.at} ${jots.at} ${lists.at}`, sealed);
  // (the page that's open and those beside it, once they've stopped going by)
  const ids = SHELF_IDS.filter((id) => mail || id !== 'mail'), here = ids.indexOf(open), near = (id: ShelfId) => on && Math.abs(ids.indexOf(id) - here) < 2, upTo = (kind: keyof typeof ALL, id: ShelfId) => (near(id) ? ALL : FIRST)[kind], doc = (id: string) => { const d = docs.get(id); return d?.type === 'document' && !d.sealed ? d : undefined; };

  /* ---- letters: they're read for what they say three at a time, and those that may be asking are being read already */
  const is = post.post, asking = is ? is.rows.filter((r) => mayAsk(r, now)).slice(0, THREADS) : [], moving = under.value.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []), letters: MailIn | null = is ? { ...is, unread: newLeft(inbox.data?.split, inbox.data?.threads ?? [], is.rows, moving, now), updates: inbox.data?.split?.updates ?? 0, words, answered: new Set(is.rows.filter((r) => (answered.get(r.id) ?? -1) >= Date.parse(r.at)).map((r) => r.id)) } : null;
  const reads = [...new Set([...asking, ...(letters && on ? facesOf(letters).filter((r) => !isOdd(r)) : [])].map((r) => r.id))].slice(0, THREADS), mine = new Set(own.map((a) => a.toLowerCase()));

  /* ---- files: what's in a folder is only asked for with Files open */
  const covers = coversOf(papers).slice(0, upTo('file', 'files')), folders = foldersOf(papers), looksIn = on && open === 'files' ? folders : [], ends = looksIn.flatMap((d) => (inside.get(d.id) ?? []).slice(0, 2).filter((x) => x.kind === 'file' && !x.sealed));

  /* ---- lists: in the order they had as Library opened, so that none moves as something's ticked in it */
  const had = lists.data?.items ?? [], settled = !!lists.data && (!lists.stale || held.size > 0); if (settled && !order.current) order.current = had.map((x) => x.id); const at = order.current && new Map(order.current.map((id, i) => [id, i])), kept = at ? [...had.filter((x) => !at.has(x.id)), ...had.filter((x) => at.has(x.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!)] : had, five = kept.slice(0, ALL.list), some = five.filter((x) => !x.sealed).slice(0, upTo('list', 'lists'));
  const does: Does = { ...adds, ...opensLocks, ...post.does, ...money.does, 'add:bill': overMoney('bill'), 'add:payment': overMoney('payment'), unlock: lock.open, page: (v) => { const to = ids.find((x) => x === v); if (to) { opens(who, to); turn(to); } }, again: () => { putDoc((was) => new Map([...was].filter(([, d]) => d))); for (const r of [first, files, jots, lists, trips, ...(mail ? [inbox] : [])]) void r.refresh(); if (!noMoney) money.refresh(); } };
  const all: ListIn[] = five.map((x) => {
    const d = some.includes(x) ? doc(x.id) : undefined; if (!d) return { x }; const checks = d.data.checks ?? [], still = !changes.value.has(x.id), said_ = still && x.updated === d.updated || !todos.current.has(x.id) ? todosOf(x.detail, checks) : null; if (said_) todos.current.set(x.id, said_);
    for (const c of checks) does[`tick:${x.id}:${c.id}`] = (v) => { hold((s) => new Set(s).add(`${x.id}:${c.id}`)); try { items.change(x.id, { data: { checks: checks.map((y) => y.id === c.id ? { ...y, done: v !== 'off' } : y) } }); } catch (e) { pass(failed(e).message); } };
    const to = todos.current.get(x.id); return { x, checks, ...(to ? { todos: to } : {}) };
  });

  /* ---- trips: which is next is known by what's in them. One that's shared says only who with till it's been read, so every one of those is, a few at a time; and which is next isn't said till they're here, or it's been long enough */
  const roads = tripsFirst(trips.data?.items ?? [], today), going = roads.map((x) => { const t = docs.get(x.id); return { x, ...(t?.type === 'trip' ? { trip: t as Trip } : {}) }; }), next = tripsBy(going, { today, zone }).ahead[0], shared = roads.filter((x) => isUntold({ x })), unread = shared.filter((x) => !docs.has(x.id)), sure = late || !unread.length && (!next || docs.has(next.x.id)), slow = !!trips.data && !sure;
  useEffect(() => { if (!slow) return; const t = setTimeout(() => wait(true), LATE); return () => clearTimeout(t); }, [slow]);
  const asked = [...new Set([...roads.slice(0, upTo('trip', 'trips')), ...(next ? [next.x] : []), ...shared.filter((x) => docs.has(x.id)), ...(on ? unread.slice(0, FIRST.trip) : [])])], pack = next?.trip?.data.packing, packing = pack ? doc(pack)?.data.checks : undefined;
  const known = <T,>(r: Read<unknown>, got: () => T, bare = false): Known<T> => r.data === undefined ? noneOf(r) : bare ? { none: 'empty' } : { is: got() }, sheetWords = new Map<string, Pick<Doc['data'], 'body' | 'checks'>>(sheets.flatMap((x) => { const d = x.sealed ? opened.get(x.id) : doc(x.id)?.data; return d ? [[x.id, d] as const] : []; }));
  const post_: Known<MailIn> = mailShut ? { none: 'locked' } : letters ? { is: letters } : noneOf(inbox), paper = shelfPaper({
    guest, mail, notes, now: news, now_: now, today, zone, pinned, opened: new Map([...opened].map(([id, w]) => [id, { title: w.title }])), post: post_, purse: moneyShut && !noMoney ? { none: 'locked' } : money.purse, banked: money.banked, files: known(files, () => ({ items: papers, looks, inside }), !papers.length), jots: known(jots, () => ({ items: jots.data!.items, words: sheetWords }), !sheets.length),
    lists: known(lists, () => ({ items: all, held, may }), !five.length), trips: trips.data && !sure ? null : known(trips, () => ({ items: going, packs: new Map(next && packing ? [[next.x.id, packing]] : []) }), !roads.length),
  }), put = (id: string, x: Item | null) => putDoc((was) => new Map(was).set(id, x)), any = [first, files, jots, lists, trips].some((r) => r.data || noneOf(r)) || !!post_ || !!money.purse;
  // (the app may have opened on it as it was kept, with these four named on it: none of them goes grey and fills in again, for want of a moment to look)
  const asks = (kind: 'all' | 'file' | 'note' | 'list', r: Read<unknown>) => r.data === undefined ? keyOf('library.get', { query: { kind, space: undefined } }) : undefined, looked = useLooked(true, [asks('all', first), asks('file', files), asks('note', jots), asks('list', lists)]);
  // (what's kept is for another opening, which begins with the order they're in by then, and not with the one that's held here while they're ticked: so it has that)
  const asKept = isSure(first, files, jots, lists) ? keptShelf({ all: first, files, notes: jots, lists, came: looks, today, zone, mail, guest, hidden: noMoney }) ?? undefined : undefined;
  const whole = [...sheets.filter((x) => !x.sealed).slice(0, upTo('note', 'notes')), ...some, ...asked].map((x) => x.id);
  return { does, paper: any && looked ? paper : undefined, kept: asKept, draws: <>{post.draws}{lock.sheet}{reads.map((id) => <Said key={id} id={id} own={mine} on={(x, w) => putWords((was) => new Map(was).set(x, w))} back={(x) => { answered.delete(x); again((n) => n + 1); }} />)}
    {[...new Set([...whole, ...(pack ? [pack] : [])])].map((id) => <One key={docs.get(id) === null && on_ ? `${id} again` : id} id={id} on={put} />)}{[...new Set([...covers, ...ends].map((x) => x.id))].map((id) => <OneFile key={id} id={id} on={(x, l) => putLook((was) => new Map(was).set(x, l))} />)}{looksIn.map((x) => <Inside key={x.id} id={x.id} on={(id, its) => putIn((was) => new Map(was).set(id, its))} />)}</> };
}
