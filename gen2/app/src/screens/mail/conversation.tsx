// An open conversation: what was said, oldest first, with the older messages folded; what was found in it; and answering
// it in the same place. What people send is only ever shown as words, or in a frame that can't reach the rest of InFlite.
import { room } from '@inflite/ui/more/motion.ts';
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Address, Asks, Banner, Button, Detail, Fold, Glyph, Hidden, Label, Letter, LetterFrame, LetterHead, Line, Menu, PlanCard, RoundButton, Row, Rows, Stack, Text, ToolBar, Waiting, say, wordsAlone, Written, type MenuItem, DeadLinks, LetterFiles, Viewer } from '@inflite/ui';
import { addressOf, call, failed, me, newId, online, refresh, useRoute } from '../../data.ts';
import { hello } from '../../native.ts';
import { AddSheet } from '../../parts/add.tsx';
import { putBack } from '../../parts/acts.tsx';
import { faceOf } from '../../parts/faces.ts';
import { handed } from '../../parts/handed.ts';
import { inApp } from '../../parts/in-app.ts';
import { acts, answer, asked, changesOf, doings, doubt, inBox, itemOf, listingOf, manyIn, nameOf, nextAfter, plain, reopened, said, settled, shortName, toldSaid, type Act, type Box, type Draft, type Found, type Key, type Letter as Message, type Row as Thread, newSaid, siteIn, waryOf, warySaid } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { change, decide, draftHere, drafting as toGo, foundNow, notRight, post, takeBack, under } from '../../parts/post.ts';
import { Failed, Gone, Older } from '../../parts/state.tsx';
import { ago, count, dayAt, dayName, listOf, sizeName, timeAt } from '../../parts/words.ts';
import type { Listed } from '../../parts/talk.ts';
import { useWhose } from '../../parts/whose.ts';
import { OnlyShown, at, closePane, go, useTitle } from '../../router.ts';
import { ChaseSheet, DOES, EraseSheet, LaterSheet, STAYS, callThem, doesIn, inList, lost, useFromMail, useKeys, useOwn } from './shared.tsx';
import { FreeAsk, Guests, type Ask } from './asked.tsx';
import { planSaid } from './plan.tsx';
import { SenderSheet, decidedNow, sameAddress, type About } from './sender.tsx';
import { StopSheet, stillWriting, stopSaid, unopened, worthAsking } from './stop.tsx';
import { Write } from './write.tsx';

/** Which box it was opened from decides what can be done with it. */
const boxNow = (): Box => inBox(listingOf(/^\/mail\/box\/(\w+)/.exec(at.peek().under)?.[1]));
/** Whether there's a list beside what's open. */
const beside = () => room() === 'wide';
const letterId = () => `msg_${newId('key')}`;
/** Saves what's at an address, without leaving the page for it if it can't be. */
export const keep = (href: string, name: string) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); };

export function NewMessage({ query }: { query: Record<string, string> }) {
  // (or begun with something that was shared from another app)
  const [start, bring] = useMemo(() => { const h = handed('letter'); return [asked(letterId(), { ...query, ...(h ? { subject: h.subject ?? '', body: h.body ?? '' } : {}) }), h?.files] as const; }, []); return <Write start={start} bring={bring} title="New message" onClose={closePane} onGone={closePane} />;
}

export function Conversation({ id }: { id: string }) {
  const r = useRoute('mail.thread', { params: { id }, query: { images: '0' } }, { hold: true }), { own } = useOwn(), here = draftHere(id);
  // (a draft goes on being written while its copy here is refreshed by its own saving)
  // (one that's only just been opened, and was here from before, gives way to what another device has made of it since)
  const drafting = useRef<Draft | null>(null), written = useRef(false), only = r.data?.messages.length === 1 ? r.data.messages[0]! : null, had = drafting.current;
  if (!had && here) drafting.current = here; else if (only?.state === 'draft' && (!had || !had.line && !here && !written.current && had.was !== only.at)) drafting.current = reopened(only);
  useTitle(r.data ? plain(r.data.thread.subject) || 'Mail' : null);
  // (an old link to one the first InFlite no longer has: the list is more use than a page with nothing on it. Beside people, it's said where they are)
  const gone = !r.data && !r.waiting && r.error?.code === 'not_found', back = gone && id.startsWith('g1_') && at.value.under.startsWith('/mail'); useEffect(() => { if (back) { lost.value = true; go('/mail', { replace: true }); } }, [back]);
  if (drafting.current) return <Write key={drafting.current.was} start={drafting.current} title="Draft" onWrite={() => { written.current = true; }} onClose={closePane} onGone={closePane} />;
  if (!r.data) return back ? null : r.error && !r.waiting ? gone ? <Gone what="This message" href="/mail" back="Go to Mail" /> : <Failed error={r.error} what="This message" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Opening the message" />;
  return <>{r.error && r.error.code !== 'offline' && <Older of={r} />}<Reading key={id} id={id} thread={r.data.thread} messages={r.data.messages} older={r.data.older} own={own} about={r.data.about ?? null} /></>;
}

