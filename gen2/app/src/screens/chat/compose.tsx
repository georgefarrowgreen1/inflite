// The box: writing, answering, changing what was said, and what goes with it. It's the only thing here that calls say(), edit() and later(). It stays
// where it is while something else has its place (`instead`), so that what's written is still there when that goes.
import type { ComponentChildren, TargetedKeyboardEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, ChatReply, EmojiPick, FileButton, Hidden, Line, RoundButton, Say, SendSplit, Text, say as tell, useNarrow } from '@inflite/ui';
import { changeLater, draft as keep, edit, here, later, say, type Card, type Chat, type Draft, type Later, type Put, type Them } from '../../chat/index.ts';
import { failed, kept } from '../../data.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { nowHere } from '../../parts/now.ts';
import { canRecord } from '../../parts/record.ts';
import { calledIn, count, listOf } from '../../parts/words.ts';
import { MakeCard } from './cards.tsx';
import { PickWhen, Waiting } from './later.tsx';
import { FromLibrary } from './library.tsx';
import { Going, UNREAD, UNREAD_ONCE, putsOf } from './photos.tsx';
import { Recording } from './voice.tsx';
import { FILES, LETTERS, atSaid, couldBe, first, moved, naming, type Named } from './words.ts';

/** Something that's been said, or will be, being put another way. `due`: when it goes. */
export interface Changing { id: string; t: string; at?: Named[]; due?: number }
export interface ComposeProps {
  chat: Chat; /** as it was left, here or on another device */ draft: Draft; waiting: Later[]; answering?: { id: string; who: string; text: string }; changing?: Changing; /** from the address: put in the box, and never sent */ fill?: string; onFilled(): void;
  /** what has the box's place just now */ instead?: ComponentChildren; onAnswering(id: string | undefined): void; /** it isn't being changed any more */ onDone(): void; /** Up in an empty box */ onEditLast(): void; onChangeLater(of: Later): void;
}
type Kind = Card['is'];
/** Send may be pressed again within this, in ms, by somebody who meant to press it once. */
const TWICE = 700;
/** The box itself, for whatever puts the cursor in it. */
export const boxHere = () => document.querySelector<HTMLTextAreaElement>('#pane textarea');
const sigOf = (d: Draft) => JSON.stringify([d.t, d.re ?? '', (d.files ?? []).map((f) => [f.id, f.alt, f.once]), d.at?.length ? d.at : 0]), EMPTY = sigOf({ t: '' });
/** Words, with the names in them. */
interface Words { t: string; at: Named[] }
/** One after the other, on a line of its own, each with its names. */
const both = (a: Words, b: Words): Words => !a.t.trim() ? b : !b.t.trim() ? a : { t: `${a.t}\n${b.t}`, at: [...a.at, ...b.at.map((n) => ({ ...n, from: n.from + a.t.length + 1, to: n.to + a.t.length + 1 }))] };
/** What's true of a box at this moment, for what's heard outside of drawing it. `kept` is what this device has of it. `loaded`: it's known what was being written. `aside`: put by while something else is changed. */
interface Box extends Words { files: Put[]; re?: string; kept: string | null; loaded: boolean; aside: Words | null; caret: number | null; sending: number; draw(t: string): void; strip(all: Put[]): void; reply(to: string | undefined): void }
/** Those with something that's still being made ready to go. Whoever comes back to one meanwhile goes on with that box: what's kept is still what's on its way. */
const going = new Map<string, Box>();

