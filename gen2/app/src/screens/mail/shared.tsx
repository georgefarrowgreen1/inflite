// What the list, the open message and the page for writing share: whose addresses these are, what's in the list now, the
// keys, and the few things every one of them can do to a conversation.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Glyph, Line, Row, Rows, Sheet, Stack, Switch, Text, KeyNames, say, type GlyphName } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { CallFailed, call, failed, items, kept, me, onLive, online, refresh, useRoute } from '../../data.ts';
import { KEYS, chases, keyOf, laterSaid, laters, plain, shortName, toldSaid, type Act, type Box, type Key, type Later, type Who } from '../../parts/mail.ts';
import { nowHere, useNow } from '../../parts/now.ts';
import { flush } from '../../parts/post.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { count, dayAt, instantOn, isDay } from '../../parts/words.ts';

/** This person's own addresses, the main one first. */
export function useOwn() { const r = useRoute('mail.addresses', me.value ? {} : null, { fresh: 60e3 }), all = [...r.data?.addresses ?? []].sort((a, b) => Number(b.main) - Number(a.main)); return { route: r, all, own: all.map((a) => a.address), domain: r.data?.domain ?? '', /** an InFlite address can be chosen. A server that doesn't say hasn't opened it */ choose: r.data?.choose === true, /** why it can't be yet */ wait: r.data?.wait }; }
/** The conversations in the list as it's shown, so that the open one knows what comes next. */
export const inList = signal<string[]>([]);
/** Someone followed an old link to a conversation that isn't there any more: the list says so. */
export const lost = signal(false);
/** What to call whoever a letter's from, in a button or a sentence: someone by their first name, and anything that isn't a person by all of it. */
export const callThem = (w: Who, whole: boolean) => { const name = whole ? plain(w.name) || plain(w.address) : shortName(w); return name.length > 40 ? `${name.slice(0, 39).trimEnd()}…` : name || 'them'; };
/** The items on this device that came from mail, once there's something `found` to look for: they can be a while reaching it. */
export function useFromMail(found: boolean): Item[] {
  const [all, set] = useState<Item[]>([]);
  useEffect(() => { if (!found) return; let on = true; const look = () => { void items.all((i) => i.source === 'mail').then((x) => { if (on) set(x); }, () => {}); }, late = () => { void items.fetch().then(look); }; look(); late(); let t: ReturnType<typeof setTimeout> | undefined; const stop = onLive((n) => { if (n.t === 'changed' && n.kind === 'items') { clearTimeout(t); t = setTimeout(late, 500); } }); return () => { on = false; clearTimeout(t); stop(); }; }, [found]);
  return all;
}

export const DOES: Record<Act, { label: string; glyph: GlyphName }> = { archive: { label: 'Archive', glyph: 'archive' }, inbox: { label: 'Move to inbox', glyph: 'mail' }, later: { label: 'Later', glyph: 'clock' }, bin: { label: 'Bin', glyph: 'bin' }, spam: { label: 'Spam', glyph: 'spam' }, unread: { label: 'Mark as unread', glyph: 'mail' }, read: { label: 'Mark as read', glyph: 'check' }, flag: { label: 'Flag', glyph: 'flag' }, unflag: { label: 'Take the flag off', glyph: 'flag' }, chase: { label: 'Tell me if nobody answers', glyph: 'bell' } };
/** What it's called in this box: what's moved to the inbox from Spam wasn't spam, and from the Bin it goes back where it was. */
export const doesIn = (w: Act, box: Box) => w === 'bin' && box === 'drafts' ? 'Delete' : w !== 'inbox' ? DOES[w].label : box === 'spam' ? 'Not spam' : box === 'bin' ? 'Put back' : DOES.inbox.label;
/** These change how a conversation is, not where: it stays on the screen. */
export const STAYS: ReadonlySet<Act> = new Set<Act>(['read', 'unread', 'flag', 'unflag', 'chase']);

