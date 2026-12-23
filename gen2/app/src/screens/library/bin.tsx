// Whatever's been removed, from anywhere in InFlite, for as long as it can be put back: what core keeps and mail, asked for apart and drawn as one list,
// so that one of them being down never hides the other. It's at /bin, and /bin?kind=note is where a list's own menu opens it. What it says is in ../../parts/bin.ts.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Bar, Button, Empty, Facts, Field, Hidden, Label, RoundButton, RowEnd, Rows, Sheet, Shelf, Stack, Text, Thing, Title, Waiting, say, useNarrow, type MenuItem } from '@inflite/ui';
import type { Service } from '@inflite/contract';
import { CallFailed, call, failed, items, online, refresh, useRoute, type Read } from '../../data.ts';
import { SORTS, backSaid, calledIn, detailIn, emptySaid, goesOn, inOrder, inTurn, itsKind, keyOf, leftSaid, looksFor, manyBackSaid, nameIn, sortOf, together, type Back, type Gone, type Sort } from '../../parts/bin.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { glyphOf, hrefOf, kindName } from '../../parts/kinds.ts';
import { plain } from '../../parts/mail.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { useSettled } from '../../parts/pick.tsx';
import { Failed, MissingSources, More, NeedsConnection, NoMatch, Older } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { cap, count, dayAt, dayShort, timeAt } from '../../parts/words.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';

type From = Gone['of'];
interface Asked { kind?: Exclude<Sort, 'mail'>; q?: string }
interface Got { rows: Gone[]; next: string | null; error?: CallFailed; again?: () => void }
const things = (rows: Extract<Gone, { of: 'thing' }>['row'][]): Gone[] => rows.map((row) => ({ of: 'thing', row })), letters = (rows: Extract<Gone, { of: 'letter' }>['row'][]): Gone[] => rows.map((row) => ({ of: 'letter', row }));
/** One page after another of either list, each asked for where the one before it ends now. */
function Page({ of, ask, cursor, left, n, onPage }: { of: From; ask: Asked; cursor: string; left: number; n: number; onPage: (of: From, n: number, got: Got | null) => void }) {
  const o = { hold: true, keep: !ask.q }, a = useRoute('bin.list', of === 'thing' ? { query: { ...ask, cursor } } : null, o), b = useRoute('mail.list', of === 'letter' ? { query: { box: 'bin', q: ask.q, cursor } } : null, o), error = of === 'thing' ? a.error : b.error, next = (of === 'thing' ? a.data : b.data)?.next;
  useEffect(() => { const rows = of === 'thing' ? a.data && things(a.data.items) : b.data && letters(b.data.threads); onPage(of, n, rows ? { rows, next: next ?? null } : error ? { rows: [], next: null, error, again: () => { void (of === 'thing' ? a : b).refresh(); } } : null); }, [a.data, b.data, error]); useEffect(() => () => onPage(of, n, null), []);
  return left > 1 && next ? <Page of={of} ask={ask} cursor={next} left={left - 1} n={n + 1} onPage={onPage} /> : null;
}

