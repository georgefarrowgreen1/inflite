// The list: one box at a time, for every address or only one. It can be searched, several can be chosen at once, and each
// line can be dealt with where it is: from its own menu, by what comes with the pointer, or by taking it sideways with a finger.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Address, Avatar, Banner, Bar, Button, Check, Empty, Field, Glyph, Hidden, LetterFrom, LetterLines, Line, Mark, Menu, RoundButton, Row, RowEnd, Rows, Sheet, Stack, Swipe, Text, Title, Waiting, say, type MenuItem } from '@inflite/ui';
import { call, failed, online, refresh, useRoute, type CallFailed } from '../../data.ts';
import { BOXES, boxHref, changesOf, claimable, doings, itemOf, laterSaid, nextAfter, plain, settled, suggested, type Box, type Doing, type Key, type Row as Letter } from '../../parts/mail.ts';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { useSettled } from '../../parts/pick.tsx';
import { binDraft, change, draftRows, hold, post } from '../../parts/post.ts';
import { Failed, MissingSources, More, NoMatch, Older } from '../../parts/state.tsx';
import type { Listed } from '../../parts/talk.ts';
import { useWhose } from '../../parts/whose.ts';
import { ago, count } from '../../parts/words.ts';
import { at as place, besideNow, closePane, go, useBeside } from '../../router.ts';
import { DOES, doesIn, KeysSheet, LaterSheet, focusOn, inList, useFromMail, useKeys, useOwn } from './shared.tsx';

interface Asked { box: Box; q?: string; mailbox?: string }
interface Got { rows: Letter[]; next: string | null }
/** One page after another, each asked for where the one before it ends now, so that new mail never leaves a gap. */
function Page({ ask, cursor, left, n, onPage }: { ask: Asked; cursor: string; left: number; n: number; onPage: (n: number, got: Got | null) => void }) {
  const { data } = useRoute('mail.list', { query: { ...ask, cursor } }, { hold: true }); useEffect(() => { onPage(n, data ? { rows: data.threads, next: data.next } : null); }, [data]); useEffect(() => () => onPage(n, null), []);
  return left > 1 && data?.next ? <Page ask={ask} cursor={data.next} left={left - 1} n={n + 1} onPage={onPage} /> : null;
}

