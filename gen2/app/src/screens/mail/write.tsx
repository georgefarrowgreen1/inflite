// Writing: a new message, an answer in its conversation, or a draft from any device. It's kept as it's typed, and sending
// it leaves a few seconds to take it back.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, DropArea, Editor, FileButton, Files, Line, NameField, Pen, PenBar, PenFile, PenLines, PenNote, PenSign, PenUnder, Progress, RoundButton, Select, Sheet, Stack, Text, Tokens, styleTools, type Marks, type MenuItem, type TokenOption, type Writer } from '@inflite/ui';
import { answer, call, failed, items, newId, online } from '../../data.ts';
import { sentThere } from '../../left/state.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { bytesOf, type FileItem } from '../../parts/kept-files.ts';
import { useLinkSheet } from '../../parts/link-to.tsx';
import { MOST, check, isAddress, once, people, plain, reSubject, room, toldSaid, untouched, type Draft, type Who, type Wrong } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { FilePick } from '../../parts/pick.tsx';
import { attach, binDraft, flush, keepDraft, post, send, wentThere } from '../../parts/post.ts';
import { fromName, mentionsFile, offered, signatureOf, signedAlready } from '../../parts/writing.ts';
import { count, sizeName } from '../../parts/words.ts';
import { at } from '../../router.ts';
import { sentAs } from '../item/plain.ts';
import { DeleteSheet } from './list.tsx';
import { unplanned, usePlan } from './plan.tsx';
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
interface Going { key: string; name: string; size: number; done: number; error?: string; /** chosen on this device */ file?: File; /** or in the Library, and still being fetched from there */ from?: string; getting?: boolean; stop: AbortController }
/** One that's in the Library, whether or not it's been on the screen here. */
async function inLibrary(id: string): Promise<FileItem> {
  const lost = (e: unknown) => { const f = failed(e); return new Error(f.code === 'offline' ? NOT_HERE : f.code === 'not_found' || f.code === 'bad_request' ? 'That file isn’t in your Library any more.' : f.message); };
  try { const item = items.now(id) ?? (await items.all((i) => i.id === id))[0] ?? (await call('items.get', { params: { id } })).item; if (item.type === 'document' && item.data.file) return item; } catch (e) { throw lost(e); } throw new Error('That one is kept somewhere else, so it can’t go in a message.');
}
const NOT_HERE = 'That file isn’t on this device, so it needs a connection.';

