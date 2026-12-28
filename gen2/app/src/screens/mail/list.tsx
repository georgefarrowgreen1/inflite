// The list: one box at a time, for every address or only one, with people's mail and updates apart in the inbox. It can be
// searched or cut down to what's unread, flagged or has files, several can be chosen at once, and each line can be dealt
// with where it is: from its own menu, by what comes with the pointer, or by taking it sideways with a finger.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { AnswerOf } from '@inflite/contract';
import { Label, Address, Avatar, Banner, Bar, Button, Check, Choice, Empty, Field, Glyph, Grow, Hidden, LetterFrom, LetterLines, Line, Mark, Menu, RoundButton, Row, RowEnd, Rows, Sheet, Stack, Swipe, Text, Title, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, failed, kept, me, online, refresh, useRoute } from '../../data.ts';
import { BOXES, LISTINGS, SHOWS, acts, askOf, boxHref, changesOf, doings, inBox, isShown, itemOf, laterSaid, narrowed, nextAfter, plain, settled, showsIn, unreadLeft, type Act, type Box, type Key, type Listing, type Row as Letter, type Show, siteIn } from '../../parts/mail.ts';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { useSettled } from '../../parts/pick.tsx';
import { binDraft, change, draftHere, draftRows, foundNow, hold, readAll, under } from '../../parts/post.ts';
import { Failed, MissingSources, More, NoMatch, Older } from '../../parts/state.tsx';
import type { Listed } from '../../parts/talk.ts';
import { Tip } from '../../parts/tip.tsx';
import { useWhose } from '../../parts/whose.ts';
import { ago, count } from '../../parts/words.ts';
import { at as place, besideNow, closePane, go, useBeside } from '../../router.ts';
import { First, NoMailbox } from './choose.tsx';
import { DOES, EmptySheet, EraseSheet, KeysSheet, LaterSheet, STAYS, doesIn, focusOn, inList, lost, useFromMail, useKeys, useOwn } from './shared.tsx';
import { sameAddress } from './sender.tsx';
import { unplanned } from './plan.tsx';

interface Asked { box: Box; sort?: 'people' | 'updates'; show?: Show; q?: string; mailbox?: string; apart?: '1' }
interface Got { rows: Letter[]; next: string | null }
/** One page after another, each asked for where the one before it ends now, so that new mail never leaves a gap. */
function Page({ ask, cursor, left, n, onPage }: { ask: Asked; cursor: string; left: number; n: number; onPage: (n: number, got: Got | null) => void }) {
  const { data } = useRoute('mail.list', { query: { ...ask, cursor } }, { hold: true }); useEffect(() => { onPage(n, data ? { rows: data.threads, next: data.next } : null); }, [data]); useEffect(() => () => onPage(n, null), []);
  return left > 1 && data?.next ? <Page ask={ask} cursor={data.next} left={left - 1} n={n + 1} onPage={onPage} /> : null;
}

