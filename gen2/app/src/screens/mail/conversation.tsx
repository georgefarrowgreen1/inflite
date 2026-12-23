// An open conversation: what was said, oldest first, with the older messages folded; what was found in it; and answering
// it in the same place. What people send is only ever shown as words, or in a frame that can't reach the rest of InFlite.
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Address, Banner, Button, Detail, Fold, Glyph, Hidden, Label, Letter, LetterFrame, LetterHead, Line, Menu, Out, RoundButton, Row, Rows, Stack, Text, ToolBar, Waiting, say, wordsAlone, Written, type MenuItem } from '@inflite/ui';
import { addressOf, call, failed, me, newId, online, refresh, useRoute } from '../../data.ts';
import { AddSheet } from '../../parts/add.tsx';
import { putBack } from '../../parts/acts.tsx';
import { faceOf } from '../../parts/faces.ts';
import { answer, asked, changesOf, doings, doubt, itemOf, manyIn, nameOf, nextAfter, plain, reopened, said, settled, shortName, type Box, type Doing, type Draft, type Key, type Letter as Message, type Row as Thread } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { change, draftHere, post, takeBack } from '../../parts/post.ts';
import { Failed, Gone, Older } from '../../parts/state.tsx';
import { ago, count, dayAt, dayName, listOf, sizeName, timeAt } from '../../parts/words.ts';
import type { Listed } from '../../parts/talk.ts';
import { useWhose } from '../../parts/whose.ts';
import { OnlyShown, at, closePane, go, useTitle } from '../../router.ts';
import { DOES, doesIn, LaterSheet, inList, useFromMail, useKeys, useOwn } from './shared.tsx';
import { Write } from './write.tsx';

/** Which box it was opened from decides what can be done with it. */
const boxNow = (): Box => { const m = /^\/mail\/box\/(\w+)/.exec(at.peek().under); return (m?.[1] ?? 'inbox') as Box; };
const letterId = () => `msg_${newId('key')}`;

export function NewMessage({ query }: { query: Record<string, string> }) {
  const start = useMemo(() => asked(letterId(), query), []); return <Write start={start} title="New message" onClose={closePane} onGone={closePane} />;
}

export function Conversation({ id }: { id: string }) {
  const [images, setImages] = useState(false), r = useRoute('mail.thread', { params: { id }, query: { images: images ? '1' : '0' } }, { hold: true }), { own } = useOwn(), here = draftHere(id);
  // (a draft goes on being written while its copy here is refreshed by its own saving)
  const drafting = useRef<Draft | null>(null); if (!drafting.current) { const only = r.data?.messages.length === 1 ? r.data.messages[0]! : null; if (here) drafting.current = here; else if (only?.state === 'draft') drafting.current = reopened(only); }
  useTitle(r.data ? plain(r.data.thread.subject) || 'Mail' : null);
  if (drafting.current) return <Write start={drafting.current} title="Draft" onClose={closePane} onGone={closePane} />;
  if (!r.data) return r.error && !r.waiting ? r.error.code === 'not_found' ? <Gone what="This message" href="/mail" back="Go to Mail" /> : <Failed error={r.error} what="This message" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={4} label="Opening the message" />;
  return <>{r.error && r.error.code !== 'offline' && <Older of={r} />}<Reading key={id} id={id} thread={r.data.thread} messages={r.data.messages} older={r.data.older} own={own} images={images} onImages={() => setImages(true)} /></>;
}