/** (what's held over from the question before is no answer to this one, once this one couldn't be answered) */
const its = <T,>(r: Read<T>): Read<T> => r.error && !r.at ? { ...r, data: undefined, waiting: false } : r;
const areas = (...of: Service[]) => { if (of.includes('core')) void items.fetch(); return refresh((_, s) => of.includes(s)); };
/** Each of them, four at a time, waiting its turn when there are more than may be asked for at once. */
async function each<T>(all: Gone[], go: (g: Gone) => Promise<T>): Promise<{ g: Gone; got?: T; error?: CallFailed }[]> {
  const out: { g: Gone; got?: T; error?: CallFailed }[] = []; let next = 0;
  const one = async () => { while (next < all.length) { const g = all[next++]!; for (let tries = 0; ; tries++) try { out.push({ g, got: await go(g) }); break; } catch (e) { const f = failed(e); if (f.code === 'slow_down' && tries < 3) { await new Promise((r) => setTimeout(r, (f.retry ?? 5) * 1000)); continue; } out.push({ g, error: f }); break; } } };
  await Promise.all(Array.from({ length: Math.min(4, all.length) }, one)); return out;
}
/** Put back, or already back: by another device, or by somebody else a moment ago. */
async function putBack(g: Gone): Promise<Back> {
  try {
    if (g.of === 'letter') { const { box } = await call('mail.change', { params: { id: g.row.id }, body: { box: 'back' } }); return { box }; }
    // (a removal made here that core hasn't had yet is taken back here, connection or not)
    return await items.unremove(g.row.id) ? { count: g.row.inside + 1, folder: true } : await call('bin.restore', { params: { id: g.row.id } });
  } catch (e) { const f = failed(e); if (f.code === 'already_done') return {}; throw f.code === 'offline' && !online.peek() ? new CallFailed('offline', 'Putting it back needs a connection.') : f; }
}
const forGood = async (g: Gone): Promise<void> => { try { await (g.of === 'letter' ? call('mail.erase', { params: { id: g.row.id } }) : call('bin.remove', { params: { id: g.row.id } })); } catch (e) { if (failed(e).code !== 'not_found') throw e; } };
const opensAt = (g: Gone) => g.of === 'letter' ? `/mail/${encodeURIComponent(g.row.id)}` : hrefOf(g.row);

