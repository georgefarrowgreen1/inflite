// What the list, the open message and the page for writing share: whose addresses these are, what's in the list now, the
// keys, and the few things every one of them can do to a conversation.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Glyph, Line, Row, Rows, Sheet, Stack, Switch, Text, KeyNames, type GlyphName } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { items, kept, me, onLive, useRoute } from '../../data.ts';
import { KEYS, keyOf, laterSaid, laters, type Box, type Doing, type Key } from '../../parts/mail.ts';
import { nowHere, useNow } from '../../parts/now.ts';
import { dayAt, instantOn, isDay } from '../../parts/words.ts';

/** This person's own addresses, the main one first. */
export function useOwn() { const r = useRoute('mail.addresses', me.value ? {} : null, { fresh: 60e3 }), all = [...r.data?.addresses ?? []].sort((a, b) => Number(b.main) - Number(a.main)); return { route: r, all, own: all.map((a) => a.address), domain: r.data?.domain ?? '', /** an InFlite address can be chosen. A server that doesn't say hasn't opened it */ choose: r.data?.choose === true }; }
/** The conversations in the list as it's shown, so that the open one knows what comes next. */
export const inList = signal<string[]>([]);
/** The items on this device that came from mail. */
export function useFromMail(): Item[] {
  const [all, set] = useState<Item[]>([]);
  useEffect(() => { let on = true; const look = () => { void items.all((i) => i.source === 'mail').then((x) => { if (on) set(x); }, () => {}); }; look(); let t: ReturnType<typeof setTimeout> | undefined; const stop = onLive((n) => { if (n.t === 'changed' && n.kind === 'items') { clearTimeout(t); t = setTimeout(look, 500); } }); return () => { on = false; clearTimeout(t); stop(); }; }, []);
  return all;
}

export const DOES: Record<Doing, { label: string; glyph: GlyphName }> = { archive: { label: 'Archive', glyph: 'archive' }, inbox: { label: 'Move to inbox', glyph: 'mail' }, later: { label: 'Later', glyph: 'clock' }, bin: { label: 'Bin', glyph: 'bin' }, spam: { label: 'Spam', glyph: 'spam' }, unread: { label: 'Mark as unread', glyph: 'mail' }, read: { label: 'Mark as read', glyph: 'check' } };
/** What it's called in this box: what's moved to the inbox from Spam wasn't spam. */
export const doesIn = (w: Doing, box: Box) => w === 'bin' && box === 'drafts' ? 'Delete' : w !== 'inbox' ? DOES[w].label : box === 'spam' ? 'Not spam' : DOES.inbox.label;

/** When it should come back: a few sensible times, or any other. */
export function LaterSheet({ n, set: had, onPick, onClose }: { n: number; /** when it's waiting for already */ set?: string; onPick: (at: string | null, said: string) => void; onClose: () => void }) {
  const { now, zone, today } = useNow(), [own, setOwn] = useState(false), [day, setDay] = useState(today), [time, setTime] = useState('18:00'), [wrong, setWrong] = useState('');
  const pick = (at: string) => { const t = nowHere(); if (Date.parse(at) <= t.now) return setWrong('Choose a time that’s still to come.'); onPick(at, laterSaid(at, t.now, t.zone)); };
  return <Sheet title={n === 1 ? 'Later' : `Put ${n} off until later`} onClose={onClose} footer={own ? <Button kind="go" onClick={() => { if (!isDay(day) || !/^\d\d:\d\d$/.test(time)) setWrong('Choose a day and a time.'); else pick(instantOn(zone, day, time)); }}>Put it off</Button> : undefined}>
    <Text tone="mut">{n === 1 ? 'It leaves your inbox and comes back when you say.' : 'They leave your inbox and come back when you say.'}</Text>
    {!own ? <Rows>{laters(now, zone).map((l) => <Row key={l.id} lead={<Glyph name="clock" />} title={l.label} detail={l.say} onOpen={() => pick(l.at)} />)}<Row lead={<Glyph name="day" />} title="Choose a time" onOpen={() => setOwn(true)} />{had && <Row lead={<Glyph name="mail" />} title="Back to the inbox now" detail={`Waiting until ${laterSaid(had, now, zone)}`} onOpen={() => onPick(null, '')} />}</Rows>
      : <Stack gap={3}><Field label="Day" type="date" value={day} min={dayAt(zone, now)} onInput={(v) => { setDay(v); setWrong(''); }} autoFocus /><Field label="Time" type="time" value={time} onInput={(v) => { setTime(v); setWrong(''); }} error={wrong} /></Stack>}</Sheet>;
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