/** What's open and how it stands, exactly as this page has it, for the iPhone app's own page for it (../../native/letter.tsx). */
export interface Standing {
  id: string; subject: string; /** where it came, under it all */ from: string; own: string[]; messages: Message[]; open: ReadonlySet<string>; toggle: (m: string) => void; box: Box; first: Act[]; does: (what: Act) => void; menu: MenuItem[]; toolsOf: (m: Message) => MenuItem[]; who: (m: Message) => void;
  last?: Message; many: boolean; begin: (m: Message, how: 'reply' | 'all' | 'forward', over?: Partial<Draft>) => void; /** the one that may ask whether they're free */ asks: Message | null; /** the times suggested in it */ times: string[];
  /** there's something about it that only this page shows: a warning, somebody new, pictures or a page as they were sent, files, a plan that's been put to people, or an answer being written */ only: boolean; all: StandingAll;
}
export const standing = signal<Standing | null>(null);
/** What's asked before it's read: one thing at most. */
interface Strip { says: string; warn?: string; act?: { label: string; does: () => void } }
/** All there is to one besides (an app at 14, which draws every one of them itself). */
export interface StandingAll {
  row: Thread; /** whoever it's mostly from, in a sentence */ them?: string; theirs?: Message; /** it may not be from who it says */ shady: boolean; fresh: boolean; strip: Strip | null; /** their being told if nobody answers */ waits?: { says: string; stop: () => void }; back?: { busy: boolean; more: () => void }; hide: ReadonlySet<string>; showAll: () => void;
  half?: { says: string; on: () => void }; writing: boolean; went?: Ask[]; fine: () => void; letIn: () => void; block: () => void; picture: (m: Message) => void; /** how each is shown */ of: (m: Message) => { known: boolean; plainly: boolean; pictures: boolean; from: string; always?: { label: string; does: () => void } };
}
function Reading({ id, thread: row, messages: latest, older, own, about }: { id: string; thread: Thread; messages: Message[]; older: string | null; own: string[]; about: About | null }) {
  const { now, zone } = useNow(), whose = useWhose(), [before, setBefore] = useState<Message[]>([]), [back, setBack] = useState(older), [busy, setBusy] = useState(false), box = useMemo(boxNow, []), inMail = at.value.under.startsWith('/mail');
  // (letters whose pictures were asked for, as they are with them)
  const [pictured, setPictured] = useState<Map<string, Message>>(new Map()), pages = useRef(new Map<string, string>());
  const messages = [...before, ...latest.filter((m) => m.state !== 'draft' && !before.some((b) => b.id === m.id))].map((m) => { const p = m.images === 'blocked' && pictured.get(m.id); return p ? { ...m, html: p.html, images: p.images } : m; }), last = messages.at(-1), [open, setOpen] = useState<Set<string>>(() => new Set(last ? [last.id] : [])), [all, setAll] = useState(false);
  // (what arrives, or is sent, while it's open is shown)
  const newest = last?.id; useEffect(() => { if (newest) setOpen((s) => s.has(newest) ? s : new Set([...s, newest])); }, [newest]);
  const thread = settled([row], box, under.value.flatMap((j) => j.do === 'change' && !j.body.box && !j.body.later ? [j] : []), now)[0] ?? row;
  // (beside the list it's only been shown: it's read once someone does something with it)
  const shown = useContext(OnlyShown), seen = useRef(false); useEffect(() => { if (!shown && !seen.current && row.unread) { seen.current = true; change([id], { unread: false }, { quiet: true }); } }, [row.unread, shown]);
  const planned = messages.some((m) => m.plan?.ask), went = useRoute('mail.asked', planned ? { query: { thread: id } } : null, { fresh: 30e3 });
  const [writing, setWriting] = useState<{ draft: Draft; how: 'reply' | 'all' | 'forward'; /** beside its list. Anywhere narrower it has the page to itself */ inline: boolean } | null>(null), [sheet, setSheet] = useState<'later' | 'chase' | 'erase' | 'stop' | { from: Message } | null>(null), [words, setWords] = useState<Set<string>>(new Set());
  const half = [...toGo(post.value).flatMap((j) => messages.some((m) => m.id === j.draft.reply) ? [j.draft] : []), ...latest.filter((m) => m.state === 'draft').map(reopened)][0];
  const begin = (m: Message, how: 'reply' | 'all' | 'forward', over: Partial<Draft> = {}) => setWriting({ draft: { ...answer(letterId(), m, how, plain(row.subject), own), ...over }, how, inline: beside() }), many = !!last && manyIn(last, own);

  /** Does it, and goes on to what's next. */
  function does(what: Act, when?: { at: string | null; said: string }) {
    if ((what === 'later' || what === 'chase') && !when) return setSheet(what); setSheet(null); const body = changesOf(what, box, when?.at), next = inMail && what !== 'unread' ? nextAfter(inList.peek(), [id], id) : null;
    change([id], body, { when: when?.said }); if (what !== 'unread' && STAYS.has(what)) return; if (next) go(`/mail/${encodeURIComponent(next)}`, { replace: true }); else closePane();
  }
  const may = acts(thread, box, last?.state === 'sent'), first: Act[] = doings(thread, box).filter((w) => w !== 'read' && w !== 'unread' && w !== 'spam');
  useKeys((k: Key) => {
    if (writing || shown) return false; if ((k === 'reply' || k === 'forward' || k === 'all') && last) { begin(last, k === 'all' && !many ? 'reply' : k); return true; }
    const w: Act | null = k === 'archive' || k === 'later' || k === 'bin' || k === 'spam' || k === 'unread' ? k : k === 'flag' ? thread.flag ? 'unflag' : 'flag' : null; if (!w || !may.includes(w)) return false; does(w); return true;
  });
  const earlier = async () => { if (!back || busy) return; setBusy(true); try { const x = await call('mail.thread', { params: { id }, query: { older: back, images: '0' } }); for (const m of x.messages) pages.current.set(m.id, back); setBefore((b) => [...x.messages, ...b]); setBack(x.older); setAll(true); } catch (e) { say(failed(e).message); } finally { setBusy(false); } };
  /** This letter's pictures, and those of the others here that are as surely from the same sender: nobody else hears it's been opened. */
  const picture = async (of: Message) => {
    const page = pages.current.get(of.id), its = (m: Message) => m.id === of.id || sameAddress(m.from.address, of.from.address) && m.proved === of.proved && !m.unproved === !of.unproved;
    try { const x = await call('mail.thread', { params: { id }, query: { ...(page ? { older: page } : {}), images: '1' } }); setPictured((was) => new Map([...was, ...x.messages.filter(its).map((m) => [m.id, m] as const)])); } catch (e) { say(failed(e).message); }
  };
  // (a long conversation shows how it began and its last few; the rest are one press away)
  const shut = messages.filter((m) => !open.has(m.id)), hide = !all && shut.length > 4 ? new Set(shut.slice(1, -2).map((m) => m.id)) : new Set<string>(), theirs = messages.findLast((m) => m.state === 'received'), isIn = (address: string) => !!decidedNow({}, address).known, shady = theirs && !isIn(theirs.from.address) ? waryOf(theirs) : null, fresh = !!theirs && !shady && last === theirs && !!theirs.stranger && !isIn(theirs.from.address) && !whose.of(theirs.from.address), warn = last && !shady && doubt(thread, theirs ?? last), toggle = (m: string) => setOpen((s) => { const n = new Set(s); if (!n.delete(m)) n.add(m); return n; });
  // (whoever it's mostly from: what's been decided about them, what they're called, and what's worth asking about their letters)
  const whole = (m: Message) => !!row.news || whose.of(m.from.address)?.kind === 'business', theirsToo = (m: Message) => about && sameAddress(about.address, m.from.address) ? about : undefined, decided = about ? decidedNow({}, about.address) : null, them = theirs && callThem(theirs.from, whole(theirs));
  // (pictures from now on are only those of what's proved to be from them: once it's chosen, InFlite sends those, and no others)
  const provable = (m: Message) => !!theirsToo(m)?.sure && m.proved !== false, coming = (m: Message) => provable(m) && !!decidedNow({}, m.from.address).pictures;
  // (one strip at most, and the first that applies: who it's really from, whether they've gone on writing when asked not to, its pictures, then whether to ask them to stop)
  const stop = about?.stop, writes = !!stop && stillWriting(stop), known = useRoute('mail.known', writes ? { query: { decided: '1' } } : null, { fresh: 60e3 }), off = decided?.unwanted ?? (writes && (known.waiting || !!known.data?.people.some((x) => sameAddress(x.address, about.address) && x.unwanted))), spam = () => decide({ address: about!.address, unwanted: true }, `Mail from ${them} goes to Spam from now on`), pictures = !!theirs && theirs.images === 'blocked' && !words.has(theirs.id) && online.value && !!theirs.html && wordsAlone(theirs.html) === null;
  const strip: Strip | null = shady ? null : warn ? { says: warn, warn } : !stop || off || box === 'spam' || box === 'bin' ? null : writes ? { says: stopSaid(stop), act: { label: 'Send to Spam', does: spam } }
    : !pictures && !pictured.size && !(decided?.pictures ?? about.pictures) && stop.state === 'can' && row.news && about.opened && worthAsking(about.opened) ? { says: unopened(about.opened), act: { label: 'Unsubscribe', does: () => setSheet('stop') } } : null, asks = strip && <Asks warn={!!strip.warn} actions={strip.act && <Button onClick={strip.act.does}>{strip.act.label}</Button>}>{strip.says}</Asks>;
  const toolsOf = (m: Message): MenuItem[] => [{ label: 'Reply to this', glyph: 'reply', onPick: () => begin(m, 'reply') }, ...(manyIn(m, own) ? [{ label: 'Reply to all', glyph: 'people' as const, onPick: () => begin(m, 'all') }] : []), { label: 'Forward this', glyph: 'forward', onPick: () => begin(m, 'forward') }, ...(m.html && !(waryOf(m) && !isIn(m.from.address)) && wordsAlone(m.html) === null ? [{ label: words.has(m.id) ? 'Show as it was sent' : 'Show as plain words', glyph: 'note' as const, onPick: () => setWords((s) => { const n = new Set(s); if (!n.delete(m.id)) n.add(m.id); return n; }) }] : []), ...(m.state === 'received' ? [{ label: `Mail from ${callThem(m.from, whole(m))}`, glyph: 'people' as const, onPick: () => setSheet({ from: m }) }] : []), ...(m.images === 'blocked' && !coming(m) && m.html && online.value ? [{ label: 'Show pictures', glyph: 'image' as const, onPick: () => { void picture(m); } }] : []), ...(m.original && online.value ? [{ label: 'Save the original', glyph: 'file' as const, onPick: () => keep(addressOf('mail.original', { params: { id: m.id } }), `${plain(row.subject) || 'Message'}.eml`) }] : [])];
  const menu: MenuItem[] = [...may.filter((w) => !first.includes(w)).map((w): MenuItem => ({ label: doesIn(w, box), glyph: DOES[w].glyph, onPick: () => does(w) })), ...(theirs ? [{ label: `Mail from ${them}`, glyph: 'people' as const, onPick: () => setSheet({ from: theirs }) }] : []), /* (the app has no way to print) */ ...(inApp() ? [] : [{ label: 'Print', glyph: 'print' as const, onPick: () => { setTimeout(() => print(), 50); } }]), ...(box === 'bin' || box === 'spam' ? [{ label: 'Delete for good', glyph: 'bin' as const, onPick: () => setSheet('erase') }] : [])], from = `${row.labels.find((l) => l.includes('@')) ? `In ${plain(row.labels.find((l) => l.includes('@'))!)}. ` : 'From your mail. '}Private to you.`;
  const fine = () => { decide({ address: theirs!.from.address, known: true }, `Mail from ${plain(theirs!.from.address)} is let in`); if (box === 'spam') does('inbox'); }, letIn = () => { decide({ address: theirs!.from.address, known: true }, `${them} is let in`); }, always = (m: Message) => provable(m) ? { label: `Always from ${callThem(m.from, whole(m))}`, does: () => { decide({ address: m.from.address, pictures: true }, `Pictures from ${callThem(m.from, whole(m))} always show`); } } : undefined, waits = thread.waits && Date.parse(thread.waits) > now ? { says: `You’ll be told ${toldSaid(thread.waits, now, zone)} if nobody answers.`, stop: () => does('chase', { at: null, said: '' }) } : undefined, carry = half && { says: `You’ve begun ${half.quote === 'forward' ? 'forwarding this' : 'an answer'} and haven’t sent it.`, on: () => setWriting({ draft: half, how: half.quote === 'forward' ? 'forward' : 'reply', inline: beside() }) };
  const free = !writing && !half && !row.news && !shady && last && last === theirs && online.value ? last : null, found = foundNow(thread), tells = (hello.value?.can.native ?? 0) >= 4;
  useEffect(() => {
    if (!tells) return; const strange = (m: Message) => m.state === 'received' && !isIn(m.from.address) && (!!waryOf(m) || !!m.stranger && !whose.of(m.from.address)), apart = (m: Message) => m.state !== 'received' && m.state !== 'sent' || strange(m) || m.files.length > 0 || !!m.plan || !!m.html && !words.has(m.id) && wordsAlone(m.html) === null;
    standing.value = { id, subject: plain(row.subject) || 'No subject', from, own, messages, open, toggle, box, first, does, menu, toolsOf, who: (m) => setSheet({ from: m }), ...(last ? { last } : {}), many, begin, asks: free, times: found.filter((f) => f.kind === 'time').map((f) => f.say),
      only: !!(shady || warn || asks || fresh || half || writing || back || hide.size || !last || box === 'spam' || box === 'bin') || !!thread.waits && Date.parse(thread.waits) > now || found.some((f) => f.kind !== 'time') || messages.some(apart),
      all: { row: thread, ...(them ? { them } : {}), ...(theirs ? { theirs } : {}), shady: !!shady, fresh: fresh && box === 'inbox', strip, ...(waits ? { waits } : {}), ...(back ? { back: { busy, more: () => { void earlier(); } } } : {}), hide, showAll: () => setAll(true), ...(carry ? { half: carry } : {}), writing: !!writing, ...(went.data ? { went: went.data.asks } : {}), fine, letIn, block: () => does('spam'), picture: (m) => { void picture(m); },
        of: (m) => ({ known: isIn(m.from.address), plainly: words.has(m.id) || !m.html, pictures: coming(m), from: callThem(m.from, whole(m)), ...(always(m) ? { always: always(m)! } : {}) }) } };
  }); useEffect(() => () => { standing.value = null; }, []);
  const lines: ComponentChildren[] = []; let told = false;
  for (const m of messages) {
    if (hide.has(m.id)) { if (!told) { told = true; lines.push(<Line key="more"><Button kind="plain" glyph="down" onClick={() => setAll(true)}>{`Show ${count(hide.size, 'more message')}`}</Button></Line>); } continue; }
    const tools = toolsOf(m);
    lines.push(<OneMessage key={m.id} m={m} known={isIn(m.from.address)} who={whose.of(m.from.address)} face={m.state !== 'received' ? faceOf(me.value?.account) : whose.face({ id: m.id, address: m.from.address, labels: m.unproved ? ['Unverified'] : [] })} own={own} open={open.has(m.id)} only={messages.length === 1} plainly={words.has(m.id) || !m.html} tools={m.state === 'sending' ? [] : tools} now={now} zone={zone} images={coming(m)} went={went.data?.asks.filter((a) => a.message === m.id)} asks={m === theirs ? asks : null} always={always(m)?.label} onAlways={() => always(m)?.does()} onImages={() => { void picture(m); }} onToggle={() => toggle(m.id)} onWho={() => setSheet({ from: m })} />);
  }
  const over = writing && messages.find((m) => m.id === writing.draft.reply), page = writing && <Write key={writing.draft.id} start={writing.draft} title={writing.how === 'forward' ? 'Forward' : 'Reply'} inline={writing.inline} under={over ? { whose: over.state === 'received' ? `${callThem(over.from, whole(over))}’s` : 'your', text: said(over.text).words } : undefined} onClose={() => setWriting(null)} onGone={() => setWriting(null)} />;
  if (writing && !writing.inline) return page;
  return <Detail title={plain(row.subject) || 'No subject'} from={from}>
    <ToolBar label="This conversation">{first.map((w) => <RoundButton key={w} glyph={DOES[w].glyph} label={doesIn(w, box)} kind="plain" onClick={() => does(w)} />)}
      <Menu label="More" items={menu} /></ToolBar>
    {waits && <Banner action={<Button onClick={waits.stop}>Don’t</Button>}>{waits.says}</Banner>}
    <FoundHere row={thread} from={them ?? 'them'} />
    {back && <Line><Button kind="plain" disabled={busy || !online.value} onClick={() => { void earlier(); }}>{busy ? 'Loading' : 'Show older messages'}</Button></Line>}
    {warn && theirs && !open.has(theirs.id) && <Asks warn>{warn}</Asks>}
    <Stack gap={4}>{lines}</Stack>
    {carry && !writing && <Banner action={<Button onClick={carry.on}>Carry on</Button>}>{carry.says}</Banner>}
    {free && <FreeAsk key={free.id} of={free} begin={(o) => begin(free, 'reply', o)} />}
    {writing ? page
      : shady && theirs ? <Line>{box !== 'spam' && <Button onClick={() => does('spam')}>Move to Spam</Button>}<Button kind="plain" onClick={fine}>It’s fine</Button></Line>
      : fresh && theirs && box === 'inbox' ? <Line><Button kind="go" glyph="reply" onClick={() => begin(theirs, 'reply')}>Reply</Button>{many && <Button glyph="people" onClick={() => begin(theirs, 'all')}>Reply to all</Button>}<Button onClick={letIn}>Let in</Button><Button onClick={() => does('spam')}>Block</Button></Line>
      : last && last.state !== 'sending' && <Line><Button kind="go" glyph="reply" onClick={() => begin(last, 'reply')}>Reply</Button>{many && <Button glyph="people" onClick={() => begin(last, 'all')}>Reply to all</Button>}<Button glyph="forward" onClick={() => begin(last, 'forward')}>Forward</Button></Line>}
    {sheet === 'later' ? <LaterSheet n={1} set={row.later} onClose={() => setSheet(null)} onPick={(when, saidAs) => does('later', { at: when, said: saidAs })} /> : sheet === 'chase' ? <ChaseSheet set={thread.waits} onClose={() => setSheet(null)} onPick={(when, saidAs) => does('chase', { at: when, said: saidAs })} />
      : sheet === 'erase' ? <EraseSheet ids={[id]} onDone={closePane} onClose={() => setSheet(null)} /> : sheet === 'stop' ? about?.stop && <StopSheet thread={id} address={about.address} name={nameOf(about)} stop={about.stop} came={theirs?.came} onClose={() => setSheet(null)} />
      : sheet && <SenderSheet address={sheet.from.from.address} name={nameOf(sheet.from.from)} about={theirsToo(sheet.from)} thread={id} came={sheet.from.came} proved={sheet.from.proved} older={!about && id.startsWith('g1_')} onClose={() => setSheet(null)} />}</Detail>;
}