export default function TheBin({ query, pane }: ScreenProps) {
  const mails = useMayMail(), asks = sortOf(query.kind), sort = !mails && asks === 'mail' ? undefined : asks, [q, setQ] = useState(''), words = useSettled(q.trim().slice(0, 100)), finds = online.value ? words : '', narrow = useNarrow(), { nameOf } = useSpaces(), { zone, now } = useNow(), around = { zone, now, placeOf: nameOf }; useTitle('Bin');
  const ask: Asked = { ...(sort && sort !== 'mail' ? { kind: sort } : {}), ...(finds ? { q: finds } : {}) }, key = `${sort ?? ''} ${finds}`, o = { hold: true, keep: !finds }, base = useRoute('bin.list', { query: {} });
  // (with no connection, a sort that was never opened here, or not lately, is in the whole of it, which may have been)
  const own = its(useRoute('bin.list', sort === 'mail' ? null : { query: ask }, o)), whole = base.data, a = !online.value && ask.kind && whole && base.at > own.at ? { ...base, data: { ...whole, items: whole.items.filter((row) => itsKind({ of: 'thing', row }) === ask.kind) } } : own, b = its(useRoute('mail.list', !mails || (sort && sort !== 'mail') ? null : { query: { box: 'bin', ...(finds ? { q: finds } : {}) } }, o)), asked: { of: From; r: Read<unknown> }[] = [...(sort === 'mail' ? [] : [{ of: 'thing' as const, r: a }]), ...(!mails || (sort && sort !== 'mail') ? [] : [{ of: 'letter' as const, r: b }])];
  const [pages, setPages] = useState({ thing: 0, letter: 0 }), [got, setGot] = useState<Record<string, Got>>({}), [done, setDone] = useState<ReadonlySet<string>>(new Set()), [chosen, choose] = useState<ReadonlySet<string> | null>(null), [sheet, set] = useState<{ is: 'one' | 'sure'; of: Gone[] } | 'empty' | null>(null), [late, setLate] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { setPages({ thing: 0, letter: 0 }); setGot({}); setLate(false); const t = setTimeout(() => setLate(true), 2500); return () => clearTimeout(t); }, [key]); useEffect(() => { choose(null); }, [sort]);
  const onPage = (of: From, n: number, x: Got | null) => setGot((was) => { const { [`${of} ${n}`]: _, ...rest } = was; return x ? { ...rest, [`${of} ${n}`]: x } : rest; });

  const { rows, more, stuck } = useMemo(() => {
    const line = (of: From, first: Gone[] | undefined, next: string | null | undefined) => { const after = Array.from({ length: pages[of] }, (_, i) => got[`${of} ${i + 1}`]).filter((x) => !!x), last = after.findLast((x) => !x.error); return { of, here: !!first, rows: [...first ?? [], ...after.flatMap((x) => x.rows)], next: !!(last ? last.next : next), stuck: after.find((x) => x.error) }; };
    const all = [line('thing', a.data && things(a.data.items), a.data?.next), line('letter', b.data && letters(b.data.threads), b.data?.next)].filter((x) => x.here && asked.some((y) => y.of === x.of)), r = inOrder(all); return { rows: r.rows.filter((g) => !done.has(keyOf(g)) && (!words || finds || looksFor(words)(g))), more: r.more.map((i) => all[i]!.of), stuck: all.find((x) => x.stuck)?.stuck };
  }, [a.data, b.data, pages, got, done, key, words]);
  const some = chosen ? rows.filter((g) => chosen.has(keyOf(g))) : [], wait = asked.filter((x) => x.r.data === undefined && x.r.waiting), lost = asked.filter((x) => x.r.data === undefined && !x.r.waiting && x.r.error), asking = Object.entries(pages).some(([of, n]) => n > 0 && !got[`${of} ${n}`]) && !stuck;
  const any = !!base.data?.items.length || !!b.data?.threads.length;

  /** They've left the list. The cursor goes to what's in their place, as it was on one of them. */
  function left(of: Gone[]) {
    const i = rows.findIndex((g) => keyOf(g) === keyOf(of[0]!)); setDone((was) => new Set([...was, ...of.map(keyOf)])); set(null); choose(null); void areas(...new Set(of.map((g) => g.of === 'letter' ? 'mail' as const : 'core' as const)));
    setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; const all = box.current?.querySelectorAll<HTMLElement>('.i-li .i-open'); (all?.[Math.min(Math.max(i, 0), all.length - 1)] ?? document.querySelector<HTMLElement>('#main'))?.focus(); }, 80);
  }
  async function back(of: Gone[]) {
    const all: Awaited<ReturnType<typeof each<Back>>> = []; for (const some of inTurn(of)) all.push(...await each(some, putBack)); const ok = all.filter((x) => !x.error); if (!ok.length && of.length === 1) throw all[0]!.error; if (ok.length) left(ok.map((x) => x.g));
    if (of.length === 1) { const { g, got } = all[0]!; say(backSaid(g, got!, around), () => go(opensAt(g)), 'Open it'); } else say(manyBackSaid(ok.length, ok.filter((x) => (x.got as { folder?: boolean }).folder === false).map((x) => x.g), all.length - ok.length, all.find((x) => x.error)?.error?.message));
  }
  async function erase(of: Gone[]) {
    const all = await each(of, forGood), ok = all.filter((x) => !x.error); if (!ok.length) throw all[0]!.error; left(ok.map((x) => x.g)); say(of.length === 1 ? `${calledIn(of[0]!)} is gone for good.` : `${count(ok.length, 'thing')} ${ok.length === 1 ? 'is' : 'are'} gone for good.${ok.length < all.length ? ` ${all.length - ok.length} couldn’t be removed. ${all.find((x) => x.error)!.error!.message}` : ''}`);
  }
  const kinds = base.data?.kinds ?? [], parts = (Object.keys(SORTS) as Sort[]).filter((k) => k === 'file' || k === sort || (k === 'mail' ? mails : kinds.some((x) => x.kind === k && x.count > 0)));
  const sections: MenuItem[] = [{ label: 'Everything', href: '/bin', on: !sort }, ...parts.map((k): MenuItem => ({ label: SORTS[k], href: `/bin?kind=${k}`, on: k === sort })), ...(rows.length && !chosen ? [{ label: 'Choose several', glyph: 'check' as const, onPick: () => choose(new Set()) }] : []), ...(any ? [{ label: 'Empty the Bin', glyph: 'bin' as const, onPick: () => set('empty') }] : [])];
  // (with nothing in it there's nothing to look for, or among)
  const bare = !sort && !q && !rows.length && !more.length && !wait.length && !lost.length;
  const name = (of: From) => of === 'letter' ? 'The mail that’s in the Bin' : mails ? 'What’s in the Bin besides mail' : 'What’s in the Bin';
  return <Stack gap={3}>{!pane && <Title title="Bin" detail={bare || (narrow && sort) ? undefined : 'Things go for good after 30 days'} part={sort && SORTS[sort]} back={{ label: 'Back to Library', href: '/library' }} sections={bare ? [] : sections} end={<Me />} />}
    {!bare && <Field label="Search the Bin" hideLabel type="search" placeholder="Search the Bin" value={q} onInput={setQ} maxLength={100} hint={words && !online.value ? 'You’re offline, so this looks only at names already here.' : undefined} />}
    {asked.map(({ of, r }) => r.data !== undefined && r.error && r.error.code !== 'offline' && <Older key={of} of={r} />)}{online.value && b.data && asked.some((x) => x.of === 'letter') && <MissingSources all={b.data.missing} />}
    {lost.length < asked.length && lost.map(({ of, r }) => <Banner key={of} action={<Button onClick={() => { void r.refresh(); }}>Try again</Button>}>{r.error!.code === 'offline' && !online.value ? `${name(of)} hasn’t been opened on this device before, so it isn’t shown.` : `${name(of)} couldn’t be opened. ${r.error!.message}`}</Banner>)}
    {lost.length === asked.length ? <Failed error={lost[0]!.r.error!} what="The Bin" onRetry={() => { for (const x of lost) void x.r.refresh(); }} /> : wait.length === asked.length || (wait.length > 0 && !late) ? <Waiting lines={5} label="Opening the Bin" />
      : !rows.length && !more.length ? wait.length > 0 ? null : <None sort={sort} words={words} onClear={() => setQ('')} />
      : <div ref={box}>{chosen && <Label end={<span><Button kind="plain" onClick={() => choose(new Set(some.length === rows.length ? [] : rows.map(keyOf)))}>{some.length === rows.length ? 'None of them' : 'All of them'}</Button><Button kind="plain" onClick={() => choose(null)}>Stop choosing</Button></span>}>Choose several</Label>}<Rows>{rows.map((g) => <One key={keyOf(g)} g={g} says={detailIn(g, around)} left={leftSaid(g, around)} day={goesOn(g, zone)} chosen={chosen && chosen.has(keyOf(g))} onChoose={(on) => { const next = new Set(chosen); if (on) next.add(keyOf(g)); else next.delete(keyOf(g)); choose(next); }} onOpen={() => set({ is: 'one', of: [g] })} onBack={() => back([g]).catch((e: unknown) => say(failed(e).message))} />)}</Rows></div>}
    {wait.length > 0 && wait.length < asked.length && late && <Waiting lines={2} label={wait[0]!.of === 'letter' ? 'Opening the mail that’s in it' : 'Opening the rest'} />}<Hidden live>{words && !wait.length && !a.stale && !b.stale ? `${rows.length}${more.length ? ' or more' : ''} found` : ''}</Hidden>
    {(['thing', 'letter'] as const).map((of) => { const next = (of === 'thing' ? a.data : b.data)?.next; return pages[of] > 0 && next && <Page key={`${of} ${key}`} of={of} ask={ask} cursor={next} left={pages[of]} n={1} onPage={onPage} />; })}
    {stuck && <Text size={2} tone="mut" live>{stuck.error!.message}</Text>}<More next={more.length && !lost.some((x) => more.includes(x.of)) ? 'more' : null} busy={asking && online.value} onMore={() => { if (stuck) stuck.again?.(); else setPages((was) => ({ thing: was.thing + Number(more.includes('thing')), letter: was.letter + Number(more.includes('letter')) })); }} />
    {!wait.length && lost.length < asked.length && !words && <Text size={2} tone="mut">Not here, because they can’t be put back: chat messages that were taken back, what a sealed note said before it was changed, and anything a connected service removed itself.</Text>}
    {chosen && <Bar label="What to do with them" says={chosen.size ? `${some.length} chosen` : 'Tick what you want'}><Chosen of={some} back={back} onSure={() => set({ is: 'sure', of: some })} /></Bar>}
    {sheet === 'empty' ? <EmptySheet mails={mails} onClose={() => set(null)} /> : sheet?.is === 'one' ? <OneSheet key={keyOf(sheet.of[0]!)} g={sheet.of[0]!} with={together(rows, sheet.of[0]!)} says={leftSaid(sheet.of[0]!, around)} back={back} onSure={() => set({ is: 'sure', of: sheet.of })} onClose={() => set(null)} /> : sheet && <SureSheet of={sheet.of} erase={erase} onClose={() => set(null)} />}</Stack>;
}

