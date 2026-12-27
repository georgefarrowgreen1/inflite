// Writing: a new message, an answer in its conversation, or a draft from any device. It's kept as it's typed, and sending
// it leaves a few seconds to take it back.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Detail, DropArea, Editor, Field, FileButton, Line, Menu, Progress, Row, Rows, Select, Sheet, Signed, Stack, Switch, Text, Tokens, WriteFoot, type MenuItem, type TokenOption, type Writer } from '@inflite/ui';
import { answer, call, failed, items, newId, online } from '../../data.ts';
import { sentThere } from '../../left/state.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { bytesOf, type FileItem } from '../../parts/kept-files.ts';
import { useLinkSheet } from '../../parts/link-to.tsx';
import { MOST, check, isAddress, once, people, plain, room, toldSaid, untouched, type Draft, type Who, type Wrong } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { FilePick } from '../../parts/pick.tsx';
import { attach, binDraft, flush, keepDraft, post, send, wentThere } from '../../parts/post.ts';
import { fromName, mentionsFile, offered, signatureOf, signedAlready } from '../../parts/writing.ts';
import { count, sizeName } from '../../parts/words.ts';
import { at } from '../../router.ts';
import { sentAs } from '../item/plain.ts';
import { DeleteSheet } from './list.tsx';
import { sameAddress } from './sender.tsx';
import { ChaseSheet, useOwn } from './shared.tsx';