function Reading({ id, thread: row, messages: latest, older, own, images, onImages }: { id: string; thread: Thread; messages: Message[]; older: string | null; own: string[]; images: boolean; onImages: () => void }) {
  const { now, zone } = useNow(), whose = useWhose(), [before, setBefore] = useState<Message[]>([]), [back, setBack] = useState(older), [busy, setBusy] = useState(false), box = useMemo(boxNow, []), inMail = at.value.under.startsWith('/mail');
  const messages = [...before, ...latest.filter((m) => m.state !== 'draft' && !before.some((b) => b.id === m.id))], last = messages.at(-1), [open, setOpen] = useState<Set<string>>(() => new Set(last ? [last.id] : [])), [all, setAll] = useState(false);
  // (what arrives, or is sent, while it's open is shown)
  const newest = last?.id; useEffect(() => { if (newest) setOpen((s) => s.has(newest) ? s : new Set([...s, newest])); }, [newest]);
  const thread = settled([row], box, post.value.flatMap((j) => j.do === 'change' && j.body.unread !== undefined && !j.body.box && !j.body.later ? [j] : []), now)[0] ?? row;
  // (beside the list it's only been shown: it's read once someone does something with it)
  const shown = useContext(OnlyShown), seen = useRef(false); useEffect(() => { if (!shown && !seen.current && row.unread) { seen.current = true; change([id], { unread: false }, { quiet: true }); } }, [row.unread, shown]);
  const [writing, setWriting] = useState<{ draft: Draft; how: 'reply' | 'all' | 'forward' } | null>(null), [later, setLater] = useState(false), [words, setWords] = useState<Set<string>>(new Set());
  const half = [...post.value.flatMap((j) => j.do === 'draft' && messages.some((m) => m.id === j.draft.reply) ? [j.draft] : []), ...latest.filter((m) => m.state === 'draft').map(reopened)][0];
  const begin = (m: Message, how: 'reply' | 'all' | 'forward') => setWriting({ draft: answer(letterId(), m, how, plain(row.subject), own), how }), many = !!last && manyIn(last, own);

  /** Does it, and goes on to what's next. */
  function does(what: Doing, when?: { at: string | null; said: string }) {
    if (what === 'later' && !when) return setLater(true); setLater(false); const body = changesOf(what, box, when?.at), next = inMail && what !== 'unread' ? nextAfter(inList.peek(), [id], id) : null;
    change([id], body, { when: when?.said }); if (what === 'read') return; if (next) go(`/mail/${encodeURIComponent(next)}`, { replace: true }); else closePane();
  }
  const may = doings(thread, box), first: Doing[] = may.filter((w) => w !== 'read' && w !== 'unread' && w !== 'spam');
  useKeys((k: Key) => {
    if (writing || shown) return false; if ((k === 'reply' || k === 'forward' || k === 'all') && last) { begin(last, k === 'all' && !many ? 'reply' : k); return true; }
    const w: Doing | null = k === 'archive' || k === 'later' || k === 'bin' || k === 'spam' ? k : k === 'unread' ? 'unread' : null; if (!w || !may.includes(w)) return false; does(w); return true;
  });
  const earlier = async () => { if (!back || busy) return; setBusy(true); try { const x = await call('mail.thread', { params: { id }, query: { older: back, images: images ? '1' : '0' } }); setBefore((b) => [...x.messages, ...b]); setBack(x.older); setAll(true); } catch (e) { say(failed(e).message); } finally { setBusy(false); } };
  // (a long conversation shows how it began and its last few; the rest are one press away)
  const shut = messages.filter((m) => !open.has(m.id)), hide = !all && shut.length > 4 ? new Set(shut.slice(1, -2).map((m) => m.id)) : new Set<string>(), warn = last && doubt(thread, messages.findLast((m) => m.state === 'received') ?? last), toggle = (m: string) => setOpen((s) => { const n = new Set(s); if (!n.delete(m)) n.add(m); return n; });
  const lines: ComponentChildren[] = []; let told = false;
  for (const m of messages) {
    if (hide.has(m.id)) { if (!told) { told = true; lines.push(<Line key="more"><Button kind="plain" glyph="down" onClick={() => setAll(true)}>{`Show ${count(hide.size, 'more message')}`}</Button></Line>); } continue; }
    const tools: MenuItem[] = [{ label: 'Reply to this', glyph: 'reply', onPick: () => begin(m, 'reply') }, ...(manyIn(m, own) ? [{ label: 'Reply to all', glyph: 'people' as const, onPick: () => begin(m, 'all') }] : []), { label: 'Forward this', glyph: 'forward', onPick: () => begin(m, 'forward') }, ...(m.html && wordsAlone(m.html) === null ? [{ label: words.has(m.id) ? 'Show as it was sent' : 'Show as plain words', glyph: 'note' as const, onPick: () => setWords((s) => { const n = new Set(s); if (!n.delete(m.id)) n.add(m.id); return n; }) }] : [])];
    lines.push(<OneMessage key={m.id} m={m} who={whose.of(m.from.address)} face={m.state !== 'received' ? faceOf(me.value?.account) : whose.face({ id: m.id, address: m.from.address, labels: m.unproved ? ['Unverified'] : [] })} own={own} open={open.has(m.id)} only={messages.length === 1} plainly={words.has(m.id) || !m.html} tools={m.state === 'sending' ? [] : tools} now={now} zone={zone} images={images} onImages={onImages} onToggle={() => toggle(m.id)} />);
  }
  return <Detail title={plain(row.subject) || 'No subject'} from={`${row.labels.find((l) => l.includes('@')) ? `In ${plain(row.labels.find((l) => l.includes('@'))!)}. ` : 'From your mail. '}Private to you.`}>
    <ToolBar label="This conversation">{first.map((w) => <RoundButton key={w} glyph={DOES[w].glyph} label={doesIn(w, box)} kind="plain" onClick={() => does(w)} />)}
      <Menu label="More" items={[...may.filter((w) => !first.includes(w)).map((w): MenuItem => ({ label: doesIn(w, box), glyph: DOES[w].glyph, onPick: () => does(w) })), { label: 'Print', glyph: 'print', onPick: () => { setTimeout(() => print(), 50); } }]} /></ToolBar>
    {warn && <Banner tone="bad">{warn}</Banner>}
    <FoundHere row={thread} />
    {back && <Line><Button kind="plain" disabled={busy || !online.value} onClick={() => { void earlier(); }}>{busy ? 'Loading' : 'Show older messages'}</Button></Line>}
    <Stack gap={4}>{lines}</Stack>
    {half && !writing && <Banner action={<Button onClick={() => setWriting({ draft: half, how: half.quote === 'forward' ? 'forward' : 'reply' })}>Carry on</Button>}>{`You’ve begun ${half.quote === 'forward' ? 'forwarding this' : 'an answer'} and haven’t sent it.`}</Banner>}
    {writing ? <Write key={writing.draft.id} start={writing.draft} title={writing.how === 'forward' ? 'Forward' : 'Reply'} inline onClose={() => setWriting(null)} onGone={() => setWriting(null)} />
      : last && last.state !== 'sending' && <Line><Button kind="go" glyph="reply" onClick={() => begin(last, 'reply')}>Reply</Button>{many && <Button glyph="people" onClick={() => begin(last, 'all')}>Reply to all</Button>}<Button glyph="forward" onClick={() => begin(last, 'forward')}>Forward</Button></Line>}
    {later && <LaterSheet n={1} set={row.later} onClose={() => setLater(false)} onPick={(when, saidAs) => does('later', { at: when, said: saidAs })} />}</Detail>;
}