/** (a phone has no keys to speak of) */
const keyed = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const hrefTo = (id: string) => `/mail/${encodeURIComponent(id)}`;
export function Letters({ box, at, find }: { box: Box; at?: string; find?: string }) {
  const { now, zone } = useNow(), { route: own, all: addresses, domain, choose } = useOwn(), whose = useWhose(), [q, setQ] = useState(find ?? ''), asked = useSettled(q.trim()), ask: Asked = { box, ...(asked ? { q: asked } : {}), ...(at ? { mailbox: at } : {}) }, key = JSON.stringify(ask);
  const first = useRoute('mail.list', { query: ask }, { hold: true, fresh: 5000 }), [pages, setPages] = useState(0), [got, setGot] = useState<Record<number, Got>>({}), things = useFromMail(), jobs = post.value;
  useEffect(() => { setPages(0); setGot({}); }, [key]);
  const [chosen, setChosen] = useState<Set<string> | null>(null), [sheet, setSheet] = useState<{ on: Letter[]; is: 'acts' | 'later' | 'bin' } | 'keys' | null>(null); useEffect(() => { setChosen(null); }, [box, at]);
  const { rows, next } = useMemo(() => {
    const seen = new Set<string>(), after = Array.from({ length: pages }, (_, i) => got[i + 1]).filter((x) => !!x), drafts = box === 'drafts' && !asked ? draftRows(jobs) : [], gone = new Set(jobs.flatMap((j) => j.do === 'bin' ? [j.id] : j.do === 'send' ? [j.draft.id] : []));
    const all = [...drafts, ...first.data?.threads ?? [], ...after.flatMap((x) => x.rows)].filter((r) => !gone.has(r.id) && !seen.has(r.id) && seen.add(r.id)), last = after.length ? after.at(-1)! : null;
    return { rows: settled(all, box, jobs.flatMap((j) => j.do === 'change' ? [j] : []), now), next: last ? last.next : first.data?.next ?? null };
  }, [first.data, got, pages, jobs, box, asked, now]);
  const ids = rows.map((r) => r.id).join('\n'); useEffect(() => { inList.value = ids ? ids.split('\n') : []; }, [ids]);
  // (nothing to read or write from here. A mailbox that isn't answering is said instead)
  const none = !!own.data && !addresses.length && !first.data?.missing.length, open = place.value.pane?.params.thread, near = besideNow() ? decodeURIComponent(besideNow()!.split('/').at(-1)!) : undefined, some = chosen ? rows.filter((r) => chosen.has(r.id)) : [];

  // (the newest is shown beside the list, still marked as new until it's opened. A draft is only opened to be written)
  const newest = rows.toSorted((a, b) => b.at.localeCompare(a.at))[0]; useBeside(box === 'drafts' ? null : newest ? hrefTo(newest.id) : first.data || first.error || (own.data && !addresses.length) ? null : undefined, (was) => rows.some((r) => hrefTo(r.id) === was), first.stale);

  function does(on: Letter[], what: Doing, later?: { at: string | null; said: string }) {
    if (!on.length) return; if (what === 'later' && !later) return setSheet({ on, is: 'later' }); if (box === 'drafts' && what === 'bin') return setSheet({ on, is: 'bin' }); setSheet(null);
    const body = changesOf(what, box, later?.at), gone = on.map((r) => r.id), stays = what === 'unread' || what === 'read', to = stays ? on[0]!.id : nextAfter(rows.map((r) => r.id), gone, on.at(-1)!.id);
    change(gone, body, { when: later?.said }); setChosen(null); focusOn(to); if (!stays && open && gone.includes(open)) if (to) go(hrefTo(to), { replace: true }); else closePane();
  }
  function bin(on: Letter[]) { setSheet(null); for (const r of on) void binDraft(r.id); setChosen(null); focusOn(nextAfter(rows.map((r) => r.id), on.map((r) => r.id), on.at(-1)!.id)); if (open && on.some((r) => r.id === open)) closePane(); say(on.length === 1 ? 'Draft deleted' : `${on.length} drafts deleted`); }
  const step = (d: 1 | -1): boolean => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('#main .i-ls a[href^="/mail/"]')], i = open ? rows.findIndex((r) => r.id === open) : links.indexOf(document.activeElement as HTMLAnchorElement); if (!rows.length) return false; const to = i < 0 ? 0 : i + d; if (to < 0 || to >= rows.length) return true;
    if (open) go(hrefTo(rows[to]!.id), { replace: true }); else { links[to]?.focus(); links[to]?.scrollIntoView({ block: 'nearest' }); } return true;
  };
  useKeys((k: Key) => {
    if (k === 'next') return step(1); if (k === 'before') return step(-1); if (k === 'new') { if (none) return false; go('/mail/new'); return true; } if (k === 'help') { setSheet('keys'); return true; } if (k === 'choose') { setChosen(chosen ? null : new Set()); return true; }
    if (k === 'search') { document.querySelector<HTMLElement>('#main input[type="search"]')?.focus(); return true; } if (open) return false;
    const line = rows.find((r) => document.activeElement?.getAttribute('href') === hrefTo(r.id)), on = chosen?.size ? some : line ? [line] : []; if (!on.length) return false; const may = doings(on[0]!, box), want: Doing | null = k === 'unread' ? (on[0]!.unread ? 'read' : 'unread') : k === 'archive' || k === 'later' || k === 'bin' || k === 'spam' ? k : null;
    if (!want || !may.includes(want)) return false; does(on, want); return true;
  });

  if (choose && own.data && !addresses.length) return <Claim domain={domain} />;
  const boxes: MenuItem[] = [...(Object.keys(BOXES) as Box[]).map((b): MenuItem => ({ label: BOXES[b].name, href: boxHref(b, at), on: b === box })), ...(addresses.length > 1 ? [{ label: 'Every address', glyph: 'mail' as const, href: boxHref(box), on: !at, aside: true as const }, ...addresses.map((a): MenuItem => ({ label: a.address, glyph: 'mail', href: boxHref(box, a.address), on: a.address === at, aside: true }))] : []), ...(rows.length > 0 && !chosen ? [{ label: 'Choose several', glyph: 'check' as const, onPick: () => setChosen(new Set()) }] : []), ...(keyed() ? [{ label: 'Keys', glyph: 'list' as const, onPick: () => setSheet('keys') }] : [])];
  const unread = first.data?.unread ?? 0, detail = [box === 'inbox' && unread && !at ? `${unread.toLocaleString('en-GB')} unread` : '', at ?? (addresses.length === 1 ? addresses[0]!.address : '')].filter(Boolean).join(' · '), waits = jobs.flatMap((j) => j.do === 'send' && !j.now ? [j.draft] : []);
  return <Stack gap={3}><Title title={BOXES[box].name} detail={detail && <Address>{detail}</Address>} sections={boxes} end={<>{!none && <RoundButton glyph="edit" label="New message" href="/mail/new" kind={place.value.pane || besideNow() ? 'plain' : 'go'} />}<Me /></>} />
    {!online.value ? null : <MissingSources all={first.data?.missing} />}
    {waits.map((d) => <Banner key={d.id} action={<Button onClick={() => { void hold(d); }}>Take it back</Button>}>{`${d.subject.trim() ? `“${plain(d.subject)}”` : 'A message'} is waiting to go. It leaves when this device is online with InFlite open.`}</Banner>)}
    {(!none || rows.length > 0 || !!q) && <Field label="Search mail" hideLabel type="search" placeholder="Search mail" value={q} onInput={setQ} hint={asked && box === 'inbox' ? 'Everywhere but Spam and Bin' : undefined} />}
    {first.data && first.error && first.error.code !== 'offline' && <Older of={first} />}
    {!first.data && !rows.length ? first.error && !first.waiting ? <Failed error={first.error} what="Your mail" onRetry={() => { void first.refresh(); }} /> : <Waiting lines={6} label="Opening your mail" /> : !rows.length ? none && !asked ? <NoMailbox /> : <None box={box} q={asked} onClear={() => setQ('')} />
      : <Rows>{rows.map((r) => <OneRow key={r.id} r={r} who={whose.of(r.address)} face={whose.face(r)} usual={at ?? addresses[0]?.address} box={box} now={now} zone={zone} added={r.found.some((f) => !!itemOf(things, f))} open={r.id === (open ?? near)} chosen={chosen ? chosen.has(r.id) : null} onChoose={(on) => { const s = new Set(chosen); if (on) s.add(r.id); else s.delete(r.id); setChosen(s); }} onDo={(w) => does([r], w)} onMore={() => setSheet({ on: [r], is: 'acts' })} />)}</Rows>}
    <Hidden live>{asked && first.data ? `${count(rows.length, 'message')} found` : ''}</Hidden>
    {pages > 0 && first.data?.next && <Page key={key} ask={ask} cursor={first.data.next} left={pages} n={1} onPage={(n, x) => setGot((g) => { const { [n]: _, ...rest } = g; return x ? { ...rest, [n]: x } : rest; })} />}
    <More next={next} busy={pages > Object.keys(got).length && online.value} onMore={() => setPages((n) => n + 1)} />
    {chosen && <Bar label="What to do with them" says={chosen.size ? `${chosen.size} chosen` : 'Tick what you want'}>{(['archive', 'inbox', 'later', 'bin'] as const).filter((w) => some.length > 0 && doings(some[0]!, box).includes(w)).map((w) => <RoundButton key={w} glyph={DOES[w].glyph} label={doesIn(w, box)} kind="plain" onClick={() => does(some, w)} />)}
      <Menu label="More to do" items={[...(some.length && box !== 'drafts' && box !== 'spam' ? [{ label: 'Mark as read', onPick: () => does(some, 'read') }, { label: 'Mark as unread', onPick: () => does(some, 'unread') }, ...(box === 'sent' ? [] : [{ label: 'Spam', onPick: () => does(some, 'spam') }])] : []), { label: 'Choose all of these', onPick: () => setChosen(new Set(rows.map((r) => r.id))) }]} /><Button kind="plain" onClick={() => setChosen(null)}>Stop choosing</Button></Bar>}
    {sheet === 'keys' ? <KeysSheet onClose={() => setSheet(null)} /> : sheet?.is === 'later' ? <LaterSheet n={sheet.on.length} set={sheet.on.length === 1 ? sheet.on[0]!.later : undefined} onClose={() => setSheet(null)} onPick={(at, said) => does(sheet.on, 'later', { at, said })} />
      : sheet?.is === 'bin' ? <DeleteSheet n={sheet.on.length} onClose={() => setSheet(null)} onDelete={() => bin(sheet.on)} />
      : sheet ? <Sheet title={plain(sheet.on[0]!.subject)} onClose={() => setSheet(null)}><Rows>{doings(sheet.on[0]!, box).map((w) => <Row key={w} lead={<Glyph name={DOES[w].glyph} />} title={doesIn(w, box)} onOpen={() => does(sheet.on, w)} />)}<Row lead={<Glyph name="check" />} title="Choose several" onOpen={() => { setChosen(new Set(sheet.on.map((r) => r.id))); setSheet(null); }} /></Rows></Sheet> : null}</Stack>;
}