/** (a phone has no keys to speak of) */
const keyed = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const hrefTo = (id: string) => `/mail/${encodeURIComponent(id)}`;
export function Letters({ list, at, find }: { list: Listing; at?: string; find?: string }) {
  const box = inBox(list), { now, zone } = useNow(), { route: own, all: addresses, domain, choose, wait } = useOwn(), whose = useWhose(), [q, setQ] = useState(find ?? ''), asked = useSettled(q.trim()), [show, setShow] = useState<Show | null>(null);
  // (a search looks everywhere, so it's of everyone's. With no connection what's kept of the whole list is cut down here)
  const base: Asked = { ...(asked ? { box } : askOf(list)), ...(asked ? { q: asked } : list === 'inbox' ? { apart: '1' as const } : {}), ...(at ? { mailbox: at } : {}) }, ask: Asked = show && online.value ? { ...base, show } : base, key = JSON.stringify(ask), where = `${list} ${at ?? ''}`, was = useRef(where);
  const first = useRoute('mail.list', { query: ask }, { hold: was.current === where, fresh: 5000 }), [pages, setPages] = useState(0), [got, setGot] = useState<Record<number, Got>>({}), jobs = under.value; if (first.data) was.current = where;
  useEffect(() => { setPages(0); setGot({}); }, [key]); useEffect(() => { if (find !== undefined) { setQ(find); setShow(null); } }, [find]);
  const [chosen, setChosen] = useState<Set<string> | null>(null), [sheet, setSheet] = useState<{ on: Letter[]; is: 'acts' | 'later' | 'bin' | 'erase' } | { is: 'empty'; n: number | null; until: string } | 'keys' | null>(null); useEffect(() => { setChosen(null); setShow(null); }, [list, at]);
  const open = place.value.pane?.params.thread, near = besideNow() ? decodeURIComponent(besideNow()!.split('/').at(-1)!) : undefined, held = useRef<Letter[]>([]), moving = jobs.flatMap((j) => j.do === 'change' || j.do === 'read' ? [j] : []);
  const [every, setEvery] = useState(false); useEffect(() => { setEvery(false); }, [key]);
  const { rows, next, cut, fresh } = useMemo(() => {
    const seen = new Set<string>(), after = Array.from({ length: pages }, (_, i) => got[i + 1]).filter((x) => !!x), drafts = box === 'drafts' && !asked ? draftRows(jobs) : [], gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : j.do === 'send' ? [j.draft.id] : [])), sorts = jobs.flatMap((j) => j.do === 'sender' && j.body.sort ? [j.body] : []);
    const all = [...drafts, ...first.data?.threads ?? [], ...after.flatMap((x) => x.rows)].filter((r) => !gone.has(r.id) && !seen.has(r.id) && seen.add(r.id)), last = after.length ? after.at(-1)! : null;
    // (what's open stays in the list it was opened from, though being read has taken it out of what's unread: the next one is the one after it)
    const mine = show && open && !seen.has(open) ? held.current.findIndex((r) => r.id === open) : -1; if (mine >= 0) all.splice(Math.min(mine, all.length), 0, held.current[mine]!);
    const rows = settled(all, box, moving, now, at).filter((r) => (r.id === open || isShown(r, show)) && !(ask.sort && sorts.some((d) => sameAddress(d.address, r.address) && d.sort !== ask.sort))).map((r) => ({ ...r, found: foundNow(r) })), next = last ? last.next : first.data?.next ?? null;
    // (whoever's new is at the foot of a short list, and under the last day's mail in a long one: never above it, and never where nobody would find them)
    const all2 = (first.data?.strangers ?? []).filter((r) => !gone.has(r.id) && !seen.has(r.id)), /* (or they're in People already) */ isIn = (r: Letter) => (!r.wary && !!whose.of(r.address)) || jobs.some((j) => j.do === 'sender' && j.body.known && sameAddress(j.body.address, r.address)), theirs = settled(all2, box, moving, now, at).filter((r) => r.id === open || isShown(r, show)).map((r) => ({ ...r, found: foundNow(r) }));
    if (!theirs.length) return { rows, next, cut: rows.length, fresh: 0 }; const known = [...rows, ...theirs.filter(isIn).map((r) => ({ ...r, stranger: undefined, wary: undefined }))].sort((a, b) => theirs.some(isIn) ? b.at.localeCompare(a.at) : 0), news = theirs.filter((r) => !isIn(r)), day = known.filter((r) => Date.parse(r.at) > now - 864e5).length;
    const cut = known.length <= 8 && !next ? known.length : Math.min(known.length, Math.max(3, day)); return { rows: [...known.slice(0, cut), ...news, ...known.slice(cut)], next, cut, fresh: news.length };
  }, [first.data, got, pages, jobs, key, show, open, now, whose.emails]); held.current = rows;
  const things = useFromMail(rows.some((r) => r.found.length > 0)), ids = rows.map((r) => r.id).join('\n'); useEffect(() => { inList.value = ids ? ids.split('\n') : []; }, [ids]);
  const some = chosen ? rows.filter((r) => chosen.has(r.id)) : [];
  // (the two parts of the inbox stay put while one of them's being fetched, so that whoever's going between them by key still can)
  const halves = useRef<Parts>(undefined); if (box !== 'inbox') halves.current = undefined; else if (first.data && !asked) halves.current = first.data.split; const split = halves.current, parted = list === 'updates' || !!split && (split.updates > 0 || split.from.length > 0), left = split && unreadLeft(split, first.data?.threads ?? [], moving, now);
  const missed = lost.value; useEffect(() => { if (open) lost.value = false; }, [open]); useEffect(() => () => { lost.value = false; }, []);
  // (nothing to read or write from here. A mailbox that isn't answering is said instead)
  const none = !!own.data && !addresses.length && !first.data?.missing.length;

  // (the newest is shown beside the list, still marked as new until it's opened. A draft is only opened to be written)
  const newest = rows.toSorted((a, b) => b.at.localeCompare(a.at))[0]; useBeside(box === 'drafts' ? null : newest ? hrefTo(newest.id) : first.data || first.error || (own.data && !addresses.length) ? null : undefined, (was) => rows.some((r) => hrefTo(r.id) === was), first.stale);

  function does(on: Letter[], what: Act, later?: { at: string | null; said: string }) {
    if (!on.length) return; if (what === 'later' && !later) return setSheet({ on, is: 'later' }); if (box === 'drafts' && what === 'bin') return setSheet({ on, is: 'bin' }); setSheet(null);
    const body = changesOf(what, box, later?.at), gone = on.map((r) => r.id), stays = STAYS.has(what), to = stays ? on[0]!.id : nextAfter(rows.map((r) => r.id), gone, on.at(-1)!.id);
    change(gone, body, { when: later?.said }); setChosen(null); focusOn(to); if (!stays && open && gone.includes(open)) if (to) go(hrefTo(to), { replace: true }); else closePane();
  }
  /** What's typed is the search now, whatever the address said. */
  const search = (words: string) => { setQ(words); if (find !== undefined && !open) go(boxHref(list, at), { replace: true }); };
  function bin(on: Letter[]) { setSheet(null); const plans = on.map((r) => { const d = draftHere(r.id); void binDraft(r.id, d ?? { was: r.at }); unplanned(d?.plan); return d?.plan?.item; }); setChosen(null); focusOn(nextAfter(rows.map((r) => r.id), on.map((r) => r.id), on.at(-1)!.id)); if (open && on.some((r) => r.id === open)) closePane(); if (on.length > 1 || !plans[0]) say(on.length === 1 ? 'Draft deleted' : `${on.length} drafts deleted`); }
  const unread = rows.filter((r) => r.unread).length, many = list === 'updates' || parted ? left?.[list === 'updates' ? 'updates' : 'people'] : first.data?.unread, whole = !asked && (!show || show === 'unread') && box === 'inbox';
  // (up to the newest that's shown, so what comes meanwhile stays unread. One address's own count isn't known)
  const mayRead = whole && rows.length > 0 && (at ? unread > 0 : (many ?? unread) > 0), markAll = () => readAll({ until: rows.reduce((a, r) => r.at > a ? r.at : a, ''), sort: list === 'updates' ? 'updates' : 'people', ...(at ? { mailbox: at } : {}) }, at ? next ? 0 : unread : Math.max(many ?? 0, unread));
  // (what's in the others is waiting to be finished, or to go)
  const kept = box !== 'drafts' && box !== 'spam' && box !== 'bin', flagOf = (on: Letter[]): Act => on.every((r) => r.flag) ? 'unflag' : 'flag';
  const step = (d: 1 | -1): boolean => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('#main .i-ls a[href^="/mail/"]')], i = open ? rows.findIndex((r) => r.id === open) : links.indexOf(document.activeElement as HTMLAnchorElement); if (!rows.length) return false; const to = i < 0 ? 0 : i + d; if (to < 0 || to >= rows.length) return true;
    if (open) go(hrefTo(rows[to]!.id), { replace: true }); else { links[to]?.focus(); links[to]?.scrollIntoView({ block: 'nearest' }); } return true;
  };
  useKeys((k: Key) => {
    if (k === 'next') return step(1); if (k === 'before') return step(-1); if (k === 'new') { if (none) return false; go('/mail/new'); return true; } if (k === 'help') { setSheet('keys'); return true; } if (k === 'choose') { setChosen(chosen ? null : new Set()); return true; } if (k === 'readall') { if (mayRead) markAll(); return mayRead; }
    if (k === 'search') { document.querySelector<HTMLElement>('#main input[type="search"]')?.focus(); return true; } if (open) return false;
    const line = rows.find((r) => document.activeElement?.getAttribute('href') === hrefTo(r.id)), on = chosen?.size ? some : line ? [line] : []; if (!on.length) return false; const may = [...acts(on[0]!, box), ...(kept ? [flagOf(on)] : [])], want: Act | null = k === 'flag' ? flagOf(on) : k === 'unread' ? (on[0]!.unread ? 'read' : 'unread') : k === 'archive' || k === 'later' || k === 'bin' || k === 'spam' ? k : null;
    if (!want || !may.includes(want)) return false; does(on, want); return true;
  });

  // (what an address they had brought stays readable: only when there's nothing here is this all there is)
  if (none && !rows.length && !asked && !show) return <Stack gap={5}><Title title="Mail" end={<Me />} />{me.value?.role === 'owner' && <Coming />}{choose ? <First domain={domain} /> : <NoMailbox wait={wait} />}</Stack>;
  /** Everything the list itself can do, once (a box is only emptied whole, so not while a part of it's shown): Title puts it in its menu on a phone, and in "More for Inbox" anywhere else. */
  const doesHere: MenuItem[] = [...(mayRead ? [{ label: 'Mark all as read', glyph: 'mail' as const, onPick: markAll }] : []), ...(rows.length > 0 && !chosen ? [{ label: 'Choose several', glyph: 'check' as const, onPick: () => setChosen(new Set()) }] : []),
    ...((box === 'bin' || box === 'spam') && rows.length > 0 && !asked && !show && !at ? [{ label: box === 'bin' ? 'Empty the Bin' : 'Empty Spam', glyph: 'bin' as const, onPick: () => setSheet({ is: 'empty', n: next || !first.data ? null : rows.length, until: new Date(Math.max(first.at, ...rows.map((r) => Date.parse(r.binned ?? r.at)))).toISOString() }) }] : []), ...(keyed() ? [{ label: 'Keys', glyph: 'list' as const, onPick: () => setSheet('keys') }] : [])];
  const boxes: MenuItem[] = [...(Object.keys(BOXES) as Box[]).map((b): MenuItem => ({ label: BOXES[b].name, href: boxHref(b, at), on: b === box })), ...(addresses.length > 1 ? [{ label: 'Every address', glyph: 'mail' as const, href: boxHref(list), on: !at, aside: true as const }, ...addresses.map((a): MenuItem => ({ label: a.address, glyph: 'mail', href: boxHref(list, a.address), on: a.address === at, aside: true }))] : []), ...doesHere];
  const detail = [box === 'inbox' && !parted && many && !at ? `${many.toLocaleString('en-GB')} unread` : '', at ?? (addresses.length === 1 ? addresses[0]!.address : '')].filter(Boolean).join(' · '), waits = jobs.flatMap((j) => j.do === 'send' && !j.now ? [j.draft] : []), shows = showsIn(box), asksStep = online.value && own.data && !own.data.asked ? addresses.filter((a) => a.kind === 'connected' && a.mirror === 'off' && a.state === 'on').map((a) => a.address) : [];
  // (one thing at a time: what's asked of them, or has gone wrong, comes before anything that's only worth knowing)
  const busy = box !== 'inbox' || !first.data || !!first.error || first.data.missing.length > 0 || missed || !!asked || !!show || !!chosen || waits.length > 0 || asksStep.length > 0 || !!choose && !later.value;
  return <Stack gap={3}><Title title={BOXES[box].name} detail={detail && <Address>{detail}</Address>} sections={boxes} end={<>{!none && <RoundButton glyph="edit" label="New message" href="/mail/new" kind={place.value.pane || besideNow() ? 'plain' : 'go'} />}<Me /></>} />
    {(!none || rows.length > 0 || !!q) && <Line gap={1}><Grow><Field label="Search mail" hideLabel type="search" placeholder="Search mail" value={q} onInput={search} hint={asked && box === 'inbox' ? 'Everywhere but Spam and Bin' : undefined} /></Grow>
      {shows.length > 0 && <Menu label="Show" glyph="list" items={[{ label: 'Everything', on: !show, onPick: () => setShow(null) }, ...shows.map((x) => ({ label: SHOWS[x].name, on: x === show, onPick: () => setShow(x) }))]} />}</Line>}
    {parted && !asked && <Halves on={list === 'updates' ? 'updates' : 'people'} at={at} left={at ? undefined : left} />}
    {missed && <Banner action={<Button onClick={() => { lost.value = false; }}>OK</Button>}>That conversation isn’t here any more.</Banner>}
    {me.value?.role === 'owner' && <Coming />}{!online.value ? null : <MissingSources all={first.data?.missing} />}{asksStep.length > 0 && <InStep all={asksStep} />}
    {choose && <Another domain={domain} />}
    <Tip of="mail" quiet={busy}>Bookings and bills in your mail go into your calendar and Money by themselves. If one’s wrong, say so on its letter.</Tip>
    {waits.map((d) => <Banner key={d.id} action={<Button onClick={() => { void hold(d); }}>Take it back</Button>}>{`${d.subject.trim() ? `“${plain(d.subject)}”` : 'A message'} is waiting to go. It leaves when this device is online with InFlite open.`}</Banner>)}
    {show && <Line spread><Text size={2} tone="mut" live>{`${SHOWS[show].name} only`}</Text><Button kind="plain" onClick={() => setShow(null)}>Show everything</Button></Line>}
    {first.data && first.error && first.error.code !== 'offline' && <Older of={first} />}
    {!first.data && !rows.length ? first.error && !first.waiting ? <Failed error={first.error} what="Your mail" onRetry={() => { void first.refresh(); }} /> : <Waiting lines={6} label="Opening your mail" /> : !rows.length ? <None list={list} q={asked} show={show} updates={list === 'inbox' && parted ? at ? 0 : left?.updates ?? 0 : null} at={at} onClear={() => search('')} />
      : [...(cut ? [{ key: 'known', label: '', of: rows.slice(0, cut) }] : []), ...(fresh ? [{ key: 'new', label: 'New to you', of: rows.slice(cut, cut + fresh).slice(0, every ? fresh : 5) }] : []), ...(cut + fresh < rows.length ? [{ key: 'rest', label: fresh ? 'Earlier' : '', of: rows.slice(cut + fresh) }] : [])].map((part) => <div key={part.key}>{part.label && <Label>{part.label}</Label>}<Rows>{part.of.map((r) => <OneRow key={r.id} r={r} who={whose.of(r.address)} face={whose.face(r)} usual={at ?? addresses[0]?.address} box={box} news={!!asked && !!r.news} now={now} zone={zone} added={r.found.some((f) => !!itemOf(things, f))} open={r.id === (open ?? near)} chosen={chosen ? chosen.has(r.id) : null} onChoose={(on) => { const s = new Set(chosen); if (on) s.add(r.id); else s.delete(r.id); setChosen(s); }} onDo={(w) => does([r], w)} onMore={() => setSheet({ on: [r], is: 'acts' })} />)}</Rows>{part.key === 'new' && !every && fresh > 5 && <Button kind="plain" onClick={() => setEvery(true)}>{`Show ${fresh - 5} more`}</Button>}</div>)}
    <Hidden live>{asked && first.data ? `${count(rows.length, 'message')} found` : ''}</Hidden>
    {pages > 0 && first.data?.next && <Page key={key} ask={ask} cursor={first.data.next} left={pages} n={1} onPage={(n, x) => setGot((g) => { const { [n]: _, ...rest } = g; return x ? { ...rest, [n]: x } : rest; })} />}
    <More next={next} busy={pages > Object.keys(got).length && online.value} onMore={() => setPages((n) => n + 1)} />
    {!asked && !show && !!first.data?.out && <Line><Button kind="plain" href="/mail/box/spam">{`${first.data.out.toLocaleString('en-GB')} kept out today`}</Button></Line>}
    {chosen && <Bar label="What to do with them" says={chosen.size ? `${chosen.size} chosen` : 'Tick what you want'}>{some.length > 0 && (['archive', 'inbox', 'later', 'bin'] as const).filter((w) => doings(some[0]!, box).includes(w)).map((w) => <RoundButton key={w} glyph={DOES[w].glyph} label={doesIn(w, box)} kind="plain" onClick={() => does(some, w)} />)}
      <Menu label="More to do" items={[...(some.length && kept ? [flagOf(some), some.some((r) => r.unread) ? 'read' as const : 'unread' as const].map((w) => ({ label: DOES[w].label, glyph: DOES[w].glyph, onPick: () => does(some, w) })) : []), ...(some.length && kept && box !== 'sent' ? [{ label: 'Spam', glyph: 'spam' as const, onPick: () => does(some, 'spam') }] : []), ...(some.length && (box === 'spam' || box === 'bin') ? [{ label: 'Delete for good', glyph: 'bin' as const, onPick: () => setSheet({ on: some, is: 'erase' }) }] : []), { label: 'Choose all of these', glyph: 'list', onPick: () => setChosen(new Set(rows.map((r) => r.id))) }]} /><RoundButton glyph="close" label="Stop choosing" kind="plain" onClick={() => setChosen(null)} /></Bar>}
    {sheet === 'keys' ? <KeysSheet onClose={() => setSheet(null)} /> : sheet?.is === 'later' ? <LaterSheet n={sheet.on.length} set={sheet.on.length === 1 ? sheet.on[0]!.later : undefined} onClose={() => setSheet(null)} onPick={(at, said) => does(sheet.on, 'later', { at, said })} />
      : sheet?.is === 'bin' ? <DeleteSheet n={sheet.on.length} onClose={() => setSheet(null)} onDelete={() => bin(sheet.on)} />
      : sheet?.is === 'empty' ? <EmptySheet box={box === 'spam' ? 'spam' : 'bin'} n={sheet.n} until={sheet.until} onClose={() => setSheet(null)} />
      : sheet?.is === 'erase' ? <EraseSheet ids={sheet.on.map((r) => r.id)} onDone={() => { setChosen(null); if (open && sheet.on.some((r) => r.id === open)) closePane(); }} onClose={() => setSheet(null)} />
      : sheet ? <Sheet title={plain(sheet.on[0]!.subject)} onClose={() => setSheet(null)}><Rows>{acts(sheet.on[0]!, box).map((w) => <Row key={w} lead={<Glyph name={DOES[w].glyph} />} title={doesIn(w, box)} onOpen={() => does(sheet.on, w)} />)}{(box === 'spam' || box === 'bin') && <Row lead={<Glyph name="bin" />} title="Delete for good" onOpen={() => setSheet({ on: sheet.on, is: 'erase' })} />}<Row lead={<Glyph name="check" />} title="Choose several" onOpen={() => { setChosen(new Set(sheet.on.map((r) => r.id))); setSheet(null); }} /></Rows></Sheet> : null}</Stack>;
}
type Parts = AnswerOf<'mail.list'>['split'];
/** The inbox's two halves, each with an address of its own. Its number is what's unread there. */
function Halves({ on, at, left }: { on: 'people' | 'updates'; at?: string; left?: { people: number; updates: number } }) {
  const n = (x: 'people' | 'updates') => left?.[x] ? ` ${left[x].toLocaleString('en-GB')}` : '', box = useRef<HTMLDivElement>(null);
  // (a new list takes the cursor to its top, but whoever's going between these by key is still on them, and no key's lost between)
  const turn = (to: 'people' | 'updates') => { const top = document.querySelector<HTMLElement>('#main'), stay = () => box.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true }); go(boxHref(to === 'updates' ? to : 'inbox', at)); top?.addEventListener('focus', stay, { once: true }); setTimeout(() => top?.removeEventListener('focus', stay), 500); };
  return <div ref={box}><Choice label="Whose mail" value={on} options={[{ value: 'people', label: `People${n('people')}` }, { value: 'updates', label: `Updates${n('updates')}` }]} onChange={turn} /></div>;
}
/** For the owner, while their older mail changes over to being kept here: seconds, and rarely a minute. */
function Coming() {
  const r = useRoute('mail.crossing', {}, { fresh: 60e3 }), on = r.data?.state === 'switching'; useEffect(() => { if (!on) return; const t = setInterval(() => { void refresh((_, s) => s === 'mail'); }, 5000); return () => clearInterval(t); }, [on]);
  return on ? <Banner>Bringing your mail across. The rest will be here in a moment.</Banner> : null;
}
/** For someone whose mail is all from elsewhere, until they say not now on this device. Settings has it for ever after. */
const LATER = 'mail.choose', later = signal(true); void kept.get<boolean>(LATER).then((v) => { later.value = v === true; }, () => {});
const Another = ({ domain }: { domain: string }) => later.value ? null : <Banner action={<Line gap={1}><Button href="/settings/mail">Choose it</Button><Button kind="plain" onClick={() => { later.value = true; void kept.set(LATER, true); say('It’s in Settings, under Mail, whenever you like'); }}>Not now</Button></Line>}>{`You can have an address at ${domain} too.`}</Banner>;
/** Asked once: whether what's done here is done in a mailbox connected before InFlite could. Settings has it for ever after. */
function InStep({ all }: { all: string[] }) {
  const [busy, setBusy] = useState(false);
  const answer = async (yes: boolean) => { setBusy(true); try { if (yes) for (const address of all) await call('mail.address.set', { body: { address, mirror: true } }); await call('mail.settings', { body: { asked: true } }); await refresh((_, s) => s === 'mail'); say(yes ? all.length === 1 ? `${all[0]} will be kept in step` : 'They’ll be kept in step' : 'Nothing there will change. You can turn it on in Settings'); } catch (e) { say(failed(e).message); } finally { setBusy(false); } };
  return <Banner action={<Line gap={1}><Button disabled={busy} onClick={() => { void answer(true); }}>Yes</Button><Button kind="plain" disabled={busy} onClick={() => { void answer(false); }}>Not now</Button></Line>}>{`Keep ${all.length === 1 ? all[0] : `your ${all.length} other mailboxes`} in step with what you read and archive here?`}</Banner>;
}