function One({ g, says, left, day, chosen, onChoose, onOpen, onBack }: { g: Gone; says: string; left: string; day?: string; chosen: boolean | null; onChoose: (on: boolean) => void; onOpen: () => void; onBack: () => Promise<void> }) {
  const name = nameIn(g), [busy, set] = useState(false), end = <RowEnd time={left} dateTime={day ?? ''} />;
  if (chosen !== null) return <Shelf wrap name={name} glyph="bin" detail={says} end={end} pick={{ on: chosen, onChange: onChoose }} />;
  return <Thing wrap glyph={g.of === 'letter' ? 'mail' : glyphOf(g.row)} title={name} detail={says} end={end} onOpen={onOpen} later={<RoundButton glyph="undo" kind="plain" label={`Put back: ${name}`} disabled={busy} onClick={() => { set(true); void onBack().finally(() => set(false)); }} />} />;
}
const None = ({ sort, words, onClear }: { sort?: Sort; words: string; onClear: () => void }) => words ? <NoMatch words={words} action={<Button onClick={onClear}>Clear the search</Button>} /> : sort ? <Empty title={`No ${SORTS[sort].toLowerCase()} in the Bin`} action={<Button href="/bin">Show everything</Button>}>What you remove waits here for 30 days, so you can put it back.</Empty> : <Empty title="The Bin’s empty">What you remove waits here for 30 days, so you can put it back.</Empty>;