export function Write({ start, bring, title, inline, under, onWrite, onClose, onGone }: { start: Draft; /** files to begin with */ bring?: File[]; title: string; /** in the conversation it answers, beside its list */ inline?: boolean; /** whose letter goes under it, and its words */ under?: { whose: string; text: string }; /** something's been written */ onWrite?: () => void; onClose: () => void; onGone: () => void }) {
  const [d, setD] = useState(start), now = useRef(d); now.current = d; const set = (p: Partial<Draft>) => { now.current = { ...now.current, ...p }; setD(now.current); onWrite?.(); };
  const { all: addresses, route: owned, choose } = useOwn(), known = useKnown(), { now: clock, zone } = useNow(), [typed, setTyped] = useState<Record<Kind, string>>({ to: '', cc: '', bcc: '' }), [copies, setCopies] = useState(start.cc.length + start.bcc.length > 0), [marks, setMarks] = useState<Marks | null>(null), [styling, style] = useState(false), [showing, show] = useState(false), page = useRef<HTMLElement>(null), choosing = useRef<HTMLInputElement>(null), [wrong, setWrong] = useState<Wrong>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false), [going, draw] = useState<Going[]>([]), ways = useRef(going), [picking, pick] = useState(false), [note, setNote] = useState(''), [binning, setBinning] = useState(false), [chasing, setChasing] = useState(false), [forgot, setForgot] = useState(false), writer = useRef<Writer | null>(null), links = useLinkSheet(writer), over = useRef(false), begun = useRef(start);
  const setGoing = (f: (all: Going[]) => Going[]) => { ways.current = f(ways.current); draw(ways.current); };
  const answering = !!start.reply && start.quote !== 'forward';
  // (what's shown is what it goes from: one that isn't theirs any more, or that nobody has chosen, is their main one)
  const mine = addresses.find((a) => sameAddress(a.address, d.from)) ?? addresses[0], signature = signatureOf(mine, owned.data?.signature ?? ''), told = d.chase && Date.parse(d.chase) > clock ? toldSaid(d.chase, clock, zone) : '';
  // (one that waited in the older Mail, on whichever device that was, may have been sent from there since)
  const [went, setWent] = useState(false), there = sentThere.value[d.id] ?? (went ? 'sent' : undefined); useEffect(() => { if (start.older && online.value) void wentThere(start.older).then(setWent, () => {}); }, [start.older, online.value]);
  const line = useRef(start.line ?? newId('key')).current, whole = useRef((x: Draft) => x); whole.current = (x) => { const { chase, ...rest } = x; return { ...rest, line, ...(chase && Date.parse(chase) > Date.now() ? { chase } : {}), from: mine?.address ?? x.from }; };

  /* kept as it's typed, and once more on leaving */
  // (`left`: a whole address that's been typed and not yet put with the others goes with it as well. It stays as it's typed here, since they may not have finished it)
  const half = useRef(typed), aside = useRef(false); half.current = typed;
  const keep = (left = false) => {
    const more = left ? (Object.keys(NAMES) as Kind[]).filter((k) => isAddress(half.current[k].trim())) : []; if (over.current || now.current === begun.current && !more.length && !aside.current) return; begun.current = now.current; aside.current = more.length > 0;
    const x = more.reduce<Draft>((to, k) => ({ ...to, [k]: once([...to[k], ...people(half.current[k])]) }), now.current); if (untouched(x) && !x.to.length && !x.subject.trim()) return; void keepDraft(whole.current(x)).then(() => flush());
  };
  useEffect(() => { if (d === begun.current) return; const t = setTimeout(keep, 1200); return () => clearTimeout(t); }, [d]);
  useEffect(() => { const leave = () => keep(true), away = () => { if (document.visibilityState === 'hidden') leave(); }; document.addEventListener('visibilitychange', away); addEventListener('beforeunload', leave); return () => { document.removeEventListener('visibilitychange', away); removeEventListener('beforeunload', leave); leave(); }; }, []);
  useEffect(() => { if (answering || start.to.length) writer.current?.focus(); }, []);
  const held = post.value.some((j) => j.do === 'draft' && j.draft.id === d.id), kept = d === start ? '' : d !== begun.current ? '' : held ? online.value ? 'Saving' : 'Kept here' : 'Saved';
  const plans = usePlan({ d, set, clock, zone });

  useInHand(going.some((g) => !g.error)); const written = going.length > 0 || Object.values(typed).some(Boolean); useEffect(() => { if (written) onWrite?.(); }, [written]);

  /* people */
  const add = (k: Kind, s: string) => { set({ [k]: once([...now.current[k], ...people(s)]) }); setTyped((t) => ({ ...t, [k]: '' })); setWrong((w) => ({ ...w, to: undefined })); };
  const options = (k: Kind): TokenOption[] => offered(known, typed[k], [...d.to, ...d.cc, ...d.bcc]).map((w) => ({ key: w.address, name: plain(w.name) || w.address, detail: w.address }));
  const field = (k: Kind) => <Tokens key={k} label={NAMES[k]} tokens={d[k].map((w) => ({ key: w.address, name: plain(w.name) || plain(w.address), title: w.address, bad: !isAddress(w.address) }))} value={typed[k]} whole={isAddress(typed[k].trim())} onInput={(v) => setTyped((t) => ({ ...t, [k]: v }))} onAdd={(v) => add(k, v)} onRemove={(key) => { set({ [k]: now.current[k].filter((w) => w.address !== key) }); setWrong((w) => ({ ...w, to: undefined })); }} options={options(k)}
    onPick={(key) => { const w = known.find((x) => x.address === key); if (w) set({ [k]: once([...now.current[k], w]) }); setTyped((t) => ({ ...t, [k]: '' })); }} error={k === 'to' ? wrong.to : undefined} autoFocus={k === 'to' && !answering && !start.to.length} end={k === 'to' ? <RoundButton glyph="down" label="Cc, Bcc and From" kind="plain" expanded={copies} onClick={() => setCopies(!copies)} /> : undefined} />;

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
  useEffect(() => { // (Add files is down in the bar)
    const el = page.current!, into = (e: FocusEvent) => { const to = e.target as HTMLElement; if (area.current?.contains(to) || to.getAttribute('aria-label') === 'Add files') on.current = { at: to, all: buttons() }; }, out = () => { setTimeout(() => { if (works(on.current?.at) && document.activeElement !== on.current!.at) on.current = null; }); };
    el.addEventListener('focusin', into); el.addEventListener('focusout', out); return () => { el.removeEventListener('focusin', into); el.removeEventListener('focusout', out); };
  }, []);
  useLayoutEffect(() => {
    const was = on.current, all = buttons(); if (!was) return; if (works(was.at)) { was.all = all; return; } on.current = null; const now = document.activeElement; if (now && now !== document.body && now !== was.at) return;
    const i = was.all.indexOf(was.at), of = named(was.at), foot = ['Add files', 'Send'].map((x) => [...page.current!.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === x)) as HTMLElement[];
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

  const reachable = d.to.length + d.cc.length + d.bcc.length > 0 || isAddress(typed.to.trim()), whose = under?.whose ?? 'their', forward = d.quote === 'forward', signs = !!signature && !signedAlready(d.text, signature), chosen = !!mine && mine !== addresses[0];
  const more: MenuItem[] = [{ label: told ? 'Change when you’re told' : 'Tell me if nobody answers', glyph: 'bell', onPick: () => setChasing(true) }, ...(signs ? [{ label: d.sign === false ? 'Put your signature back' : 'Leave your signature off', glyph: 'edit' as const, onPick: () => set({ sign: d.sign === false ? undefined : false }) }] : []), { label: 'Delete', glyph: 'bin', onPick: bin }];
  const shut = plans.state && (kept === '' || kept === 'Saved') ? plans.state : kept || undefined;
  return <DropArea onFiles={files} says="Drop to add them"><Pen title={title} inline={inline} ready={reachable && !!(d.text.trim() || d.subject.trim() || d.files.length || d.plan)} busy={busy} box={page} onClose={onClose} onSend={() => { void go(); }}
    over={(!!owned.data && !addresses.length || there && !error || error) && <>
      {!!owned.data && !addresses.length && (choose ? <Banner action={<Button href="/mail">Choose one</Button>}>You need an address of your own to send this.</Banner> : <Banner action={<Button href="/settings/connections">Connections</Button>}>Connect a mailbox to send this.</Banner>)}
      {there && !error && <Banner>{there === 'sent' ? 'The older InFlite has sent this. It’s in Sent.' : 'The older InFlite may have sent this. Look in Sent before you send it.'}</Banner>}
      {error && <Banner tone="bad">{error}</Banner>}</>}
    dock={<>{plans.slip}<PenBar marks={styling ? styleTools(marks, writer, links.ask) : undefined} state={note && going.length ? note : online.value ? shut : 'Offline'} all={[{ label: 'Text style', letter: 'style', on: styling, onPick: () => style(!styling) }, { label: 'Add files', glyph: 'attach', disabled: !online.value, items: [{ label: 'From this device', glyph: 'file', onPick: () => choosing.current!.click() }, { label: 'From your Library', glyph: 'library', onPick: () => pick(true) }] }, { label: 'Add a time', glyph: 'calendar', onPick: plans.open }, { label: 'More', glyph: 'more', items: more }]} /></>}>
    <PenLines>{field('to')}{copies && <>{field('cc')}{field('bcc')}</>}{from.length > 1 && (copies || chosen) && <Select label="From" value={mine!.address} options={from} onChange={(v) => set({ from: v })} />}</PenLines>
    {!(inline && answering) && <NameField label="Subject" placeholder="Subject" value={answering ? d.subject.replace(/^re:\s*/i, '') : d.subject} onInput={(v) => set({ subject: answering ? reSubject(v) : v })} maxLength={500} onEnter={() => writer.current?.focus()} />}
    <Editor label="Message" placeholder="Write your message" html={d.html || (d.text ? asParagraphs(d.text) : '')} writer={writer} onMarks={setMarks} onLink={links.ask} onInput={(html, text) => set({ html, text })} onFiles={files} onSend={() => { void go(); }} />
    {plans.card}
    <div ref={area}><Stack gap={2}>
      {d.files.map((f) => <PenFile key={f.id} name={plain(f.name)} out={`Take out ${plain(f.name)}`} onOut={() => { set({ files: now.current.files.filter((x) => x.id !== f.id) }); setWrong((w) => ({ ...w, files: undefined })); }}>{sizeName(f.size)}</PenFile>)}
      {going.filter((g) => !g.error).map((g) => <PenFile key={g.key} name={plain(g.name)} out={`Stop adding ${plain(g.name)}`} onOut={() => { g.stop.abort(); leave(g); }}><Progress label={g.getting ? 'Getting it from your Library' : g.done >= 1 ? 'Nearly there' : `${Math.round(g.done * 100)}% of ${sizeName(g.size)}`} value={g.getting ? undefined : g.done} /></PenFile>)}
      {going.filter((g) => g.error).map((g) => <Banner key={g.key} tone="bad" action={<Line><Button label={`Try again: ${plain(g.name)}`} onClick={() => { const again = { ...g, error: undefined, done: 0, getting: !!g.from, stop: new AbortController() }; fine(); patch(g, again); void put(again); }}>Try again</Button><Button label={`Leave out ${plain(g.name)}`} onClick={() => { fine(); leave(g); }}>Leave out</Button></Line>}>{`“${plain(g.name)}”: ${g.error}`}</Banner>)}
      {wrong.files ? <Banner tone="bad">{wrong.files}</Banner> : d.files.length + going.length > 2 || total > MOST / 2 ? <Text size={2} tone="mut">{`${count(d.files.length + going.length, 'file')}, ${sizeName(total)} of 18 MB`}</Text> : null}</Stack></div>
    {signs && d.sign !== false && <PenSign>{signature}</PenSign>}
    {d.reply && (d.quote === 'none' ? <PenUnder label={`Without ${whose} email underneath`} open={showing} onToggle={show}><Button kind="plain" onClick={() => { set({ quote: 'reply' }); show(false); }}>Put it back</Button></PenUnder> : <PenUnder label={`With ${whose} email underneath`} open={showing} onToggle={show}>{under?.text && <span>{under.text.length > 1500 ? `${under.text.slice(0, 1500).trimEnd()}…` : under.text}</span>}{forward ? !under?.text && <span>The whole of it goes with this.</span> : <Button kind="plain" onClick={() => { set({ quote: 'none' }); show(false); }}>Leave it out</Button>}</PenUnder>)}
    {told && <PenNote>{`You’ll be told ${told} if nobody answers.`}</PenNote>}{!online.value && <PenNote live>You’re offline. Send it now and it’ll go when you’re back.</PenNote>}
    <Files at={choosing} onPick={files} />
    {chasing && <ChaseSheet set={told ? d.chase : undefined} onClose={() => setChasing(false)} onPick={(at) => { set({ chase: at ?? undefined }); setChasing(false); }} />}
    {forgot && <Sheet title="Have you forgotten a file?" onClose={() => setForgot(false)} footer={<><Button onClick={() => { void go(true); }}>Send it anyway</Button><FileButton kind="go" multiple disabled={!online.value} onPick={(all) => { setForgot(false); files(all); }}>Add a file</FileButton></>}><Text>You mention a file, and there isn’t one.</Text>{!online.value && <Text size={2} tone="mut">Adding one needs a connection.</Text>}</Sheet>}
    {binning && <DeleteSheet n={1} onClose={() => setBinning(false)} onDelete={() => { setBinning(false); over.current = true; for (const g of going) g.stop.abort(); void binDraft(d.id, { was: d.was, line }); unplanned(d.plan); onClose(); }} />}{picking && <FilePick title="From your Library" own={false} reads most={MOST - total} several={(all) => { pick(false); fromLibrary(all); }} onClose={() => pick(false)} />}{links.sheet}{plans.sheet}</Pen></DropArea>;
}
const asParagraphs = (text: string) => text.split('\n').map((l) => `<p>${l.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!) || '<br>'}</p>`).join('');