export function Compose({ chat, draft, waiting, answering, changing, fill, onFilled, instead, onAnswering, onDone, onEditLast, onChangeLater }: ComposeProps) {
  const id = chat.id, re = answering?.id, group = chat.kind === 'group', narrow = useNarrow(), had = useRef(draft).current, start = useRef<Draft>(chat.draft ? draft : { t: '' }).current, there = useRef(going.get(id));
  /** something's just gone, or a change to it has */ const [went, setWent] = useState<{ is: 'said' | 'changed' } | null>(null); useEffect(() => { if (!went) return; const w = setTimeout(() => setWent(null), TWICE); return () => clearTimeout(w); }, [went]);
  const [t, write] = useState(there.current?.t ?? start.t), [files, putFiles] = useState<Put[]>(there.current?.files ?? start.files ?? []), [more, show] = useState(false), [emoji, pickEmoji] = useState(false), [asked, name] = useState<{ from: number; q: string } | null>(null), [nth, setNth] = useState(0), [rec, record] = useState(false), [card, make] = useState<Exclude<Kind, 'item'> | null>(null), [library, look] = useState(false), [when, choose] = useState(false), [busy, wait] = useState(0), [unkept, miss] = useState(false), [enters, setEnters] = useState(true);
  // (one that's been sent may still be said to be what's being written, for a moment, unless there's known to be nothing)
  const x = useRef<Box>(there.current ?? { t: start.t, files: start.files ?? [], at: start.at ?? [], re: start.re ?? re, kept: sigOf(start), loaded: !chat.draft || sigOf(start) !== EMPTY, aside: null, caret: null, sending: 0, draw: write, strip: putFiles, reply: onAnswering }).current; x.draw = write; x.strip = putFiles; x.reply = onAnswering;
  const set = (v: string, at = moved(x.at, x.t, v)) => { x.t = v; x.at = at; x.draw(v); }, setFiles = (all: Put[]) => { x.files = all; x.strip(all); }, answer = (to: string | undefined) => { x.re = to; x.reply(to); }, mine = (): Words => x.aside ?? { t: x.t, at: x.at }, put = (w: Words) => { if (x.aside) x.aside = w; else set(w.t, w.at); };
  if (!there.current) x.re = re; useLayoutEffect(() => { if (there.current) { there.current = undefined; onAnswering(x.re); } }, []);
  const now = (): Draft => { const { t, at } = mine(); return { t, ...(x.re ? { re: x.re } : {}), ...(x.files.length ? { files: x.files } : {}), ...(at.length ? { at } : {}) }; };

  /* ---- kept as it's written ---- */
  const save = () => { const d = now(), sig = sigOf(d); /* (what's being sent is still wanted there: its files are let go of with it) */ if (!x.loaded || x.sending || sig === x.kept) return; x.kept = sig; void keep(id, d).then(() => miss(false), (e) => { if (x.kept === sig) x.kept = null; miss(true); if (d.files || failed(e).code === 'too_big') tell(failed(e).message); }); };
  useEffect(() => { const w = setTimeout(save, 400); return () => clearTimeout(w); }, [t, files, re, changing?.id]);
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') save(); }; document.addEventListener('visibilitychange', hide); addEventListener('beforeunload', save); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', save); save(); }; }, []);
  // (it's read a moment after the chat is, and again when it's been written on another device. What's being written here is never lost to it)
  useLayoutEffect(() => {
    if (draft === had || x.sending && x.loaded) return; const sig = sigOf(draft), theirs = () => { set(draft.t, draft.at ?? []); setFiles(draft.files ?? []); answer(draft.re); x.kept = sig; };
    if (!x.loaded) { x.loaded = true; const { t, at, files } = x; theirs(); if (files.length) setFiles([...x.files, ...files]); if (t) { const w = both(x, { t, at }); set(w.t, w.at); } } else if (!x.aside && sig !== x.kept && sigOf(now()) === x.kept) theirs();
  }, [draft]);
  // (or there's nothing to read, though there was)
  useEffect(() => { if (x.loaded) return; const w = setTimeout(() => { x.loaded = true; save(); fillIn(); }, 1500); return () => clearTimeout(w); }, []);
  const fillIn = () => { if (!fill || !x.loaded) return; const w = mine(); if (w.t.trim() !== fill.trim()) put(both(w, { t: fill, at: [] })); onFilled(); }; useLayoutEffect(fillIn, [fill, draft]);
  useEffect(() => { const coarse = matchMedia('(pointer: coarse)').matches; setEnters(!coarse); void kept.get<boolean>('chat.enter').then((v) => { if (typeof v === 'boolean') setEnters(v); }, () => {}); }, []);
  useInHand(busy > 0);

  /* ---- the cursor ---- */
  useLayoutEffect(() => { const c = x.caret, b = boxHere(); if (c === null || !b) return; x.caret = null; b.setSelectionRange(c, c); });
  // (they may have gone to something else in that moment, a message's menu say, and that would shut if the box took the cursor from it)
  const elsewhere = (was: Element | null) => { const on = document.activeElement; return !!on && on !== document.body && on !== was && !on.closest('.i-chat-bar'); };
  const goTo = (at = x.t.length) => { x.caret = at; const was = document.activeElement; requestAnimationFrame(() => { if ((!was || was.isConnected) && elsewhere(was)) { x.caret = null; return; } const b = boxHere(); b?.focus(); if (x.caret !== null) { b?.setSelectionRange(x.caret, x.caret); x.caret = null; } }); };
  const insert = (s: string) => { const b = boxHere(), from = b?.selectionStart ?? x.t.length, to = b?.selectionEnd ?? from; set(x.t.slice(0, from) + s + x.t.slice(to)); x.caret = from + s.length; };
  // (what they were writing is put by while something else is changed, and comes back after)
  useLayoutEffect(() => { if (changing) { x.aside ??= { t: x.t, at: x.at }; set(changing.t, changing.at ?? []); show(false); goTo(); } else if (x.aside) { const { t, at } = x.aside; x.aside = null; set(t, at); } }, [changing?.id]);
  // (whatever had its place took the cursor with it)
  const shut = !!instead, was = useRef(shut); useLayoutEffect(() => { const opened = was.current && !shut; was.current = shut; if (opened && (!document.activeElement || document.activeElement === document.body) && !matchMedia('(pointer: coarse)').matches) goTo(); }, [shut]);

  /* ---- sending ---- */
  const over = t.length - LETTERS, some = !!t.trim() || !changing && files.length > 0, can = some && over <= 0;
  /** (nothing's kept while something's on its way: until it's there, its files are only wanted here) */
  const hold = () => { x.sending++; going.set(id, x); wait((n) => n + 1); }, letUp = () => { if (!--x.sending) going.delete(id); wait((n) => n - 1); x.kept = null; save(); };
  /** Does it with what's in the box, which is empty at once. What couldn't be sent is put back, before whatever's been written since. */
  const off = async (go: (d: Draft) => Promise<unknown>) => {
    const d = now(); setWent({ is: 'said' }); set('', []); setFiles([]); answer(undefined); show(false); name(null); here(id, true, false); hold();
    try { await go(d); } catch (e) { tell(failed(e).message); put(both({ t: d.t, at: d.at ?? [] }, mine())); setFiles([...d.files ?? [], ...x.files]); if (!x.re) answer(d.re); } letUp();
  };
  const send = async () => {
    if (!some) return; if (over > 0) return tell(`That’s ${count(over, 'letter')} too long. Send it in two.`); if (!changing) return off((d) => say(id, d));
    const what: Draft = { t: x.t, ...(x.at.length ? { at: x.at } : {}) }; setWent({ is: 'changed' }); if (what.t === changing.t) return onDone(); wait((n) => n + 1);
    try { await (changing.due === undefined ? edit(changing.id, what) : changeLater(changing.id, { what })); onDone(); } catch (e) { tell(failed(e).message); } wait((n) => n - 1);
  };
  const sendAt = async (due: number) => {
    choose(false); if (over > 0) return tell(`That’s ${count(over, 'letter')} too long. Send it in two.`); const done = () => tell(`It’ll go ${/^\d\d:/.test(atSaid(due, nowHere())) ? 'at ' : ''}${atSaid(due, nowHere())}`); if (!changing) return off((d) => later(id, d, due).then(done));
    try { await changeLater(changing.id, { what: { t: x.t, ...(x.at.length ? { at: x.at } : {}) }, due }); done(); onDone(); } catch (e) { tell(failed(e).message); }
  };
  /** Something that goes as soon as it's made. What's in the box stays there, but not what it answers. A recording that couldn't be sent goes in the strip: it can't be made again. */
  const straight = async (d: Omit<Draft, 't'>) => { const to = x.re; setWent({ is: 'said' }); answer(undefined); hold(); try { await say(id, { t: '', ...(to ? { re: to } : {}), ...d }); } catch (e) { tell(failed(e).message); setFiles([...x.files, ...d.files ?? []]); if (!x.re) answer(to); } letUp(); };

  /* ---- what goes with it ---- */
  const add = async (all: File[], as?: 'once' | 'file') => {
    const was = document.activeElement; show(false); const { puts, said } = putsOf(all, { had: x.files.length, ...(as === 'file' ? { as } : as === 'once' ? { once: true } : {}) }); if (said) tell(said);
    for (const p of puts) {
      if (p.kind === 'photo') try { (await createImageBitmap(p.file)).close(); } catch { tell(p.once ? UNREAD_ONCE : UNREAD, () => { void add([p.file as File], 'file'); }, 'Send it as a file'); continue; }
      setFiles([...x.files, p].slice(0, FILES));
    } if (!elsewhere(was)) goTo(x.caret ?? boxHere()?.selectionStart ?? undefined);
  };
  const pasted = (e: ClipboardEvent) => { const all = [...e.clipboardData?.files ?? []]; /* (words copied from a document come with a picture of themselves) */ if (!all.length || changing || e.clipboardData!.types.includes('text/plain')) return; e.preventDefault(); void add(all); };

  /* ---- names ---- */
  const could = group && asked ? couldBe(chat.people, asked.q) : [], nameOf = (p: Them) => calledIn(chat.people, p.account) ?? first(p.name);
  const input = (v: string) => { set(v); const b = boxHere(); name(group ? naming(v, b?.selectionStart ?? v.length) : null); setNth(0); if (!changing) here(id, true, !!v.trim()); };
  const callOn = (p: Them) => { const from = asked!.from, to = from + 1 + asked!.q.length, said = `@${nameOf(p)}`, v = `${x.t.slice(0, from)}${said} ${x.t.slice(to).replace(/^ /, '')}`; set(v, [...moved(x.at, x.t, v), { who: p.account, from, to: from + said.length }].sort((a, b) => a.from - b.from)); name(null); goTo(from + said.length + 1); };

  const key = (e: TargetedKeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (e.isComposing) return false; const plain = !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey, stop = () => { e.preventDefault(); return true; };
    if (could.length && plain) { const p = could[Math.min(nth, could.length - 1)]!; if (e.key === 'Enter' || e.key === 'Tab') { callOn(p); return stop(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { setNth((nth + (e.key === 'ArrowDown' ? 1 : could.length - 1)) % could.length); return stop(); } if (e.key === 'Escape') { name(null); return stop(); } }
    if (e.key === 'Escape') { if (more) show(false); else if (changing) onDone(); else if (re) answer(undefined); else document.querySelector<HTMLElement>('#pane')?.focus({ preventScroll: true }); return stop(); }
    if (e.key === 'ArrowUp' && plain && !x.t && !files.length && !changing) { onEditLast(); return stop(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { void send(); return stop(); } return e.key === 'Enter' && !enters;
  };
  // (they're put away by the button that brought them, by Escape, or by choosing one)
  const kinds: [Exclude<Kind, 'item'>, string, 'day' | 'clock' | 'note' | 'locate'][] = [['event', 'An event', 'day'], ['times', 'Find a time', 'clock'], ['note', 'A note', 'note'], ['place', 'A place', 'locate']], /* (the button that brought them has the cursor by the time a sheet opens, as these have gone when it's shut) */ offer = (go: () => void) => () => { document.querySelector<HTMLElement>('#pane .i-chat-bar [aria-expanded="true"]')?.focus(); show(false); go(); };
  const sheets = <>{card && <MakeCard is={card} onDone={(c) => { make(null); void straight({ card: c }); }} onClose={() => make(null)} />}{library && <FromLibrary room={FILES - files.length} onDone={(all) => { look(false); setFiles([...x.files, ...all].slice(0, FILES)); }} onClose={() => look(false)} />}{when && <PickWhen was={changing?.due} onPick={(due) => { void sendAt(due); }} onClose={() => choose(false)} />}</>;
  // (on a phone it's where Send will be, once there's something to send: with both there'd be no room for what the box is for. It isn't there until a moment after something's gone: Send pressed twice would begin a recording, and nor can what was put by be sent by a second press of Save)
  const mic = !some && !changing && canRecord() && <RoundButton glyph="mic" kind="plain" label="Make a recording" onClick={() => record(true)} />;
  if (rec) return <Recording onDone={(put) => { record(false); void straight({ files: [put] }); }} onClose={() => { record(false); goTo(); }} />;
  if (instead) return <>{instead}{sheets}</>;
  return <>
    {!changing && <Waiting all={waiting} onChange={onChangeLater} />}
    {!group && chat.people[0]?.came === false && <Text size={2} tone="mut">{`${first(chat.name)} hasn’t opened the new InFlite yet. What you send will be there when they do.`}</Text>}
    {changing ? <Line spread><Text size={2} strong live>{changing.due === undefined ? 'Changing what you said' : 'Changing what goes later'}</Text><Button onClick={onDone}>Leave it as it was</Button></Line> : answering && <ChatReply who={answering.who} text={answering.text} onClose={() => { answer(undefined); goTo(); }} />}
    {!changing && files.length > 0 && <Going all={files} onChange={setFiles} />}{over > 0 && <Text size={2} tone="bad" live>{`${count(over, 'letter')} too many. Send it in two.`}</Text>}
    {more && !changing && <Line><FileButton glyph="image" accept="image/*,video/*" multiple onPick={(f) => { void add(f); }}>Photos and videos</FileButton>{matchMedia('(pointer: coarse)').matches && <FileButton glyph="image" accept="image/*" capture="environment" onPick={(f) => { void add(f); }}>Camera</FileButton>}<FileButton glyph="eye" accept="image/*" onPick={(f) => { void add(f.slice(0, 1), 'once'); }}>Photo, seen once</FileButton><FileButton glyph="file" multiple onPick={(f) => { void add(f, 'file'); }}>File</FileButton><Button glyph="library" onClick={offer(() => look(true))}>From your Library</Button>{canRecord() && <Button glyph="mic" onClick={offer(() => record(true))}>Recording</Button>}{kinds.map(([is, label, glyph]) => <Button key={is} glyph={glyph} onClick={offer(() => make(is))}>{label}</Button>)}</Line>}
    {could.length > 0 && <Line>{could.map((p, i) => <Button key={p.account} pressed={i === nth} label={`Name ${p.name}`} onClick={() => callOn(p)}>{p.name}</Button>)}</Line>}<Hidden live>{could.length ? `${listOf(could.map((p) => p.name))}. Enter for ${could[Math.min(nth, could.length - 1)]!.name}` : ''}</Hidden>
    <Say label={`Message ${chat.name}`} placeholder={group ? 'Message' : `Message ${first(chat.name)}`} value={t} onInput={input} onSend={() => { void send(); }} kept={!unkept && !changing} ready={some} onKeyDown={key} onPaste={pasted} onDrop={changing ? undefined : (e) => { void add([...e.dataTransfer?.files ?? []]); }}
      start={changing ? undefined : <RoundButton glyph={more ? 'close' : 'plus'} kind="plain" label={more ? 'Put these away' : 'Add something'} expanded={more} onClick={() => show(!more)} />}
      end={<>{(!narrow || !some) && <RoundButton glyph="emoji" kind="plain" label="Choose an emoji" popup="dialog" expanded={emoji} onClick={() => pickEmoji(!emoji)} />}{!narrow && mic}</>}
      sendEnd={changing ? <>{changing.due !== undefined && <RoundButton glyph="clock" kind="plain" label="Change when it goes" onClick={() => choose(true)} />}<RoundButton glyph="check" kind="go" label="Save the change" type="submit" disabled={!can} /></> : some ? <SendSplit disabled={!can || went?.is === 'changed'} onSend={() => { void send(); }} onLater={() => choose(true)} /> : narrow && !went && mic || undefined} />
    {emoji && <EmojiPick onPick={insert} onClose={() => pickEmoji(false)} />}{sheets}</>;
}