function OneRow({ r, who, face, usual, box, news, now, zone, added, open, chosen, onChoose, onDo, onMore }: { r: Letter; who?: Listed; /** their photo */ face?: string; /** the address nobody needs telling it came to */ usual?: string; box: Box; /** say that it's an update: in a search, where they're among the rest */ news: boolean; now: number; zone: string; added: boolean; open: boolean; chosen: boolean | null; onChoose: (on: boolean) => void; onDo: (w: Act) => void; onMore: () => void }) {
  const from = r.wary ? siteIn(r.address) : plain(r.from) || plain(r.address) || 'Unknown sender', subject = plain(r.subject) || 'No subject', may = doings(r, box), quick = may[0]!, when = r.later && box === 'later' ? r.later : r.at, waits = r.later && Date.parse(r.later) > now ? laterSaid(r.later, now, zone) : '', from1 = r.labels.find((l) => l.includes('@') && l.toLowerCase() !== usual?.toLowerCase()), said = plain(r.preview), preview = said.startsWith(subject) ? said.slice(subject.length).replace(/^[\s.:,–-]+/, '') : said;
  const marks = [r.wary && <Mark key="y" glyph="alert" warn>Not who it says</Mark>, !r.wary && r.labels.includes('Unverified') && <Mark key="u" glyph="alert" warn>Unverified</Mark>, r.labels.includes('No answer yet') && <Mark key="n" glyph="bell">No answer yet</Mark>, r.flag && <Mark key="g" glyph="flag">Flagged</Mark>, news && <Mark key="w" glyph="list">Updates</Mark>, waits && <Mark key="l" glyph="clock">{`Later, ${waits}`}</Mark>, ...r.found.slice(0, 2).map((f) => <Mark key={f.say} glyph={f.kind === 'bill' ? 'money' : f.kind === 'time' ? 'clock' : 'day'}>{plain(f.say)}</Mark>), added && <Mark key="d" glyph="check">Added to your calendar</Mark>, r.files > 0 && <Mark key="f" glyph="attach">{count(r.files, 'file')}</Mark>, from1 && <Mark key="a" glyph="mail">{plain(from1)}</Mark>].filter(Boolean);
  // (each of these is in the row's own menu too: what comes with the pointer isn't there for a finger, and neither is there on a narrow screen with a mouse)
  const does = (w: Act) => doesIn(w, box), aside = (w: Act | undefined) => w && chosen === null ? { glyph: DOES[w].glyph, label: does(w), onDo: () => onDo(w) } : undefined, first = quick === 'bin' ? undefined : quick;
  const menu = <RoundButton glyph={box === 'drafts' ? 'bin' : 'more'} label={`${box === 'drafts' ? 'Delete' : 'More for'}: ${subject}`} kind="plain" popup="dialog" onClick={() => box === 'drafts' ? onDo('bin') : onMore()} />;
  return <Swipe right={aside(first)} left={aside((['later', 'bin'] as const).find((w) => may.includes(w)))}><Row on={open || chosen === true} href={chosen === null ? hrefTo(r.id) : undefined} onOpen={chosen === null ? undefined : () => onChoose(!chosen)} lead={chosen === null ? <Avatar size={r.wary ? 'not' : r.stranger ? 'new' : undefined} id={who?.id ?? (r.address || r.id)} src={r.wary || r.stranger ? undefined : face} glyph={r.wary ? 'close' : undefined} group={who?.kind === 'business'} name={plain(r.from).replace(/^To /, '').replace(/[\u2066-\u2069]/g, '')} /> : <Check label={`Choose ${from}: ${subject}`} on={chosen} onChange={onChoose} />}
    title={<LetterFrom unread={r.unread}>{from}{r.count > 1 ? ` (${r.count})` : ''}<Hidden>{`: ${subject}`}</Hidden></LetterFrom>} detail={<LetterLines subject={subject} preview={preview}>{marks.length > 0 ? marks : undefined}</LetterLines>}
    later={chosen === null && <>{first && <RoundButton glyph={DOES[first].glyph} label={`${does(first)}: ${subject}`} kind="plain" onClick={() => onDo(first)} />}{menu}</>} end={<RowEnd time={box === 'later' && waits ? '' : ago(when, now, zone)} dateTime={when}>{chosen === null && menu}</RowEnd>} /></Swipe>;
}
function None({ list, q, show, updates, at, onClear }: { list: Listing; q: string; show: Show | null; /** how many updates are unread, when they're apart */ updates: number | null; at?: string; onClear: () => void }) {
  if (q) return <NoMatch words={q} more={narrowed(q) ? undefined : 'You can also use from:ada or has:file.'} action={<Button onClick={onClear}>Clear the search</Button>} />; if (show) return <Empty title={SHOWS[show].none}>{SHOWS[show].next}</Empty>;
  const { none, next } = LISTINGS[list]; return <Empty title={none} action={updates !== null ? <Button href={boxHref('updates', at)}>Open Updates</Button> : list === 'inbox' ? <Button href="/mail/box/archive">Open Archive</Button> : list === 'drafts' || list === 'sent' ? <Button href="/mail/new">Write a message</Button> : <Button href={boxHref('inbox', at)}>Go to {list === 'updates' ? 'People' : 'Inbox'}</Button>}>{updates ? `Updates has ${updates.toLocaleString('en-GB')} unread.` : next}</Empty>;
}
/** A draft never goes to the Bin, so it's never said to. */
export const DeleteSheet = ({ n, onDelete, onClose }: { n: number; onDelete: () => void; onClose: () => void }) => <Sheet title={n === 1 ? 'Delete this draft?' : `Delete ${n} drafts?`} onClose={onClose} footer={<><Button onClick={onClose}>Keep {n === 1 ? 'it' : 'them'}</Button><Button kind="bad" onClick={onDelete}>Delete {n === 1 ? 'it' : 'them'}</Button></>}><Text>{n === 1 ? 'It goes from all your devices and can’t be brought back.' : 'They go from all your devices and can’t be brought back.'}</Text></Sheet>;
