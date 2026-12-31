// What Library begins with in the app that has room for it (./here.ts rooms10): what wants doing, then Mail, Money and what's kept, each on the page itself. Every one is asked for as its own page
// asks, so it's one answer for both, and none is waited for by the rest. An answer that's given here goes as any letter does, with the same few seconds to take it back.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChild } from 'preact';
import { say as pass } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { failed, items, load, me, newId, online, useItem, useRoute } from '../data.ts';
import { answer, changesOf, plain, said, type Draft, type Letter, type Row } from '../parts/mail.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { gistOf } from '../parts/note.ts';
import { useNow } from '../parts/now.ts';
import { change, foundNow, send, under } from '../parts/post.ts';
import { useOpened } from '../parts/sealed.ts';
import { NONE, shown } from '../parts/shows.ts';
import { askedFree, doingIn, dryFor } from '../parts/spot.ts';
import { useSpaces } from '../parts/where.tsx';
import { useWhose } from '../parts/whose.ts';
import { addDays, ago, cap, dateName, dayAt, dayShort, daysFrom, instantOn, money, timeAt } from '../parts/words.ts';
import { sameAddress } from '../screens/mail/sender.tsx';
import { useFree, type Free } from '../screens/mail/asked.tsx';
import { useOwn } from '../screens/mail/shared.tsx';
import { shownAt } from '../screens/item/file.tsx';
import { laidOut, type Letters } from './mail-paper.ts';
import { sure } from './keep.ts';
import type { Does } from './made.ts';
import { leftBy } from './money-paper.ts';
import type { Act, Part } from './paper.ts';
import { keptRooms, mayAsk, monthLine, questionIn, roomsPaper, runsOut, thenSaid, type AList, type Asking, type PostIn, type PurseIn } from './rooms-paper.ts';
import type { Kept } from './library-paper.ts';
import { picOf } from './wires.tsx';

const MIN = 60e3, HOUR = 36e5, LOOKS = 3;
export const INBOX = { box: 'inbox', sort: 'people', apart: '1' } as const;