/** One of a few sensible times, or any other. `had`: the way to have none at all. */
function WhenSheet({ title, says, times, go, had, said, onPick, onClose }: { title: string; says: string; times: (now: number, zone: string) => Later[]; /** the button for a time of their own */ go: string; had?: { title: string; detail: string; glyph: GlyphName }; said: (at: string, now: number, zone: string) => string; onPick: (at: string | null, said: string) => void; onClose: () => void }) {
  const { now, zone, today } = useNow(), [own, setOwn] = useState(false), [day, setDay] = useState(today), [time, setTime] = useState('18:00'), [wrong, setWrong] = useState('');
  const pick = (at: string) => { const t = nowHere(); if (Date.parse(at) <= t.now) return setWrong('Choose a time that’s still to come.'); onPick(at, said(at, t.now, t.zone)); }, chosen = () => { if (!isDay(day) || !/^\d\d:\d\d$/.test(time)) setWrong('Choose a day and a time.'); else pick(instantOn(zone, day, time)); };
  return <Sheet title={title} onClose={onClose} footer={own ? <Button kind="go" onClick={chosen}>{go}</Button> : undefined}><Text tone="mut">{says}</Text>
    {!own ? <Rows>{times(now, zone).map((l) => <Row key={l.id} lead={<Glyph name="clock" />} title={l.label} detail={l.say} onOpen={() => pick(l.at)} />)}<Row lead={<Glyph name="day" />} title="Choose a time" onOpen={() => setOwn(true)} />{had && <Row lead={<Glyph name={had.glyph} />} title={had.title} detail={had.detail} onOpen={() => onPick(null, '')} />}</Rows>
      : <Stack gap={3}><Field label="Day" type="date" value={day} min={dayAt(zone, now)} onInput={(v) => { setDay(v); setWrong(''); }} autoFocus /><Field label="Time" type="time" value={time} onInput={(v) => { setTime(v); setWrong(''); }} error={wrong} /></Stack>}</Sheet>;
}
/** When it should come back. */
export function LaterSheet({ n, set: had, onPick, onClose }: { n: number; /** when it's waiting for already */ set?: string; onPick: (at: string | null, said: string) => void; onClose: () => void }) {
  const { now, zone } = useNow(); return <WhenSheet title={n === 1 ? 'Later' : `Put ${n} off until later`} says={n === 1 ? 'It leaves your inbox and comes back when you say.' : 'They leave your inbox and come back when you say.'} times={laters} go="Put it off" had={had ? { title: 'Back to the inbox now', detail: `Waiting until ${laterSaid(had, now, zone)}`, glyph: 'mail' } : undefined} said={laterSaid} onPick={onPick} onClose={onClose} />;
}
/** When to say that nobody has answered. */
export function ChaseSheet({ set: had, onPick, onClose }: { /** when they'd be told as it is */ set?: string; onPick: (at: string | null, said: string) => void; onClose: () => void }) {
  const { now, zone } = useNow(); return <WhenSheet title="If nobody answers" says="InFlite tells you then, and puts it back in your inbox. If someone answers first, it says nothing." times={chases} go="Tell me then" had={had ? { title: 'Don’t tell me', detail: `Now it’s ${toldSaid(had, now, zone)}`, glyph: 'bell' } : undefined} said={toldSaid} onPick={onPick} onClose={onClose} />;
}