function OneRow({ r, who, face, usual, box, now, zone, added, open, chosen, onChoose, onDo, onMore }: { r: Letter; who?: Listed; /** their photo */ face?: string; /** the address nobody needs telling it came to */ usual?: string; box: Box; now: number; zone: string; added: boolean; open: boolean; chosen: boolean | null; onChoose: (on: boolean) => void; onDo: (w: Doing) => void; onMore: () => void }) {
  const from = plain(r.from) || plain(r.address) || 'Unknown sender', subject = plain(r.subject) || 'No subject', may = doings(r, box), quick = may[0]!, when = r.later && box === 'later' ? r.later : r.at, waits = r.later && Date.parse(r.later) > now ? laterSaid(r.later, now, zone) : '', from1 = r.labels.find((l) => l.includes('@') && l.toLowerCase() !== usual?.toLowerCase()), said = plain(r.preview), preview = said.startsWith(subject) ? said.slice(subject.length).replace(/^[\s.:,–-]+/, '') : said;
  const marks = [r.labels.includes('Unverified') && <Mark key="u" glyph="alert" warn>Unverified</Mark>, waits && <Mark key="l" glyph="clock">{`Later, ${waits}`}</Mark>, ...r.found.slice(0, 2).map((f) => <Mark key={f.say} glyph={f.kind === 'bill' ? 'money' : f.kind === 'time' ? 'clock' : 'day'}>{plain(f.say)}</Mark>), added && <Mark key="d" glyph="check">Added to Day</Mark>, r.files > 0 && <Mark key="f" glyph="attach">{count(r.files, 'file')}</Mark>, from1 && <Mark key="a" glyph="mail">{plain(from1)}</Mark>].filter(Boolean);
  // (each of these is in the row's own menu too: what comes with the pointer isn't there for a finger, and neither is there on a narrow screen with a mouse)
  const does = (w: Doing) => doesIn(w, box), aside = (w: Doing | undefined) => w && chosen === null ? { glyph: DOES[w].glyph, label: does(w), onDo: () => onDo(w) } : undefined, first = quick === 'bin' ? undefined : quick;
  const menu = <RoundButton glyph={box === 'drafts' ? 'bin' : 'more'} label={`${box === 'drafts' ? 'Delete' : 'More for'}: ${subject}`} kind="plain" popup="dialog" onClick={() => box === 'drafts' ? onDo('bin') : onMore()} />;
  return <Swipe right={aside(first)} left={aside((['later', 'bin'] as const).find((w) => may.includes(w)))}><Row on={open || chosen === true} href={chosen === null ? hrefTo(r.id) : undefined} onOpen={chosen === null ? undefined : () => onChoose(!chosen)} lead={chosen === null ? <Avatar id={who?.id ?? (r.address || r.id)} src={face} group={who?.kind === 'business'} name={plain(r.from).replace(/^To /, '').replace(/[\u2066-\u2069]/g, '')} /> : <Check label={`Choose ${from}: ${subject}`} on={chosen} onChange={onChoose} />}
    title={<LetterFrom unread={r.unread}>{from}{r.count > 1 ? ` (${r.count})` : ''}<Hidden>{`: ${subject}`}</Hidden></LetterFrom>} detail={<LetterLines subject={subject} preview={preview}>{marks.length > 0 ? marks : undefined}</LetterLines>}
    later={chosen === null && <>{first && <RoundButton glyph={DOES[first].glyph} label={`${does(first)}: ${subject}`} kind="plain" onClick={() => onDo(first)} />}{menu}</>} end={<RowEnd time={box === 'later' && waits ? '' : ago(when, now, zone)} dateTime={when}>{chosen === null && menu}</RowEnd>} /></Swipe>;
}
const None = ({ box, q, onClear }: { box: Box; q: string; onClear: () => void }) => q ? <NoMatch words={q} action={<Button onClick={onClear}>Clear the search</Button>} /> : <Empty title={BOXES[box].none} action={box === 'inbox' ? <Button href="/mail/box/archive">Open Archive</Button> : box === 'drafts' || box === 'sent' ? <Button href="/mail/new">Write a message</Button> : <Button href="/mail">Go to Inbox</Button>}>{BOXES[box].next}</Empty>;
/** Nobody's mail comes here until a mailbox is connected. */
const NoMailbox = () => <Empty title="No mailbox yet" action={<Button kind="go" href="/settings/connections">Connect a mailbox</Button>}>Connect one you have already, and you can read and answer it here.</Empty>;
/** A draft never goes to the Bin, so it's never said to. */
export const DeleteSheet = ({ n, onDelete, onClose }: { n: number; onDelete: () => void; onClose: () => void }) => <Sheet title={n === 1 ? 'Delete this draft?' : `Delete ${n} drafts?`} onClose={onClose} footer={<><Button onClick={onClose}>Keep {n === 1 ? 'it' : 'them'}</Button><Button kind="bad" onClick={onDelete}>Delete {n === 1 ? 'it' : 'them'}</Button></>}><Text>{n === 1 ? 'It goes from all your devices and can’t be brought back.' : 'They go from all your devices and can’t be brought back.'}</Text></Sheet>;