/* ---- the letter that wants an answer ---- */
/** Which have been answered from here, and when: what this device last read of one may be from before that. */
export const answered = new Map<string, number>();
/** One that may be: read, to see that it asks, that nobody's answered it since, and what's known of when. Says so, or that it isn't. */
function Look({ row, own, past, on }: { row: Row; own: string[]; /** an answer that's only half written, or that's been taken back, isn't one yet: for the seven pages (./shelf.tsx) */ past?: boolean; on: (id: string, is: Asking | null, does?: Does) => void }) {
  const { zone, today } = useNow(), t = useRoute('mail.thread', { params: { id: row.id }, query: { images: '0' } }, { fresh: 5 * MIN }).data, last = (past ? t?.messages.filter((m) => m.state !== 'draft') : t?.messages)?.at(-1), its = useRef<Free['acts']>([]), last_ = useRef<Asking | null>(null), theirs: Letter | null = last && Date.parse(last.at) > (answered.get(row.id) ?? 0) && last.state === 'received' && !last.wary && !last.stranger && !own.some((a) => sameAddress(a, last.from.address)) ? last : null;
  const words = theirs ? said(theirs.text).words : '', it = theirs && askedFree(words, { now: Date.parse(theirs.at), zone, today: dayAt(zone, theirs.at) }), day = it?.kind === 'free' && it.day >= today ? it.day : '', days = useRoute('day.get', day ? { query: { from: day, to: addDays(day, 1) } } : null, { fresh: 5 * MIN }).data;
  const reply = (over: Partial<Draft>) => { if (!theirs) return; answered.set(row.id, Date.now()); on(row.id, null); void send({ ...answer(`msg_${newId('key')}`, theirs, 'reply', plain(row.subject), own), ...over }).catch((e: unknown) => { answered.delete(row.id); on(row.id, last_.current); pass(failed(e).message); }); };
  const free = useFree(theirs, reply), d = days?.days[0], starts = it?.kind === 'free' && it.time ? instantOn(zone, it.day, it.time) : '', hours = d && shown(d, me.value?.day ?? NONE, today).weather?.hours, dry = starts && hours ? dryFor(hours, starts, doingIn(words)?.minutes ?? 120, (at) => timeAt(zone, at)) : null;
  // (times to choose from are written on the letter's own page: there's more to look at than fits here)
  const acts: Act[] = !free ? [] : it?.kind === 'when' ? [{ id: `answer:${row.id}`, label: 'Answer', kind: 'go', href: `/mail/${encodeURIComponent(row.id)}` }] : free.acts.filter((a) => a.id !== 'times').map((a, i) => ({ id: `ask:${a.id}:${row.id}`, label: a.id === 'yes' ? 'I’m in' : 'Can’t make it', ...(i ? {} : { kind: 'go' as const }) }));
  const is: Asking | null | undefined = !t ? undefined : !theirs || !it ? null : !free ? undefined : { row, says: questionIn(words) || plain(row.subject), ...(it.kind === 'free' ? { then: thenSaid(free.says, dry) } : {}), acts }, key = JSON.stringify(is); its.current = free?.acts ?? []; last_.current = is ?? null;
  useEffect(() => { if (is !== undefined) on(row.id, is, Object.fromEntries((['yes', 'no'] as const).map((w) => [`ask:${w}:${row.id}`, () => its.current.find((a) => a.id === w)?.does()]))); }, [key]); return null;
}
/** Their mail as the inbox has it, and the one of it that wants an answer. */
export function usePost(on: boolean, past?: boolean): { post: PostIn | null | undefined; does: Does; draws: ComponentChild } {
  const { now, zone } = useNow(), { all: addresses, own } = useOwn(), whose = useWhose(), jobs = under.value, data = useRoute('mail.list', on ? { query: INBOX } : null, { fresh: MIN }).data, [asks, put] = useState<ReadonlyMap<string, { is: Asking | null; does: Does }>>(new Map());
  if (!on || !data) return { post: on ? null : undefined, does: {}, draws: null };
  const gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : j.do === 'send' ? [j.draft.id] : [])), moving = jobs.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []), found = (all: Row[]) => all.map((r) => ({ ...r, found: foundNow(r) }));
  const sorts = jobs.flatMap((j) => j.do === 'sender' && j.body.sort ? [j.body] : []), kept: Letters = laidOut(found(data.threads), [], { moving, now, next: false, gone, apart: (r) => sorts.some((d) => sameAddress(d.address, r.address) && d.sort !== INBOX.sort), isIn: () => false }), rows = [...kept.known, ...kept.rest];
  const sending = new Set(jobs.flatMap((j) => j.do === 'send' && j.draft.reply ? [j.draft.reply] : [])), may = rows.filter((r) => mayAsk(r, now)).slice(0, LOOKS), ask = sending.size ? null : may.map((r) => asks.get(r.id)?.is).find((x) => x) ?? null, does: Does = {};
  for (const r of rows) for (const w of ['archive', 'bin'] as const) does[`${w}:${r.id}`] = () => change([r.id], changesOf(w, 'inbox')); for (const r of may) Object.assign(does, asks.get(r.id)?.does);
  const unread = data.split && data.split.people > rows.filter((r) => r.unread).length ? data.split.people : rows.filter((r) => r.unread).length;
  return { does, draws: <>{may.map((r) => <Look key={r.id} row={r} own={own} past={past} on={(id, is, its) => put((was) => new Map(was).set(id, { is, does: its ?? {} }))} />)}</>, post: { rows, ask: ask && { ...ask, row: rows.find((r) => r.id === ask.row.id) ?? ask.row }, unread, now, zone, ...(addresses[0] ? { usual: addresses[0].address } : {}), who: (r) => whose.of(r.address), face: (r) => picOf(whose.face(r)), added: () => false } };
}