const AFile = ({ name, mime, size, href }: { name: string; mime: string; size: number; href: string }) => <Row wrap lead={<Glyph name={mime.startsWith('image/') ? 'image' : 'file'} />} title={name} detail={sizeName(size)} end={<><Out href={href} label={`Open ${name}`}>Open</Out><Out href={href} save={name} label={`Download ${name}`}>Download</Out></>} />;
/** An address in it is written to from here. */
const Words = ({ text, quiet }: { text: string; quiet?: boolean }) => <Written quiet={quiet} mailTo={(a) => `/mail/new?to=${encodeURIComponent(a)}`}>{text}</Written>;
function OneMessage({ m, who, face, own, open, only, plainly, tools, now, zone, images, onImages, onToggle }: { m: Message; who?: Listed; /** their photo */ face?: string; own: string[]; open: boolean; only: boolean; plainly: boolean; tools: MenuItem[]; now: number; zone: string; images: boolean; onImages: () => void; onToggle: () => void }) {
  const mine = m.state !== 'received' || own.some((a) => a.toLowerCase() === m.from.address.toLowerCase()), name = mine ? 'You' : nameOf(m.from), [quoted, setQuoted] = useState(false), [full, setFull] = useState(false), today = dayAt(zone, now);
  const you = (w: { name: string; address: string }) => own.some((a) => a.toLowerCase() === w.address.toLowerCase()) ? 'you' : shortName(w), to = [...m.to, ...m.cc], line = to.length ? `To ${listOf([...new Set(to.slice(0, 3).map(you)), ...(to.length > 3 ? [`${to.length - 3} more`] : [])])}` : '', each = (all: { name: string; address: string }[]) => all.map((w) => plain(w.name) ? `${plain(w.name)} <${plain(w.address)}>` : plain(w.address)).join(', ');
  // (plain typing is in this screen's own colours, even when it was sent as a page. A page is on white, as whoever made it saw it)
  const alone = useMemo(() => m.html ? wordsAlone(m.html) : null, [m.html]), asWords = plainly || !!alone, body = said(alone || m.text), address = mine ? '' : plain(m.from.address) === name ? '' : plain(m.from.address), text = <Stack gap={3}><Words text={body.words || 'There are no words in this message.'} />{body.quoted && <Fold label={quoted ? 'Hide what it answers' : 'Show what it answers'} open={quoted} onToggle={setQuoted}><Words quiet text={body.quoted.replace(/^> ?/gm, '')} /></Fold>}</Stack>;
  const [due, setDue] = useState(() => !!m.leaves && Date.parse(m.leaves) > Date.now()); useEffect(() => { const left = m.leaves ? Date.parse(m.leaves) - Date.now() : 0; setDue(left > 0); if (left <= 0) return; const t = setTimeout(() => setDue(false), left); return () => clearTimeout(t); }, [m.leaves]);
  return <Letter><LetterHead id={who?.id ?? (m.from.address || m.id)} src={face} group={who?.kind === 'business'} you={mine} name={name} face={mine ? me.value?.name || name : name} address={open ? address : undefined} to={open ? line : body.words.slice(0, 120).replace(/\s+/g, ' ')} time={ago(m.at, now, zone)} dateTime={m.at} open={open} onToggle={only ? undefined : onToggle} end={open && tools.length > 0 ? <Menu label={`More for the message from ${name}`} items={[...tools, { label: full ? 'Hide the details' : 'Show the details', glyph: 'list', onPick: () => setFull(!full) }]} /> : undefined} />
    {open && <>
      {full && <Text size={2} tone="mut"><Address>{[`From ${each([m.from])}`, m.to.length ? `To ${each(m.to)}` : '', m.cc.length ? `Cc ${each(m.cc)}` : '', m.bcc?.length ? `Bcc ${each(m.bcc)}` : '', `${dayName(dayAt(zone, m.at), today)}, ${timeAt(zone, m.at)}`].filter(Boolean).join('. ')}</Address></Text>}
      {m.replyTo && !mine && <Text size={2} tone="mut"><Address>{`An answer goes to ${plain(m.replyTo)}, not to the address it came from.`}</Address></Text>}
      {m.state === 'failed' && <Banner tone="bad" action={<Button onClick={() => { void takeBack(m.id); }}>Open it</Button>}>{`This wasn’t sent. ${m.problem ?? 'Try again.'}`}</Banner>}
      {m.state === 'sending' && <Banner action={due ? <Button onClick={() => { void takeBack(m.id); }}>Take it back</Button> : undefined}>{due ? 'It goes in a few seconds.' : m.problem ?? 'It’s on its way.'}</Banner>}
      {!asWords && m.images === 'blocked' && !images && <Banner action={online.value && <Button onClick={onImages}>Show pictures</Button>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Banner>}
      {asWords ? text : !online.value ? <Stack gap={2}><Text size={2} tone="mut">These are its words. It’s shown as it was sent when you’re online.</Text>{text}</Stack> : <LetterFrame html={m.html!} images={images} label={`Message from ${name}`}><Stack gap={2}><Text size={2} tone="mut">It couldn’t be shown as it was sent, so these are its words.</Text>{text}</Stack></LetterFrame>}
      {m.files.length > 0 && <div><Label>{count(m.files.length, 'file')}</Label><Rows>{m.files.map((f) => <AFile key={f.id} name={plain(f.name) || 'File'} mime={f.mime} size={f.size} href={addressOf('mail.file', { params: { id: f.id } })} />)}</Rows></div>}</>}</Letter>;
}

/** What InFlite read in it, what became of it, and the way back. */
function FoundHere({ row }: { row: Thread }) {
  const things = useFromMail(), [out, setOut] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false), [adding, setAdding] = useState<string | null>(null), { today } = useNow(); if (!row.found.length) return null;
  const undo = async (id: string, journal: string) => { if (busy) return; setBusy(true); if (await putBack(journal)) { setOut((s) => new Set([...s, id])); void refresh((_, s) => s === 'core'); } setBusy(false); };
  return <div><Hidden><h3>Found in this message</h3></Hidden><Rows>{row.found.map((f) => {
    const item = itemOf(things, f), gone = item && out.has(item.id), b = item?.because, title = plain(f.say), glyph = f.kind === 'bill' ? 'money' : f.kind === 'parcel' ? 'library' : f.kind === 'time' ? 'clock' : 'day', time = /\b(\d{1,2}:\d\d)\b/.exec(f.say)?.[1];
    if (f.kind === 'time') return <Row key={f.say} wrap lead={<Glyph name="clock" />} title={title} detail="A time suggested in this message" end={<Button onClick={() => setAdding(time?.padStart(5, '0') ?? '')}>Add to Day</Button>} />;
    return <Row key={f.say} wrap lead={<Glyph name={glyph} />} title={title} href={item && !gone ? `/item/${encodeURIComponent(item.id)}` : undefined} detail={gone ? 'Taken out of your Day' : item ? 'Added to Day from this message' : 'Found in this message'} end={item && !gone && b?.undo && b.journal ? <Button disabled={busy} label={`Undo: ${title}`} onClick={() => { void undo(item.id, b.journal!); }}>Undo</Button> : undefined} />;
  })}</Rows>{adding !== null && <AddSheet kind="event" over={{ title: plain(row.subject).replace(/^(?:re|fwd?):\s*/i, ''), day: today, from: adding }} onClose={() => setAdding(null)} onDone={() => {}} />}</div>;
}