/** The first time: an address of your own, or one you have already. Only while the server says one can be chosen. */
function Claim({ domain }: { domain: string }) {
  const [name, setName] = useState(''), [begun, setBegun] = useState(false), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false), who = useRoute('me.get', {}, { fresh: 60e3 }).data?.name ?? ''; useEffect(() => { if (!begun && who) setName(suggested(who)); }, [who]);
  const get = async () => { const bad = claimable(name); if (bad) return setWrong(bad); setBusy(true); try { const { address } = await call('mail.claim', { body: { name: name.trim().toLowerCase().replace(/@.*$/, '') } }); await refresh((_, s) => s === 'mail'); say(`${address} is yours`); focusOn(null); } catch (e) { setWrong((failed(e) as CallFailed).message); } finally { setBusy(false); } };
  return <Stack gap={5}><Title title="Mail" end={<Me />} /><Stack gap={3}><Text size={5} strong as="h2">Choose your address</Text><Text tone="mut">Mail to it comes here, and nobody else can read it. An address can’t be changed once it’s yours, so choose one you’ll keep.</Text>
    <Field label={domain ? `The part before @${domain}` : 'Your address'} value={name} onInput={(v) => { setName(v); setBegun(true); setWrong(''); }} error={wrong} hint={name.trim() && !wrong && domain ? `You’d be ${name.trim().toLowerCase().replace(/@.*$/, '')}@${domain}` : undefined} autoComplete="off" maxLength={60} onEnter={() => { void get(); }} />
    <Button kind="go" wide disabled={busy || !online.value} onClick={() => { void get(); }}>{busy ? 'Checking' : 'Get this address'}</Button>{!online.value && <Text size={2} tone="mut">Choosing an address needs a connection.</Text>}</Stack>
    <Stack gap={3}><Text size={4} strong as="h2">Or use one you have</Text><Text tone="mut">Connect a mailbox from somewhere else, and read and answer it here.</Text><Button href="/settings/connections" wide>Connect a mailbox</Button></Stack></Stack>;
}