/** Everyone with an email address, to be picked as they're typed: the people on this device, then whoever they write to. Both are here with no connection. */
function useKnown(): Who[] {
  const [mine, setMine] = useState<Who[]>([]), [written, setWritten] = useState<Who[]>([]);
  useEffect(() => { let on = true; void items.all((i) => i.type === 'person' && !i.sealed).then((x) => { if (on) setMine(x.flatMap((i) => i.type === 'person' ? i.data.emails.map((address) => ({ name: i.title, address })) : [])); }, () => {});
    // (asked for once: a screen that watched it would ask again at every word that's kept)
    void answer('mail.known', {}).then(({ data }) => { if (on) setWritten(data.people.filter((w) => !w.unwanted).map(({ name, address }) => ({ name, address }))); }, () => {}); return () => { on = false; }; }, []);
  return useMemo(() => once([...mine, ...written].filter((w) => isAddress(w.address))), [mine, written]);
}
type Kind = 'to' | 'cc' | 'bcc';
const NAMES: Record<Kind, string> = { to: 'To', cc: 'Cc', bcc: 'Bcc' };
/** The signature as it'll go, or that it won't, with the way to change that. The cursor stays on whichever button that is now. */
function Sign({ text, off, onOff }: { text: string; off: boolean; onOff: (off: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null), turned = useRef(false); useLayoutEffect(() => { if (turned.current) box.current?.querySelector('button')?.focus(); turned.current = false; }, [off]);
  const turn = <Button kind="plain" onClick={() => { turned.current = true; onOff(!off); }}>{off ? 'Put it back' : 'Leave it off'}</Button>;
  return <div ref={box}>{off ? <Line gap={3}><Text size={2} tone="mut" as="span">It goes without your signature.</Text>{turn}</Line> : <Signed action={turn}>{text}</Signed>}</div>;
}
interface Going { key: string; name: string; size: number; done: number; error?: string; /** chosen on this device */ file?: File; /** or in the Library, and still being fetched from there */ from?: string; getting?: boolean; stop: AbortController }
/** One that's in the Library, whether or not it's been on the screen here. */
async function inLibrary(id: string): Promise<FileItem> {
  const lost = (e: unknown) => { const f = failed(e); return new Error(f.code === 'offline' ? NOT_HERE : f.code === 'not_found' || f.code === 'bad_request' ? 'That file isn’t in your Library any more.' : f.message); };
  try { const item = items.now(id) ?? (await items.all((i) => i.id === id))[0] ?? (await call('items.get', { params: { id } })).item; if (item.type === 'document' && item.data.file) return item; } catch (e) { throw lost(e); } throw new Error('That one is kept somewhere else, so it can’t go in a message.');
}
const NOT_HERE = 'That file isn’t on this device, so it needs a connection.';

export function Write({ start, bring, title, inline, onWrite, onClose, onGone }: { start: Draft; /** files to begin with */ bring?: File[]; title: string; /** in the conversation it answers */ inline?: boolean; /** something's been written */ onWrite?: () => void; onClose: () => void; onGone: () => void }) {
  const [d, setD] = useState(start), now = useRef(d); now.current = d; const set = (p: Partial<Draft>) => { now.current = { ...now.current, ...p }; setD(now.current); onWrite?.(); };
  const { all: addresses, route: owned, choose } = useOwn(), known = useKnown(), { now: clock, zone } = useNow(), [typed, setTyped] = useState<Record<Kind, string>>({ to: '', cc: '', bcc: '' }), [copies, setCopies] = useState(start.cc.length + start.bcc.length > 0), [wrong, setWrong] = useState<Wrong>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [going, draw] = useState<Going[]>([]), ways = useRef(going), [picking, pick] = useState(false), [note, setNote] = useState(''), [binning, setBinning] = useState(false), [chasing, setChasing] = useState(false), [forgot, setForgot] = useState(false), writer = useRef<Writer | null>(null), links = useLinkSheet(writer), over = useRef(false), begun = useRef(start);
  const setGoing = (f: (all: Going[]) => Going[]) => { ways.current = f(ways.current); draw(ways.current); };
  const answering = !!start.reply && start.quote !== 'forward';
  // (what's shown is what it goes from: one that isn't theirs any more, or that nobody has chosen, is their main one)
  const mine = addresses.find((a) => sameAddress(a.address, d.from)) ?? addresses[0], signature = signatureOf(mine, owned.data?.signature ?? ''), told = d.chase && Date.parse(d.chase) > clock ? toldSaid(d.chase, clock, zone) : '';
  // (one that waited in the older Mail, on whichever device that was, may have been sent from there since)
  const [went, setWent] = useState(false), there = sentThere.value[d.id] ?? (went ? 'sent' : undefined); useEffect(() => { if (start.older && online.value) void wentThere(start.older).then(setWent, () => {}); }, [start.older, online.value]);
  const line = useRef(start.line ?? newId('key')).current, whole = useRef((x: Draft) => x); whole.current = (x) => { const { chase, ...rest } = x; return { ...rest, line, ...(chase && Date.parse(chase) > Date.now() ? { chase } : {}), from: mine?.address ?? x.from }; };

  /* kept as it's typed, and once more on leaving */
  const keep = () => { if (over.current || now.current === begun.current) return; begun.current = now.current; if (untouched(now.current) && !now.current.to.length && !now.current.subject.trim()) return; void keepDraft(whole.current(now.current)).then(() => flush()); };
  useEffect(() => { if (d === begun.current) return; const t = setTimeout(keep, 1200); return () => clearTimeout(t); }, [d]);
  useEffect(() => { const away = () => { if (document.visibilityState === 'hidden') keep(); }; document.addEventListener('visibilitychange', away); addEventListener('beforeunload', keep); return () => { document.removeEventListener('visibilitychange', away); removeEventListener('beforeunload', keep); keep(); }; }, []);
  useEffect(() => { if (answering || start.to.length) writer.current?.focus(); }, []);
  const held = post.value.some((j) => j.do === 'draft' && j.draft.id === d.id), kept = d === start ? '' : d !== begun.current ? '' : held ? online.value ? 'Saving' : 'Kept on this device until you’re online' : 'Saved in Drafts';

  useInHand(going.some((g) => !g.error)); const written = going.length > 0 || Object.values(typed).some(Boolean); useEffect(() => { if (written) onWrite?.(); }, [written]);

  /* people */
  const add = (k: Kind, s: string) => { set({ [k]: once([...now.current[k], ...people(s)]) }); setTyped((t) => ({ ...t, [k]: '' })); setWrong((w) => ({ ...w, to: undefined })); };
  const options = (k: Kind): TokenOption[] => offered(known, typed[k], [...d.to, ...d.cc, ...d.bcc]).map((w) => ({ key: w.address, name: plain(w.name) || w.address, detail: w.address }));
  const field = (k: Kind) => <Tokens key={k} label={NAMES[k]} tokens={d[k].map((w) => ({ key: w.address, name: plain(w.name) || plain(w.address), title: w.address, bad: !isAddress(w.address) }))} value={typed[k]} onInput={(v) => setTyped((t) => ({ ...t, [k]: v }))} onAdd={(v) => add(k, v)} onRemove={(key) => { set({ [k]: now.current[k].filter((w) => w.address !== key) }); setWrong((w) => ({ ...w, to: undefined })); }} options={options(k)}
    onPick={(key) => { const w = known.find((x) => x.address === key); if (w) set({ [k]: once([...now.current[k], w]) }); setTyped((t) => ({ ...t, [k]: '' })); }} error={k === 'to' ? wrong.to : undefined} autoFocus={k === 'to' && !answering && !start.to.length} end={k === 'to' && !copies ? <Button kind="plain" onClick={() => setCopies(true)}>Cc and Bcc</Button> : undefined} />;

  /* files */
  const patch = (g: Going, p: Partial<Going>) => setGoing((x) => x.map((y) => y.key === g.key ? { ...y, ...p } : y)), leave = (g: Going) => setGoing((x) => x.filter((y) => y.key !== g.key));
  const fits = <T extends { name: string; size: number }>(all: T[], but?: Going) => { const { fit, why } = room([...now.current.files, ...ways.current.filter((g) => g.key !== but?.key)], all); if (why) setWrong((w) => ({ ...w, files: w.files?.includes(why) ? w.files : [w.files, why].filter(Boolean).join(' ') })); return fit; };
  // (one from the Library comes here first, then goes up as if it had been chosen on this device. How large it is may not be known until it's been looked up)
  const fetched = async (g: Going): Promise<File | null> => {
    const item = await inLibrary(g.from!), name = sentAs(item.title, item.data.mime), size = item.data.size ?? 0; if (g.stop.signal.aborted) return null; if (!fits([{ name, size }], g).length) { leave(g); return null; } patch(g, { name, size, getting: true });
    try { const f = await bytesOf(item, g.stop.signal); patch(g, { getting: false }); return new File([f], name, { type: f.type }); } catch (e) { throw failed(e).code === 'offline' ? new Error(NOT_HERE) : e; }
  };
  const put = async (g: Going) => { try { const file = g.file ?? await fetched(g); if (!file) return; const f = await attach(file, (done) => patch(g, { done }), g.stop.signal); if (g.stop.signal.aborted) return; leave(g); set({ files: [...now.current.files, f] }); } catch (e) { if (!g.stop.signal.aborted) patch(g, { error: e instanceof Error && e.name === 'Error' ? e.message : failed(e).message }); } };
  // (what was said of the last ones goes as more are added, and not as one of these fits: the one before it may not have)
  const fine = () => setWrong((w) => ({ ...w, files: undefined })), begin = (all: Pick<Going, 'name' | 'size' | 'file' | 'from'>[]) => { const next = all.map((x): Going => ({ ...x, key: newId('key'), done: 0, getting: !!x.from, stop: new AbortController() })); setGoing((x) => [...x, ...next]); for (const g of next) void put(g); };
  const files = (all: File[]) => { fine(); begin(fits(all).map((file) => ({ name: file.name || 'File', size: file.size, file }))); }, fromLibrary = (all: { id: string; title: string }[]) => { fine(); begin(all.map((x) => ({ name: x.title || 'File', size: 0, from: x.id }))); };
  // (“Send it by mail”, from a file's own page, comes with it)
  useEffect(() => { const file = at.peek().pane?.query.file; if (!inline && file) fromLibrary([{ id: file, title: 'Your file' }]); }, []);
  useEffect(() => { if (bring?.length) files(bring); }, []);
  const total = d.files.reduce((n, f) => n + f.size, 0) + going.reduce((n, g) => n + g.size, 0);

  /* the cursor. A file's buttons go as they're pressed, or once it's up, and none of the rest can be pressed offline: then it's on what that file has now, or the next one's, or Add files */
  const area = useRef<HTMLDivElement>(null), on = useRef<{ at: HTMLElement; all: HTMLElement[] } | null>(null), named = (e: Element) => /^(?:Take out|Stop adding|Try again:|Leave out) (.+)$/.exec(e.getAttribute('aria-label') ?? '')?.[1], buttons = () => [...area.current?.querySelectorAll<HTMLElement>('button') ?? []].filter(named), works = (e?: Element | null) => !!e?.isConnected && !e.matches(':disabled');
  useLayoutEffect(() => {
    const was = on.current, all = buttons(); if (!was) return; if (works(was.at)) { was.all = all; return; } on.current = null; const now = document.activeElement; if (now && now !== document.body && now !== was.at) return;
    const i = was.all.indexOf(was.at), of = named(was.at), foot = [area.current!.querySelector('input[type=file]')?.previousElementSibling, area.current!.querySelector('.i-mail-foot button')] as HTMLElement[];
    [...all.filter((b) => !was.all.includes(b) && (!of || named(b) === of)), ...was.all.slice(i + 1), ...was.all.slice(0, Math.max(i, 0)).reverse(), ...foot].find(works)?.focus();
  }, [d.files, going, online.value]);

  async function go(anyway = false) {
    if (busy) return; for (const k of ['to', 'cc', 'bcc'] as Kind[]) if (typed[k].trim()) add(k, typed[k]); const bad = check(now.current); setWrong(bad); setError(''); if (bad.to || bad.files || bad.words) { if (bad.words) setError(bad.words); return; }
    if (going.some((g) => !g.error)) return setNote('It can go once the files are up.'); if (going.length) return setWrong({ files: 'One of the files didn’t go up. Try it again, or leave it out.' });
    if (!anyway && !now.current.files.length && mentionsFile(now.current.text)) return setForgot(true); setForgot(false);
    setBusy(true); over.current = true;
    try { if (mine?.state === 'signed-out') throw new Error(`Sign in to ${mine.address} again, then send it.`); await send(whole.current(now.current)); onGone(); } catch (e) { over.current = false; const f = e instanceof Error && e.name === 'Error' ? null : failed(e); if (f?.field === 'to') setWrong({ to: f.message }); else if (f?.field === 'files') setWrong({ files: f.message }); else setError(f?.message ?? (e as Error).message); setBusy(false); }
  }
  const bin = () => { if (untouched(d) && !going.length && !d.files.length) { over.current = true; if (d !== start || !inline) void binDraft(d.id, { was: d.was, line }); onClose(); } else setBinning(true); };
  const from = useMemo(() => addresses.map((a) => ({ value: a.address, label: fromName(a) })), [addresses.map(fromName).join()]);

  const state = note && going.length ? note : !online.value ? 'You’re offline. Send it now and it’ll go when you’re back.' : kept || undefined;
  const body = <DropArea onFiles={files} says="Drop to add them"><Stack gap={3}>
    {!!owned.data && !addresses.length && (choose ? <Banner action={<Button href="/mail">Choose one</Button>}>You need an address of your own to send this.</Banner> : <Banner action={<Button href="/settings/connections">Connections</Button>}>Connect a mailbox to send this.</Banner>)}
    {there && !error && <Banner>{there === 'sent' ? 'The older InFlite has sent this. It’s in Sent.' : 'The older InFlite may have sent this. Look in Sent before you send it.'}</Banner>}
    {error && <Banner tone="bad">{error}</Banner>}
    {from.length > 1 && <Select label="From" value={mine!.address} options={from} onChange={(v) => set({ from: v })} />}
    {field('to')}{copies && <>{field('cc')}{field('bcc')}</>}
    {!(inline && answering) && <Field label="Subject" data-kept value={d.subject} onInput={(subject) => set({ subject })} maxLength={500} autoComplete="off" onEnter={() => writer.current?.focus()} />}
    <Editor label="Message" html={start.html || (start.text ? asParagraphs(start.text) : '')} writer={writer} onLink={links.ask} onInput={(html, text) => set({ html, text })} onFiles={files} onSend={() => { void go(); }} />
    {signature && !signedAlready(d.text, signature) && <Sign text={signature} off={d.sign === false} onOff={(off) => set({ sign: off ? false : undefined })} />}
    {d.reply && (d.quote === 'forward' ? <Text size={2} tone="mut">The message you’re forwarding goes underneath.</Text> : <Line gap={3}><Switch label="Put their message underneath" on={d.quote !== 'none'} onChange={(on) => set({ quote: on ? 'reply' : 'none' })} /><Text size={2} tone="mut" as="span">Put their message underneath</Text></Line>)}
    <div ref={area} onFocusIn={(e) => { on.current = { at: e.target as HTMLElement, all: buttons() }; }} onFocusOut={() => { setTimeout(() => { if (works(on.current?.at) && document.activeElement !== on.current!.at) on.current = null; }); }}><Stack gap={3}>
    {(d.files.length > 0 || going.some((g) => !g.error)) && <Rows>{d.files.map((f) => <Row key={f.id} wrap title={plain(f.name)} detail={sizeName(f.size)} end={<Button label={`Take out ${plain(f.name)}`} onClick={() => { set({ files: now.current.files.filter((x) => x.id !== f.id) }); setWrong((w) => ({ ...w, files: undefined })); }}>Take out</Button>} />)}
      {going.filter((g) => !g.error).map((g) => <Row key={g.key} wrap title={plain(g.name)} detail={<Progress label={g.getting ? 'Getting it from your Library' : g.done >= 1 ? 'Nearly there' : `${Math.round(g.done * 100)}% of ${sizeName(g.size)}`} value={g.getting ? undefined : g.done} />} end={<Button label={`Stop adding ${plain(g.name)}`} onClick={() => { g.stop.abort(); leave(g); }}>Stop</Button>} />)}</Rows>}
    {going.filter((g) => g.error).map((g) => <Banner key={g.key} tone="bad" action={<Line><Button label={`Try again: ${plain(g.name)}`} onClick={() => { const again = { ...g, error: undefined, done: 0, getting: !!g.from, stop: new AbortController() }; fine(); patch(g, again); void put(again); }}>Try again</Button><Button label={`Leave out ${plain(g.name)}`} onClick={() => { fine(); leave(g); }}>Leave out</Button></Line>}>{`“${plain(g.name)}”: ${g.error}`}</Banner>)}
    {wrong.files ? <Banner tone="bad">{wrong.files}</Banner> : total > 0 && <Text size={2} tone="mut">{`${count(d.files.length + going.length, 'file')}, ${sizeName(total)} of 18 MB`}</Text>}
    <WriteFoot note={told ? <>{`You’ll be told ${told} if nobody answers.`}{state && <><br />{state}</>}</> : state}><Button kind="go" onClick={() => { void go(); }} disabled={busy}>{busy ? 'Sending' : 'Send'}</Button><FileButton multiple disabled={!online.value} onPick={files}>Add files</FileButton><Button glyph="library" label="From your Library" disabled={!online.value} onClick={() => pick(true)}>Library</Button></WriteFoot></Stack></div>
    {chasing && <ChaseSheet set={told ? d.chase : undefined} onClose={() => setChasing(false)} onPick={(at) => { set({ chase: at ?? undefined }); setChasing(false); }} />}
    {forgot && <Sheet title="Have you forgotten a file?" onClose={() => setForgot(false)} footer={<><Button onClick={() => { void go(true); }}>Send it anyway</Button><FileButton kind="go" multiple disabled={!online.value} onPick={(all) => { setForgot(false); files(all); }}>Add a file</FileButton></>}><Text>You mention a file, and there isn’t one.</Text>{!online.value && <Text size={2} tone="mut">Adding one needs a connection.</Text>}</Sheet>}
    {binning && <DeleteSheet n={1} onClose={() => setBinning(false)} onDelete={() => { setBinning(false); over.current = true; for (const g of going) g.stop.abort(); void binDraft(d.id, { was: d.was, line }); onClose(); }} />}{picking && <FilePick title="From your Library" own={false} reads most={MOST - total} several={(all) => { pick(false); fromLibrary(all); }} onClose={() => pick(false)} />}{links.sheet}</Stack></DropArea>;
  const more: MenuItem[] = [{ label: 'Tell me if nobody answers', glyph: 'bell', onPick: () => setChasing(true) }, { label: 'Delete', glyph: 'bin', onPick: bin }];
  return inline ? <Stack gap={3}><Line spread><Text size={4} strong as="h3">{title}</Text><Menu label={`More for ${title}`} items={more} /></Line>{body}</Stack> : <Detail title={title} more={more}>{body}</Detail>;
}
const asParagraphs = (text: string) => text.split('\n').map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!) || '<br>'}</p>`).join('');