/** What needs a connection, said before it's tried. What was removed here since it went can still come back. */
const Away = ({ all }: { all?: boolean }) => <NeedsConnection>{all ? 'Putting things back and removing them for good need a connection.' : 'With no connection, only what you’ve removed since it went can be put back.'}</NeedsConnection>;
function Chosen({ of, back, onSure }: { of: Gone[]; back: (of: Gone[]) => Promise<void>; onSure: () => void }) {
  const { busy, run, error, clear } = useDoing(); useEffect(() => { if (error) { say(error.message); clear(); } }, [error]);
  return <><Button kind="go" disabled={!of.length || !!busy} onClick={() => { void run(() => back(of)); }}>{busy ? 'Putting back' : 'Put back'}</Button><Button kind="bad" disabled={!of.some(isMine) || !!busy || !online.value} onClick={onSure}>Remove for good</Button></>;
}
const isMine = (g: Gone) => g.of === 'letter' || g.row.mine;
/** One of them: what it was, and what can be done with it. */
function OneSheet({ g, with: all, says, back, onSure, onClose }: { g: Gone; with: Gone[]; says: string; back: (of: Gone[]) => Promise<void>; onSure: () => void; onClose: () => void }) {
  const { zone, now } = useNow(), { nameOf } = useSpaces(), { busy, error, run } = useDoing(), today = dayAt(zone, now), shared = g.of === 'thing' && g.row.space !== 'me', on = (at: string | number) => `${cap(dayShort(dayAt(zone, at), today))} at ${timeAt(zone, at)}`, off = !!busy;
  const who = g.of === 'thing' ? g.row.who ? ` by ${g.row.who}` : shared ? ' by you' : '' : '', facts: [string, ComponentChildren][] = g.of === 'letter' ? [['What it was', `Mail${g.row.from ? ` ${/^To /.test(g.row.from) ? plain(g.row.from).replace(/^To/, 'to') : `from ${plain(g.row.from)}`}` : ''}`], ...(g.row.was ? [['Where it was', cap(g.row.was)] as [string, string]] : []), ...(g.row.binned ? [['Removed', on(g.row.binned)] as [string, string]] : [])]
    : [['What it was', [kindName(g.row), !g.row.sealed && g.row.type === 'document' && g.row.kind !== 'folder' && g.row.detail].filter(Boolean).join(', ')], ['Where it was', [g.row.folder, shared ? nameOf(g.row.space) : !g.row.folder && 'Yours alone'].filter(Boolean).join(', in ')], ['Removed', `${on(g.row.removed)}${who}`]];
  return <Sheet title={nameIn(g)} onClose={onClose} footer={<>{isMine(g) && <Button kind="bad" disabled={!!busy || !online.value} onClick={onSure}>Remove for good</Button>}<Button kind="go" disabled={off} onClick={() => { void run(() => back([g])); }}>{busy === 'yes' ? 'Putting it back' : 'Put back'}</Button></>}><Stack><Trouble of={error} />
    <Facts items={[...facts, ...(says ? [['How long it has', says] as [string, string]] : [])]} />{g.of === 'letter' && g.row.preview && !plain(g.row.preview).startsWith(plain(g.row.subject)) && <Text tone="mut">{plain(g.row.preview)}</Text>}
    {g.of === 'thing' && g.row.inside > 0 && <Text>{g.row.inside === 1 ? 'The one thing in it comes back with it.' : `The ${g.row.inside} things in it come back with it.`}</Text>}{!isMine(g) && <Text tone="mut">Somebody else added this, so it isn’t yours to remove for good. It goes by itself when its time is up.</Text>}
    {all.length > 1 && <Button wide disabled={off} onClick={() => { void run(() => back(all), 'all'); }}>{busy === 'all' ? 'Putting them back' : `Put back all ${all.length} removed together`}</Button>}<Away /></Stack></Sheet>;
}
/** Nothing's gone for good without this. */
function SureSheet({ of: all, erase, onClose }: { of: Gone[]; erase: (of: Gone[]) => Promise<void>; onClose: () => void }) {
  const of = all.filter(isMine), { spaces } = useSpaces(), { busy, error, run } = useDoing(), one = of.length === 1 && all.length === 1 ? of[0]! : null, files = of.filter((g) => g.of === 'thing' && g.row.kind === 'file').length, folders = of.filter((g) => g.of === 'thing' && g.row.inside > 0), inside = folders.reduce((n, g) => n + (g.of === 'thing' ? g.row.inside : 0), 0);
  // (what others put in a folder of a space this person doesn't run isn't theirs to remove)
  const others = folders.some((g) => g.of === 'thing' && g.row.space !== 'me' && spaces.find((s) => s.id === g.row.space)?.role !== 'owner'), it = of.length === 1 ? 'it' : 'them';
  return <Sheet title={one ? `Remove ${calledIn(one).replace(/^The/, 'the')} for good?` : `Remove ${count(of.length, 'thing')} for good?`} onClose={onClose} footer={<><Button onClick={onClose}>{of.length === 1 ? 'Leave it' : 'Leave them'}</Button><Button kind="bad" disabled={!!busy || !online.value} onClick={() => { void run(() => erase(of)); }}>{busy ? 'Removing' : 'Remove for good'}</Button></>}><Stack><Trouble of={error} />
    <Text>{[`Nobody can bring ${it} back, not even InFlite.`, inside > 0 && `${inside === 1 ? 'The one thing' : `The ${inside} things`} inside ${inside === 1 ? 'goes' : 'go'} too${others ? ', except what others added, which stays in the Bin' : ''}.`, files > 0 && `Any earlier versions of ${files === 1 ? 'the file' : 'the files'} go too.`].filter(Boolean).join(' ')}</Text>
    {of.length < all.length && <Text tone="mut">{`${count(all.length - of.length, 'thing')} you chose ${all.length - of.length === 1 ? 'was' : 'were'} added by others, so ${all.length - of.length === 1 ? 'it stays' : 'they stay'} until ${all.length - of.length === 1 ? 'its' : 'their'} 30 days are up.`}</Text>}<NeedsConnection>Removing for good needs a connection.</NeedsConnection></Stack></Sheet>;
}
/** All of it, whichever part was open: how many of each, and only what was there when this was opened. */
function EmptySheet({ mails, onClose }: { mails: boolean; onClose: () => void }) {
  const things = useRoute('bin.list', { query: {} }), post = useRoute('mail.list', mails ? { query: { box: 'bin' } } : null), room = useRoute('files.room', {}, { fresh: 5000 }), { busy, run } = useDoing(), [wrong, tell] = useState<CallFailed[]>([]), opened = useRef(Date.now()).current;
  useEffect(() => { void things.refresh(); }, []); useEffect(() => { if (mails) void post.refresh(); }, [mails]);
  // (it's about what was there when this was opened, by InFlite's own clock and never this device's: something removed on another device since isn't lost to a press that's about the rest)
  const at = useRef<{ a?: typeof things; b?: typeof post }>({}), fresh = <T,>(r: Read<T>) => online.value && r.data !== undefined && !r.stale && r.at >= opened ? r : undefined, a = (at.current.a ??= fresh(things)) ?? things, b = (at.current.b ??= fresh(post)) ?? post;
  const first = b.data?.threads ?? [], own = a.data?.kinds.reduce((n, k) => n + k.mine, 0) ?? 0, all = a.data?.kinds.reduce((n, k) => n + k.count, 0) ?? 0, mail = first.length ? b.data?.count ?? first.length : 0;
  const wait = a.waiting || (mails && b.waiting) || (online.value && ((!at.current.a && !a.error) || (mails && !at.current.b && !b.error))), nothing = !own && !mail, bad = (said: string, e: unknown) => new CallFailed(failed(e).code, `${said} ${failed(e).message}`);
  const empty = () => run(async () => {
    tell([]); const before = a.data?.now, until = b.data?.now, out: CallFailed[] = []; let n = 0, m = 0;
    await Promise.all([own && before ? call('bin.empty', { body: { before } }).then((r) => { n = r.count; }, (e: unknown) => { out.push(bad(mails ? 'Everything but mail couldn’t be emptied.' : 'The Bin couldn’t be emptied.', e)); }) : null, mail && until ? (async () => { try { for (let more = true; more;) { const r = await call('mail.empty', { body: { box: 'bin', until } }); m += r.count; more = r.more && r.count > 0; if (r.missing.length) out.push(new CallFailed('broken', r.missing.map((x) => x.message).join(' '))); } } catch (e) { out.push(bad(m ? `${count(m, 'email')} went, and the rest couldn’t yet.` : 'Your mail couldn’t be emptied.', e)); } })() : null]);
    await areas('core', 'mail'); if (out.length) { at.current = {}; tell(out); return; } onClose(); say(`${[n && count(n, 'thing'), m && count(m, 'email')].filter(Boolean).join(' and ') || 'Nothing'} ${n + m < 2 ? 'is' : 'are'} gone for good.`);
  });
  return <Sheet title="Empty the Bin?" onClose={onClose} footer={<><Button onClick={onClose}>Leave it</Button><Button kind="bad" disabled={!!busy || wait || nothing || !online.value} onClick={() => { void empty(); }}>{busy ? 'Emptying' : 'Empty the Bin'}</Button></>}><Stack>{wrong.map((e) => <Trouble key={e.message} of={e} />)}
    {wait ? <Waiting lines={2} label="Counting what’s in it" /> : <><Text>{!all && !mail ? 'There’s nothing left in it.' : emptySaid({ things: own, letters: mail, bytes: own ? room.data?.bin ?? 0 : 0, others: all - own })}</Text>{!nothing && <Text tone="mut">Nobody can bring them back, not even InFlite.</Text>}</>}
    {!a.data && a.error && <Text tone="mut">{`${mails ? 'What’s in it besides mail' : 'What’s in it'} couldn’t be read, so that stays.`}</Text>}{mails && !b.data && b.error && <Text tone="mut">Your mail couldn’t be read, so what’s in its Bin stays.</Text>}<NeedsConnection>Emptying the Bin needs a connection.</NeedsConnection></Stack></Sheet>;
}