/* ---- the month ---- */
type Sums = typeof import('../screens/money/front.tsx');
/** Undefined while it isn't known. Null: there's nothing to say, or it couldn't be read. */
export function usePurse(on: boolean): PurseIn | null | undefined {
  const { today } = useNow(), { data: m, error } = useRoute('money.get', on ? {} : null, { fresh: 5 * MIN }), [sums, got] = useState<Sums>(), [lost, fail] = useState(false), wants = !!m && !sums;
  useEffect(() => { if (wants) void load.quietly(() => import('../screens/money/front.tsx')).then((x) => got(() => x), () => fail(true)); }, [wants]); if (!on) return null; if (!m || !sums) return online.value && (lost || !!error) ? null : undefined;
  const month = sums.monthNow(m, today), { list } = sums.comingUp(m, today), out = list.filter((i) => i.data.amount < 0), said7 = today.slice(0, 7), long = daysFrom(`${said7}-01`, `${addDays(`${said7}-28`, 4).slice(0, 7)}-01`), first = out[0], late = first?.data.due && first.data.due < today;
  const its = month ? month.all.filter((i) => i.data.currency === month.currency) : [], left = month ? month.x.in - month.x.out : 0, days = month ? leftBy(its.map((i) => ({ day: i.allDay, amount: i.data.amount })), today, left) : [], line = monthLine({ days, long, month: said7, bills: out.flatMap((i) => i.data.due && i.data.due >= today && i.data.currency === month?.currency ? [{ day: i.data.due, amount: i.data.amount }] : []) });
  // (what they owe is said as it's written; a finger along the line says the most that went out on a day, and what that left)
  const most = (day: string) => its.filter((i) => i.allDay === day && i.data.amount < 0).sort((a, b) => a.data.amount - b.data.amount)[0], cash = (n: number, c = month?.currency ?? 'GBP') => money(n, c);
  const bills = out.map((i) => { const day = i.data.due, at = day && line && i.data.currency === month?.currency && day >= today ? line.at(day) : undefined; return { id: `bill:${i.id}`, title: i.title || 'Something to pay', when: !day ? 'No day on it' : day < today ? 'Late' : cap(dayShort(day, today)), amount: money(-i.data.amount, i.data.currency), href: `/item/${encodeURIComponent(i.id)}`, ...(at === undefined ? {} : { at }), ...(day && day < today ? { late: true as const } : {}) }; });
  const soon = first?.data.due && (late || first.data.due <= addDays(today, 1)) ? { title: first.title || 'Something', when: late ? 'late' as const : first.data.due === today ? 'today' as const : 'tomorrow' as const } : undefined;
  if (!month || !month.top) { if (!out.length) return null; const all = out.filter((i) => i.data.currency === first!.data.currency).reduce((n, i) => n - i.data.amount, 0); return { value: money(all, first!.data.currency), over: false, says: 'to pay in the next thirty days', days: [], long, bills, ...(soon ? { soon } : {}) }; }
  return { value: cash(Math.abs(left)), over: left < 0, long, bills, ...(soon ? { soon } : {}), ...(line ? { last: line.last, ...(line.zero === undefined ? {} : { zero: line.zero }) } : {}), days: !line ? [] : days.map((d, i) => { const x = most(d.on), after = `${cash(d.value)} left`; return { label: x ? `${dateName(d.on, today)}, ${after}` : dateName(d.on, today), value: x ? `${x.title} ${cash(-x.data.amount)}` : after, part: line.parts[i]! }; }) };
}