const SEEN = /^image\/(png|jpe?g|gif|webp|avif|bmp)$/, OPENS = /^(audio\/|video\/|application\/pdf$)/, KINDS: [RegExp, string][] = [[/\.pdf$/i, 'PDF'], [/\.(docx?|docm|odt|rtf|pages)$/i, 'Document'], [/\.(xlsx?|xlsm|ods|csv|numbers)$/i, 'Spreadsheet'], [/\.(pptx?|pptm|odp|key)$/i, 'Slides'], [/\.(zip|7z|rar|gz|tar)$/i, 'Zip']];
/** What's attached. Pictures open here and the rest in a page of their own, by a press and never by themselves. What runs, or isn't what it says, doesn't open. */
export interface AFile { id: string; name: string; note: string; glyph: 'alert' | 'lock' | 'file' | 'image'; bad?: true; href?: string; save?: string; src?: string; seen?: { id: string; src: string; kind: 'picture'; name: string; detail: string }; keep?: { href: string; name: string } }
export function filesOf(files: Message['files'], from: string): AFile[] {
  return files.map((f): AFile => {
    const name = plain(f.name) || 'File', href = addressOf('mail.file', { params: { id: f.id } }), size = sizeName(f.size), kind = KINDS.find(([is]) => is.test(f.name))?.[1], what = kind ? `${kind}, ${size}` : size, ends = /\.(\w{2,4})$/.exec(name)?.[1]?.toUpperCase(), its = { id: f.id, name };
    if (f.what === 'program') return { ...its, note: 'A program, so it won’t open', glyph: 'alert', bad: true }; if (f.what === 'unlike') return { ...its, note: `Not ${ends ? `a real ${ends}` : 'what it says'}, so it won’t open`, glyph: 'alert', bad: true };
    if (f.what === 'locked') return { ...its, note: `Locked. Ask ${from} for the password`, glyph: 'lock', href, save: f.name }; if (f.what === 'macro') return { ...its, note: 'Its program is left out', glyph: 'file', href, save: f.name.replace(/(\.\w{3})m$/i, '$1x') }; if (f.what === 'page') return { ...its, note: 'A web page. Don’t sign in on it', glyph: 'file', href, save: f.name };
    const keep = { href, name: f.name }; if (SEEN.test(f.mime)) return { ...its, note: what, glyph: 'image', src: f.size < 8_000_000 ? href : undefined, seen: { id: f.id, src: href, kind: 'picture', name, detail: size }, keep }; return OPENS.test(f.mime) ? { ...its, note: what, glyph: 'file', href, keep } : { ...its, note: what, glyph: 'file', href, save: f.name };
  });
}
function Files({ files, from }: { files: Message['files']; /** who sent them, in a sentence */ from: string }) {
  const [at, setAt] = useState<number | null>(null), all = filesOf(files, from), seen = all.flatMap((f) => f.seen ?? []);
  return <div><Label>{count(files.length, 'file')}</Label><LetterFiles files={all.map(({ seen: pic, ...f }) => ({ ...f, ...(pic ? { src: online.value ? f.src : undefined, onOpen: () => setAt(seen.indexOf(pic)) } : {}) }))} />{at !== null && seen[at] && <Viewer items={seen} at={at} onAt={setAt} onClose={() => setAt(null)} />}</div>;
}
/** Who it was to, as briefly as it can be said. */
export function toSaid(m: Pick<Message, 'to' | 'cc'>, own: string[]): string {
  const you = (w: { name: string; address: string }) => own.some((a) => a.toLowerCase() === w.address.toLowerCase()) ? 'you' : shortName(w), to = [...m.to, ...m.cc]; return to.length ? `To ${listOf([...new Set(to.slice(0, 3).map(you)), ...(to.length > 3 ? [`${to.length - 3} more`] : [])])}` : '';
}
/** Its words with no address in them, where it may not be from who it says. */
export const linkless = (text: string): string => said(text).words.replace(/\bhttps?:\/\/[^\s<>"“”)]+/gi, '').replace(/\(\s*\)/g, '').trim() || 'There are no words in this message.';
/** Everyone's whole address, and when. */
export function detailsSaid(m: Message, zone: string, today: string): string {
  const each = (all: { name: string; address: string }[]) => all.map((w) => plain(w.name) ? `${plain(w.name)} <${plain(w.address)}>` : plain(w.address)).join(', '), to = [...m.to, ...m.cc];
  return [`From ${each([m.from])}`, m.to.length ? `To ${each(m.to)}` : '', m.cc.length ? `Cc ${each(m.cc)}` : '', m.bcc?.length ? `Bcc ${each(m.bcc)}` : '', m.came && !to.some((w) => sameAddress(w.address, m.came!)) ? `It came to ${plain(m.came)}` : '', `${dayName(dayAt(zone, m.at), today)}, ${timeAt(zone, m.at)}`].filter(Boolean).join('. ');
}
/** An address in it is written to from here. */
const Words = ({ text, quiet }: { text: string; quiet?: boolean }) => <Written quiet={quiet} mailTo={(a) => `/mail/new?to=${encodeURIComponent(a)}`}>{text}</Written>;
function OneMessage({ m, known, went, who, face, own, open, only, plainly, tools, now, zone, images, asks, always, onAlways, onImages, onToggle, onWho }: { m: Message; /** let in since, by a press that's still on its way */ known: boolean; /** whoever was asked by it */ went?: Ask[]; /** what's asked before it's read, when it's something other than its pictures: only one thing ever is */ asks: ComponentChildren; /** the button for their pictures from now on, when they can be sure who it's from */ always?: string; onAlways: () => void; onWho: () => void; who?: Listed; /** their photo */ face?: string; own: string[]; open: boolean; only: boolean; plainly: boolean; tools: MenuItem[]; now: number; zone: string; images: boolean; onImages: () => void; onToggle: () => void }) {
  const mine = m.state !== 'received' || (!!m.proved && own.some((a) => a.toLowerCase() === m.from.address.toLowerCase())), wary = mine || known ? null : waryOf(m), fresh = !mine && !known && !who && !wary && !!m.stranger, name = mine ? 'You' : wary && wary.is !== 'unproved' ? siteIn(m.from.address) : nameOf(m.from), [quoted, setQuoted] = useState(false), [full, setFull] = useState(false), today = dayAt(zone, now);
  const line = toSaid(m, own);
  // (plain typing is in this screen's own colours, even when it was sent as a page. A page is on white, as whoever made it saw it)
  const alone = useMemo(() => m.html ? wordsAlone(m.html) : null, [m.html]), asWords = plainly || !!alone || !!wary, body = said(alone || m.text), address = mine ? '' : plain(m.from.address) === name ? '' : plain(m.from.address), text = wary ? <Stack gap={3}><Written>{linkless(m.text)}</Written>{!!wary.links?.length && <DeadLinks links={wary.links.map((l) => ({ says: plain(l.says), to: plain(l.to) }))} />}</Stack> : <Stack gap={3}><Words text={body.words || 'There are no words in this message.'} />{body.quoted && <Fold label={quoted ? 'Hide what it answers' : 'Show what it answers'} open={quoted} onToggle={setQuoted}><Words quiet text={body.quoted.replace(/^> ?/gm, '')} /></Fold>}</Stack>;
  const [due, setDue] = useState(() => !!m.leaves && Date.parse(m.leaves) > Date.now()); useEffect(() => { const left = m.leaves ? Date.parse(m.leaves) - Date.now() : 0; setDue(left > 0); if (left <= 0) return; const t = setTimeout(() => setDue(false), left); return () => clearTimeout(t); }, [m.leaves]);
  return <Letter><LetterHead mark={wary ? 'not' : fresh ? 'new' : undefined} note={wary ? warySaid(wary) : fresh ? newSaid(m) : undefined} id={who?.id ?? (m.from.address || m.id)} src={face} group={who?.kind === 'business'} you={mine} name={name} face={mine ? me.value?.name || name : name} address={open ? address : undefined} to={open ? line : body.words.slice(0, 120).replace(/\s+/g, ' ')} time={ago(m.at, now, zone)} dateTime={m.at} open={open} onToggle={only ? undefined : onToggle} onWho={mine ? undefined : onWho} end={open && tools.length > 0 ? <Menu label={`More for the message from ${name}`} items={[...tools, { label: full ? 'Hide the details' : 'Show the details', glyph: 'list', onPick: () => setFull(!full) }]} /> : undefined} />
    {open && <>
      {asks}
      {full && <Text size={2} tone="mut"><Address>{detailsSaid(m, zone, today)}</Address></Text>}
      {m.replyTo && !mine && <Text size={2} tone="mut"><Address>{`An answer goes to ${plain(m.replyTo)}, not to the address it came from.`}</Address></Text>}
      {m.state === 'failed' && <Banner tone="bad" action={<Button onClick={() => { void takeBack(m.id); }}>Open it</Button>}>{`This wasn’t sent. ${m.problem ?? 'Try again.'}`}</Banner>}
      {m.state === 'sending' && <Banner action={due ? <Button onClick={() => { void takeBack(m.id); }}>Take it back</Button> : undefined}>{due ? 'It goes in a few seconds.' : m.problem ?? 'It’s on its way.'}</Banner>}
      {!asks && !asWords && m.images === 'blocked' && !images && online.value && <Asks actions={<><Button onClick={onImages}>Show pictures</Button>{always && <Button kind="plain" onClick={onAlways}>{always}</Button>}</>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Asks>}
      {asWords ? text : !online.value ? <Stack gap={2}><Text size={2} tone="mut">These are its words. It’s shown as it was sent when you’re online.</Text>{text}</Stack> : <LetterFrame html={m.html!} images={images || m.images === 'shown'} label={`Message from ${name}`}><Stack gap={2}><Text size={2} tone="mut">It couldn’t be shown as it was sent, so these are its words.</Text>{text}</Stack></LetterFrame>}
      {m.plan && !wary && <PlanCard {...planSaid(m.plan, today)} />}{went?.map((a) => <Guests key={a.id} of={a} />)}
      {m.files.length > 0 && <Files files={m.files} from={mine ? 'whoever made it' : wary ? 'whoever sent it' : callThem(m.from, who?.kind === 'business')} />}</>}</Letter>;
}

export const LOOKED: Record<Found['kind'], string> = { bill: 'bills', parcel: 'parcels', booking: 'bookings', time: 'times' };
/** What InFlite read in it, what became of it, and the way back. */
function FoundHere({ row, from }: { row: Thread; /** who it's from, in a sentence */ from: string }) {
  const found = foundNow(row), things = useFromMail(found.length > 0), [out, setOut] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false), [adding, setAdding] = useState<string | null>(null), { today } = useNow(); if (!found.length) return null;
  const undo = async (id: string, journal: string) => { if (busy) return; setBusy(true); if (await putBack(journal)) { setOut((s) => new Set([...s, id])); void refresh((_, s) => s === 'core'); } setBusy(false); };
  return <div><Hidden><h3>Found in this message</h3></Hidden><Rows>{found.map((f) => {
    const item = itemOf(things, f), gone = item && out.has(item.id), b = item?.because, title = plain(f.say), glyph = f.kind === 'bill' ? 'money' : f.kind === 'parcel' ? 'library' : f.kind === 'time' ? 'clock' : 'day', time = /\b(\d{1,2}:\d\d)\b/.exec(f.say)?.[1];
    if (f.kind === 'time') return <Row key={f.say} wrap lead={<Glyph name="clock" />} title={title} detail="A time suggested in this message" end={<Button onClick={() => setAdding(time?.padStart(5, '0') ?? '')}>Add to your calendar</Button>} />;
    return <Row key={f.say} wrap lead={<Glyph name={glyph} />} title={title} href={item && !gone ? `/item/${encodeURIComponent(item.id)}` : undefined} detail={gone ? 'Taken out of your calendar' : item ? 'Added to your calendar from this message' : 'Found in this message'} end={<>{item && !gone && b?.undo && b.journal && <Button disabled={busy} label={`Undo: ${title}`} onClick={() => { void undo(item.id, b.journal!); }}>Undo</Button>}{f.ref && <Menu label={`More for ${title}`} items={[{ label: 'This isn’t right', glyph: 'close', onPick: () => notRight(row.id, f.ref!, `InFlite won’t look for ${LOOKED[f.kind]} from ${from} again`) }]} />}</>} />;
  })}</Rows>{adding !== null && <AddSheet kind="event" over={{ title: plain(row.subject).replace(/^(?:re|fwd?):\s*/i, ''), day: today, from: adding }} onClose={() => setAdding(null)} onDone={() => {}} />}</div>;
}