/* ---- for good ---- */
/** Asks before anything goes for good, and says so if it couldn't. Only InFlite can do it, so it needs a connection. */
function ForGood({ title, says, all, go, onDone, onClose }: { title: string; says: string; all: boolean; /** says how many have gone as it goes, so that a try that's cut short isn't forgotten by the next */ go: (gone: (n: number) => void) => Promise<void>; onDone?: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), it = all ? 'them' : 'it', gone = useRef(0);
  // (whatever's just been put back gets there first, or it would go with the rest)
  const now = async () => { setBusy(true); setWrong(''); try { await flush(); await go((n) => { gone.current += n; }); const n = gone.current; say(n ? `${count(n, 'conversation')} deleted` : 'There was nothing left to delete'); onDone?.(); onClose(); } catch (e) { setWrong(failed(e).message); setBusy(false); } finally { void refresh((_, s) => s === 'mail'); } };
  return <Sheet title={title} onClose={onClose} footer={<><Button onClick={onClose}>Keep {it}</Button><Button kind="bad" disabled={busy || !online.value} onClick={() => { void now(); }}>{busy ? 'Deleting' : `Delete ${it}`}</Button></>}><Text>{says}</Text><NeedsConnection />{wrong && <Text tone="bad" live>{wrong}</Text>}</Sheet>;
}
/** Everything that was in the Bin, or in Spam, when they looked. `n`: how many, when that's known. */
export function EmptySheet({ box, n, until, onClose }: { box: 'bin' | 'spam'; n: number | null; until: string; onClose: () => void }) {
  // (however many asks that takes: each says whether there's more, and what couldn't be reached to empty)
  const go = async (gone: (n: number) => void) => { for (let i = 0; i < 100; i++) { const r = await call('mail.empty', { body: { box, until } }); gone(r.count); if (r.missing[0]) throw new CallFailed('source_down', r.missing[0].message); if (!r.more) break; } };
  return <ForGood title={box === 'bin' ? 'Empty the Bin?' : 'Empty Spam?'} says={n === 1 ? 'Delete the conversation in it for good? Nobody can bring it back.' : `Delete ${n === null ? 'every conversation in it' : count(n, 'conversation')} for good? Nobody can bring them back.`} all={n !== 1} go={go} onClose={onClose} />;
}
/** One, or those chosen, from the Bin or Spam. */
export function EraseSheet({ ids, onDone, onClose }: { ids: string[]; onDone?: () => void; onClose: () => void }) {
  const left = useRef(ids), go = async (gone: (n: number) => void) => { while (left.current.length) { await call('mail.erase', { params: { id: left.current[0]! } }).catch((e) => { if (failed(e).code !== 'not_found') throw e; }); left.current = left.current.slice(1); gone(1); } };
  return <ForGood title="Delete for good?" says={ids.length === 1 ? 'Nobody can bring it back.' : `${count(ids.length, 'conversation')} will go. Nobody can bring them back.`} all={ids.length !== 1} go={go} onDone={onDone} onClose={onClose} />;
}

/* ---- the keyboard ---- */
const KEEP = 'mail.keys', keysOn = signal(true); void kept.get<boolean>(KEEP).then((v) => { if (v === false) keysOn.value = false; }, () => {});
/** Hears Mail's keys while nothing's being written and no sheet is open. `on` says whether it did something with one. */
export function useKeys(on: (key: Key) => boolean) {
  const hear = useRef(on); hear.current = on;
  useEffect(() => { const down = (e: KeyboardEvent) => { if (!keysOn.peek() || e.defaultPrevented || e.repeat && keyOf(e) !== 'next' && keyOf(e) !== 'before') return; const t = e.target as Element | null; if (t?.closest('input, textarea, select, [contenteditable], dialog, [role="menu"]') || document.querySelector('dialog[open]')) return; const k = keyOf(e); if (k && hear.current(k)) e.preventDefault(); }; document.addEventListener('keydown', down); return () => document.removeEventListener('keydown', down); }, []);
}
export function KeysSheet({ onClose }: { onClose: () => void }) {
  return <Sheet title="Keys for Mail" onClose={onClose}><Line spread><Text>Use these keys</Text><Switch label="Use these keys" on={keysOn.value} onChange={(v) => { keysOn.value = v; void kept.set(KEEP, v); }} /></Line>
    <Rows>{[...KEYS.map(([k, , says]) => [k, says] as const), ['Esc', 'Close the open message'] as const].map(([k, says]) => <Row key={k} title={says} end={<KeyNames keys={[k]} />} />)}</Rows></Sheet>;
}
/** Puts the cursor on a line of the list, or the list itself: what it was on has just gone. */
export function focusOn(id: string | null) { requestAnimationFrame(() => requestAnimationFrame(() => { const at = document.activeElement; if (at && at !== document.body && at.isConnected && !at.closest('dialog')) return; (id && document.querySelector<HTMLElement>(`#main a[href="${CSS.escape(`/mail/${encodeURIComponent(id)}`)}"]`) || document.querySelector<HTMLElement>('#main'))?.focus({ preventScroll: true }); })); }