/* ---- what's kept ---- */
type Doc = Extract<Item, { type: 'document' }>;
/** A list's own lines, to tick here. */
function OneList({ id, on }: { id: string; on: (id: string, is: Doc | null) => void }) { const { item } = useItem(id), is = item?.type === 'document' && !item.sealed ? item : null; useEffect(() => { on(id, is); }, [is]); return null; }
/** What a file looks like, where it's a picture, and when it came. `day`: that by its day alone, which is as true at the end of it. */
interface Seen { pic?: string; when?: string; day?: string }
function OneFile({ id, on }: { id: string; on: (id: string, is: Seen) => void }) {
  const { now, today, zone } = useNow(), { item: i } = useItem(id), file = i?.type === 'document' && i.data.kind === 'file' ? i : undefined, pic = file?.data.mime?.startsWith('image/') ? picOf(shownAt(file as Parameters<typeof shownAt>[0], { card: true })) : undefined, when = i ? ago(i.created, now, zone) : undefined, day = i ? cap(dayShort(dayAt(zone, i.created), today)) : undefined;
  useEffect(() => { on(id, { ...(pic ? { pic } : {}), ...(when ? { when } : {}), ...(day ? { day } : {}) }); }, [pic, when, day]); return null;
}
const of = (kind: 'note' | 'list' | 'file' | 'trip') => ({ query: { kind, space: undefined } });
/** All of it. `notes`: what Library has to say first, whichever page of it this is. `kept`: as the app may keep it, once all it's made from is here and right. */
export function useRooms(on: boolean, notes: Part[], adds: Does): { paper: ReturnType<typeof roomsPaper> | null | undefined; kept?: ReturnType<typeof roomsPaper>; does: Does; draws: ComponentChild } {
  const who = on ? me.value : null, guest = who?.role === 'guest', mail = useMayMail(), noMoney = !!who?.day?.off?.includes('money'), first = useRoute('library.get', on ? { query: { kind: 'all', space: undefined } } : null), fresh = { fresh: MIN }, some = (k: Parameters<typeof of>[0]) => useRoute('library.get', on ? of(k) : null, fresh);
  const its = { files: some('file'), notes: some('note'), lists: some('list') }, files = its.files.data?.items ?? [], jots = its.notes.data?.items ?? [], lists = its.lists.data?.items ?? [], trips = some('trip').data?.items ?? [], pinned = first.data?.pinned ?? [], { may } = useSpaces(), sealed = [...pinned, ...jots.slice(0, 3), ...lists.slice(0, 2)], words = useOpened(first.data, on && sealed.some((x) => x.sealed)), opened = new Map([...words].map(([id, w]) => [id, { title: w.title, ...(gistOf(w) ? { gist: gistOf(w)! } : {}) }]));
  const post = usePost(on && mail && !guest), purse = usePurse(on && !noMoney), [docs, putDoc] = useState<ReadonlyMap<string, Doc>>(new Map()), [looks, putLook] = useState<ReadonlyMap<string, Seen>>(new Map()), [held, hold] = useState<ReadonlySet<string>>(new Set());
  if (!on) return { paper: null, does: {}, draws: null };
  const two = lists.filter((x) => !x.sealed).slice(0, 2), seen = files.filter((x) => x.kind === 'file' && !x.sealed).slice(0, 10), checks = new Map<string, AList>(), does: Does = { ...adds, ...post.does };
  for (const x of two) { const d = docs.get(x.id); if (!d) continue; const all = d.data.checks ?? []; checks.set(x.id, { id: x.id, title: d.title, space: d.space, items: all, held });
    for (const c of all) does[`tick:${x.id}:${c.id}`] = (v) => { hold((s) => new Set(s).add(c.id)); try { items.change(x.id, { data: { checks: all.map((y) => y.id === c.id ? { ...y, done: v !== 'off' } : y) } }); } catch (e) { pass(failed(e).message); } }; }
  const lost = !!first.error && !first.waiting && !first.data, kept = (all: Kept[]): Kept[] => all;
  // (never with something on it still that's just been taken away or sealed)
  const keep = sure(first, its.files, its.notes, its.lists) ? keptRooms({ all: first, ...its, days: new Map(seen.flatMap((x) => { const day = looks.get(x.id)?.day; return day && !runsOut(x) ? [[x.id, day]] : []; })), mail: mail && !guest, guest }) : null;
  return { does, ...(keep ? { kept: keep } : {}), paper: lost ? null : !first.data ? undefined : roomsPaper({ post: post.post, purse: purse ?? null, noMoney, all: kept(first.data.items), pinned: kept(pinned), files, notes: jots, lists, trips, checks, looks, opened, may, guest, notes0: notes, /* (it's never said that all's quiet by what hasn't been read) */ ready: post.post !== null && purse !== undefined }),
    draws: <>{post.draws}{two.map((x) => <OneList key={x.id} id={x.id} on={(id, is) => putDoc((was) => { const n = new Map(was); if (is) n.set(id, is); else n.delete(id); return n; })} />)}{seen.map((x) => <OneFile key={x.id} id={x.id} on={(id, is) => putLook((was) => new Map(was).set(id, is))} />)}</> };
}
