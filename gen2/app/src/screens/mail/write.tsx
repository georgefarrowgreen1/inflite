// Writing: a new message, an answer in its conversation, or a draft from any device. It's kept as it's typed, and sending
// it leaves a few seconds to take it back.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, Detail, DropArea, Editor, Field, FileButton, Line, Menu, Progress, Row, Rows, Select, Sheet, Signed, Stack, Switch, Text, Tokens, WriteFoot, type TokenOption, type Writer } from '@inflite/ui';
import { answer, failed, items, newId, online } from '../../data.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { useLinkSheet } from '../../parts/link-to.tsx';
import { check, isAddress, once, people, plain, room, toldSaid, untouched, type Draft, type Who, type Wrong } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { attach, binDraft, flush, keepDraft, post, send } from '../../parts/post.ts';
import { fromName, mentionsFile, offered, signatureOf, signedAlready } from '../../parts/writing.ts';
import { count, sizeName } from '../../parts/words.ts';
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
interface Going { key: string; name: string; done: number; error?: string; file: File; stop: AbortController }

export function Write({ start, title, inline, onClose, onGone }: { start: Draft; title: string; /** in the conversation it answers */ inline?: boolean; onClose: () => void; onGone: () => void }) {
  const [d, setD] = useState(start), now = useRef(d); now.current = d; const set = (p: Partial<Draft>) => { now.current = { ...now.current, ...p }; setD(now.current); };
  const { all: addresses, route: owned } = useOwn(), known = useKnown(), { now: clock, zone } = useNow(), [typed, setTyped] = useState<Record<Kind, string>>({ to: '', cc: '', bcc: '' }), [copies, setCopies] = useState(start.cc.length + start.bcc.length > 0), [wrong, setWrong] = useState<Wrong>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [going, setGoing] = useState<Going[]>([]), [note, setNote] = useState(''), [binning, setBinning] = useState(false), [chasing, setChasing] = useState(false), [forgot, setForgot] = useState(false), writer = useRef<Writer | null>(null), links = useLinkSheet(writer), over = useRef(false), begun = useRef(start);
  const answering = !!start.reply && start.quote !== 'forward';
  // (what's shown is what it goes from: one that isn't theirs any more, or that nobody has chosen, is their main one)
  const mine = addresses.find((a) => sameAddress(a.address, d.from)) ?? addresses[0], signature = signatureOf(mine, owned.data?.signature ?? ''), told = d.chase && Date.parse(d.chase) > clock ? toldSaid(d.chase, clock, zone) : '';
  const whole = useRef((x: Draft) => x); whole.current = (x) => { const { chase, ...rest } = x; return { ...rest, ...(chase && Date.parse(chase) > Date.now() ? { chase } : {}), from: mine?.address ?? x.from }; };

  /* kept as it's typed, and once more on leaving */
  const keep = () => { if (over.current || now.current === begun.current) return; begun.current = now.current; if (untouched(now.current) && !now.current.to.length && !now.current.subject.trim()) return; void keepDraft(whole.current(now.current)).then(() => flush()); };
  useEffect(() => { if (d === begun.current) return; const t = setTimeout(keep, 1200); return () => clearTimeout(t); }, [d]);
  useEffect(() => { const away = () => { if (document.visibilityState === 'hidden') keep(); }; document.addEventListener('visibilitychange', away); addEventListener('beforeunload', keep); return () => { document.removeEventListener('visibilitychange', away); removeEventListener('beforeunload', keep); keep(); }; }, []);
  useEffect(() => { if (answering || start.to.length) writer.current?.focus(); }, []);
  const held = post.value.some((j) => j.do === 'draft' && j.draft.id === d.id), kept = d === start ? '' : d !== begun.current ? '' : held ? online.value ? 'Saving' : 'Kept on this device until you’re online' : 'Saved in Drafts';

  useInHand(going.some((g) => !g.error));

  /* people */
  const add = (k: Kind, s: string) => { set({ [k]: once([...now.current[k], ...people(s)]) }); setTyped((t) => ({ ...t, [k]: '' })); setWrong((w) => ({ ...w, to: undefined })); };
  const options = (k: Kind): TokenOption[] => offered(known, typed[k], [...d.to, ...d.cc, ...d.bcc]).map((w) => ({ key: w.address, name: plain(w.name) || w.address, detail: w.address }));
  const field = (k: Kind) => <Tokens key={k} label={NAMES[k]} tokens={d[k].map((w) => ({ key: w.address, name: plain(w.name) || plain(w.address), title: w.address, bad: !isAddress(w.address) }))} value={typed[k]} onInput={(v) => setTyped((t) => ({ ...t, [k]: v }))} onAdd={(v) => add(k, v)} onRemove={(key) => { set({ [k]: now.current[k].filter((w) => w.address !== key) }); setWrong((w) => ({ ...w, to: undefined })); }} options={options(k)}
    onPick={(key) => { const w = known.find((x) => x.address === key); if (w) set({ [k]: once([...now.current[k], w]) }); setTyped((t) => ({ ...t, [k]: '' })); }} error={k === 'to' ? wrong.to : undefined} autoFocus={k === 'to' && !answering && !start.to.length} end={k === 'to' && !copies ? <Button kind="plain" onClick={() => setCopies(true)}>Cc and Bcc</Button> : undefined} />;

  /* files */
  const put = (g: Going) => { void attach(g.file, (done) => setGoing((x) => x.map((y) => y.key === g.key ? { ...y, done } : y)), g.stop.signal).then((f) => { setGoing((x) => x.filter((y) => y.key !== g.key)); set({ files: [...now.current.files, f] }); }, (e) => { if (!g.stop.signal.aborted) setGoing((x) => x.map((y) => y.key === g.key ? { ...y, error: failed(e).message } : y)); }); };
  const files = (all: File[]) => { const { fit, why } = room([...now.current.files, ...going.map((g) => ({ size: g.file.size }))], all); setWrong((w) => ({ ...w, files: why || undefined })); const next = fit.map((file): Going => ({ key: newId('key'), name: file.name || 'File', done: 0, file, stop: new AbortController() })); setGoing((x) => [...x, ...next]); for (const g of next) put(g); };
  const total = d.files.reduce((n, f) => n + f.size, 0) + going.reduce((n, g) => n + g.file.size, 0);

  async function go(anyway = false) {
    if (busy) return; for (const k of ['to', 'cc', 'bcc'] as Kind[]) if (typed[k].trim()) add(k, typed[k]); const bad = check(now.current); setWrong(bad); setError(''); if (bad.to || bad.files || bad.words) { if (bad.words) setError(bad.words); return; }
    if (going.some((g) => !g.error)) return setNote('It can go once the files are up.'); if (going.length) return setWrong({ files: 'One of the files didn’t go up. Try it again, or leave it out.' });
    if (!anyway && !now.current.files.length && mentionsFile(now.current.text)) return setForgot(true); setForgot(false);
    setBusy(true); over.current = true;
    try { if (mine?.state === 'signed-out') throw new Error(`Sign in to ${mine.address} again, then send it.`); await send(whole.current(now.current)); onGone(); } catch (e) { over.current = false; const f = e instanceof Error && e.name === 'Error' ? null : failed(e); if (f?.field === 'to') setWrong({ to: f.message }); else if (f?.field === 'files') setWrong({ files: f.message }); else setError(f?.message ?? (e as Error).message); setBusy(false); }
  }
  const bin = () => { if (untouched(d) && !going.length && !d.files.length) { over.current = true; if (d !== start || !inline) void binDraft(d.id); onClose(); } else setBinning(true); };
  const from = useMemo(() => addresses.map((a) => ({ value: a.address, label: fromName(a) })), [addresses.map(fromName).join()]);

  const state = note && going.length ? note : !online.value ? 'You’re offline. Send it now and it’ll go when you’re back.' : kept || undefined;
  const body = <DropArea onFiles={files} says="Drop to add them"><Stack gap={3}>
    {error && <Banner tone="bad">{error}</Banner>}
    {from.length > 1 && <Select label="From" value={mine!.address} options={from} onChange={(v) => set({ from: v })} />}
    {field('to')}{copies && <>{field('cc')}{field('bcc')}</>}
    {!(inline && answering) && <Field label="Subject" data-kept value={d.subject} onInput={(subject) => set({ subject })} maxLength={500} autoComplete="off" onEnter={() => writer.current?.focus()} />}
    <Editor label="Message" html={start.html || (start.text ? asParagraphs(start.text) : '')} writer={writer} onLink={links.ask} onInput={(html, text) => set({ html, text })} onFiles={files} onSend={() => { void go(); }} />
    {signature && !signedAlready(d.text, signature) && <Sign text={signature} off={d.sign === false} onOff={(off) => set({ sign: off ? false : undefined })} />}
    {d.reply && (d.quote === 'forward' ? <Text size={2} tone="mut">The message you’re forwarding goes underneath.</Text> : <Line gap={3}><Switch label="Put their message underneath" on={d.quote !== 'none'} onChange={(on) => set({ quote: on ? 'reply' : 'none' })} /><Text size={2} tone="mut" as="span">Put their message underneath</Text></Line>)}
    {(d.files.length > 0 || going.length > 0) && <Rows>{d.files.map((f) => <Row key={f.id} wrap title={plain(f.name)} detail={sizeName(f.size)} end={<Button label={`Take out ${plain(f.name)}`} onClick={() => { set({ files: now.current.files.filter((x) => x.id !== f.id) }); setWrong((w) => ({ ...w, files: undefined })); }}>Take out</Button>} />)}
      {going.map((g) => <Row key={g.key} wrap title={plain(g.name)} detail={g.error ?? <Progress label={g.done >= 1 ? 'Nearly there' : `${Math.round(g.done * 100)}% of ${sizeName(g.file.size)}`} value={g.done} />} end={<>{g.error && <Button onClick={() => { const again = { ...g, error: undefined, done: 0, stop: new AbortController() }; setGoing((x) => x.map((y) => y.key === g.key ? again : y)); put(again); }}>Try again</Button>}<Button label={`Stop adding ${plain(g.name)}`} onClick={() => { g.stop.abort(); setGoing((x) => x.filter((y) => y.key !== g.key)); }}>{g.error ? 'Leave out' : 'Stop'}</Button></>} />)}</Rows>}
    {wrong.files ? <Banner tone="bad">{wrong.files}</Banner> : total > 0 && <Text size={2} tone="mut">{`${count(d.files.length + going.length, 'file')}, ${sizeName(total)} of 18 MB`}</Text>}
    <WriteFoot note={told ? <>{`You’ll be told ${told} if nobody answers.`}{state && <><br />{state}</>}</> : state}><Button kind="go" onClick={() => { void go(); }} disabled={busy}>{busy ? 'Sending' : 'Send'}</Button><FileButton multiple disabled={!online.value} onPick={files}>Add files</FileButton><Button kind="plain" glyph="bin" onClick={bin}>Delete</Button><Menu label="More for this message" items={[{ label: 'Tell me if nobody answers', glyph: 'bell', onPick: () => setChasing(true) }]} /></WriteFoot>
    {chasing && <ChaseSheet set={told ? d.chase : undefined} onClose={() => setChasing(false)} onPick={(at) => { set({ chase: at ?? undefined }); setChasing(false); }} />}
    {forgot && <Sheet title="Have you forgotten a file?" onClose={() => setForgot(false)} footer={<><Button onClick={() => { void go(true); }}>Send it anyway</Button><FileButton kind="go" multiple disabled={!online.value} onPick={(all) => { setForgot(false); files(all); }}>Add a file</FileButton></>}><Text>You mention a file, and there isn’t one.</Text>{!online.value && <Text size={2} tone="mut">Adding one needs a connection.</Text>}</Sheet>}
    {binning && <DeleteSheet n={1} onClose={() => setBinning(false)} onDelete={() => { setBinning(false); over.current = true; for (const g of going) g.stop.abort(); void binDraft(d.id); onClose(); }} />}{links.sheet}</Stack></DropArea>;
  return inline ? <Stack gap={3}><Text size={4} strong as="h3">{title}</Text>{body}</Stack> : <Detail title={title}>{body}</Detail>;
}
const asParagraphs = (text: string) => text.split('\n').map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!) || '<br>'}</p>`).join('');
