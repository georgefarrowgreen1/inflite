// How someone likes things: three that InFlite checks itself, and lines in their own words, which every assistant they let in is told. And the
// page where a line an assistant suggested is remembered or not, which is the only place it can be.
import { useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Asker, Button, Detail, Field, Glyph, Grid, Heed, Label, Line, Row, Rows, Select, Sheet, Stack, Text, Thing, Whole, say } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../data.ts';
import { go, useTitle, type ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { DAYS, beforeSaid, byOf, clearSaid, heedSaid, onceSaid, roomSaid, suggestedSaid, type LikeTimes, type Waits } from '../parts/likes.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useNow } from '../parts/now.ts';
import { Page } from '../parts/page.tsx';
import { NeedsConnection, Ready } from '../parts/state.tsx';

type Words = AnswerOf<'likes.get'>['words'][number];
export const LONG = 200; const LIST = '/settings/likes', again = () => refresh((n) => n === 'likes.get' || n === 'likes.waiting');
export default function Likes({ params }: ScreenProps) { return params.like ? <Suggested key={params.like} id={params.like} /> : <Mine />; }

/* ---- what they've said ---- */
const Go = () => <Glyph name="next" />;
function Mine() {
  useTitle('How I like things'); const all = useRoute('likes.get', {}), waiting = useRoute('likes.waiting', {}, { keep: false }).data?.waiting ?? [], { now, zone } = useNow(), [open, set] = useState<'before' | 'room' | 'clear' | 'add' | Words | null>(null), shut = () => set(null);
  return <Detail title="How I like things" lead="Every assistant you let in is told"><Ready of={all} what="How you like things" lines={5}>{({ times, words }) => <Stack gap={5}>
    {waiting.length > 0 && <div><Label>Suggested</Label><Rows>{waiting.map((w) => <Row key={w.id} wrap title={w.say} detail={suggestedSaid(w, zone, now)} end={<Go />} href={`/ask/like/${w.id}`} />)}</Rows></div>}
    <div><Label>InFlite checks these itself</Label><Rows>
      <Thing glyph="clock" title="Nothing before" end={<><b>{beforeSaid(times.before)}</b><Go /></>} onOpen={() => set('before')} />
      <Thing glyph="pause" title="Room between things" end={<><b>{roomSaid(times.room)}</b><Go /></>} onOpen={() => set('room')} />
      {/* (one that's short is at the end of its line, as the others are, and more are under it) */}
      {times.clear.length === 1 && onceSaid(times.clear[0]!).length < 18 ? <Thing glyph="sun" title="Keep clear" end={<><b>{onceSaid(times.clear[0]!)}</b><Go /></>} onOpen={() => set('clear')} /> : <Thing wrap glyph="sun" title="Keep clear" detail={clearSaid(times.clear)} end={<Go />} onOpen={() => set('clear')} />}</Rows></div>
    <div><Label>In your words</Label><Stack gap={3}>{words.length > 0 ? <Rows>{words.map((w) => <Row key={w.id} wrap title={w.say} detail={w.by === 'person' ? 'You wrote it' : `${byOf(w)} suggested it, and you said yes`} end={<Go />} onOpen={() => set(w)} />)}</Rows> : <Text tone="mut">Nothing yet. Say anything you’d tell someone who was planning your week.</Text>}<Button kind="go" wide onClick={() => set('add')}>Add one</Button></Stack></div>
    <Text size={2} tone="mut">These say what you like. They never let an assistant do more. That’s in <a href="/settings/access">What can get in</a>.</Text>
    {open === 'before' ? <Before of={times} onClose={shut} /> : open === 'room' ? <Room of={times} onClose={shut} /> : open === 'clear' ? <Clear of={times} onClose={shut} /> : open === 'add' ? <Write onClose={shut} /> : open && <Write of={open} onClose={shut} />}
  </Stack>}</Ready></Detail>;
}
/** Saves some of the three. `then`: once it's kept. */
function useSet(then?: () => void) { const doing = useDoing(); return { doing, off: !!doing.busy || !online.value, put: (body: Partial<LikeTimes>, after = then) => void doing.run(async () => { await call('likes.set', { body }); await again(); after?.(); }) }; }
const Foot = ({ of }: { of: ReturnType<typeof useDoing> }) => <><Trouble of={of.error} /><NeedsConnection>Changing this needs a connection.</NeedsConnection></>;

export function Before({ of, onClose }: { of: LikeTimes; onClose: () => void }) {
  const [at, set] = useState(of.before ?? '08:00'), { doing, off, put } = useSet(onClose);
  return <Sheet of="" title="Nothing before" onClose={onClose} footer={<>{of.before && <Button disabled={off} onClick={() => put({ before: null })}>Any time will do</Button>}<Button kind="go" disabled={off || !at} onClick={() => put({ before: at })}>Save</Button></>}>
    <Stack><Text>When InFlite finds a time for something, or moves a ride, it won’t start before this. You can still put things there yourself.</Text><Field label="Nothing before" type="time" value={at} onInput={set} /><Foot of={doing} /></Stack></Sheet>;
}
const ROOMS = [0, 15, 30, 45, 60, 90, 120];
export function Room({ of, onClose }: { of: LikeTimes; onClose: () => void }) {
  const [room, set] = useState(of.room), { doing, off, put } = useSet(onClose), all = ROOMS.includes(of.room) ? ROOMS : [...ROOMS, of.room].sort((a, b) => a - b);
  return <Sheet of="" title="Room between things" onClose={onClose} footer={<Button kind="go" disabled={off} onClick={() => put({ room })}>Save</Button>}>
    <Stack><Text>How long InFlite leaves between one thing and the next when it finds a time for something. A ride it moves always has a quarter of an hour.</Text><Select label="Room between things" value={String(room)} onChange={(v) => set(Number(v))} options={all.map((n) => ({ value: String(n), label: roomSaid(n) }))} /><Foot of={doing} /></Stack></Sheet>;
}
const MOST = 10;
export function Clear({ of, onClose }: { of: LikeTimes; onClose: () => void }) {
  const [days, pick] = useState<number[]>([]), [from, starts] = useState('17:00'), [to, ends] = useState('22:00'), { doing, off, put } = useSet(), next = { days: [...days].sort((a, b) => a - b), from, to }, full = of.clear.length >= MOST, ready = days.length > 0 && !!from && !!to;
  return <Sheet of="" title="Keep clear" onClose={onClose} footer={<Button kind={ready ? undefined : 'go'} onClick={onClose}>Done</Button>}>
    <Stack><Text>When InFlite finds a time for something, or moves a ride, it won’t be in any of these. You can still put things there yourself.</Text>
      {of.clear.length > 0 && <Rows>{of.clear.map((c, i) => <Row key={`${i}${onceSaid(c)}`} wrap title={onceSaid(c)} detail={/\d/.test(onceSaid(c)) ? undefined : c.from === c.to ? undefined : `${c.from} to ${c.to}`} end={<Button kind="plain" disabled={off} label={`Take away ${onceSaid(c)}`} onClick={() => put({ clear: of.clear.filter((_, j) => j !== i) })}>Take away</Button>} />)}</Rows>}
      {full ? <Text tone="mut">{`There’s room for ${MOST}. Take one away to add another.`}</Text> : <div><Label>{of.clear.length ? 'Another' : 'Which days'}</Label><Stack gap={3}><Line gap={2}>{DAYS.map((name, i) => <Button key={name} pressed={days.includes(i + 1)} onClick={() => pick(days.includes(i + 1) ? days.filter((d) => d !== i + 1) : [...days, i + 1])}>{name}</Button>)}</Line>
        <Grid min="small"><Field label="From" type="time" value={from} onInput={starts} /><Field label="To" type="time" value={to} onInput={ends} /></Grid>{ready && <Text size={2} tone="mut" live>{onceSaid(next)}</Text>}<Button kind={ready ? 'go' : undefined} wide disabled={off || !ready} onClick={() => put({ clear: [...of.clear, next] }, () => pick([]))}>Keep it clear</Button></Stack></div>}
      <Foot of={doing} /></Stack></Sheet>;
}
/** A line of theirs: a new one, or one that's there. */
export function Write({ of, onClose }: { of?: Words; onClose: () => void }) {
  const [words, set] = useState(of?.say ?? ''), doing = useDoing(), off = !!doing.busy || !online.value, done = async (said: string) => { await again(); onClose(); say(said); };
  const save = () => void doing.run(async () => { if (of) await call('likes.change', { params: { id: of.id }, body: { say: words } }); else await call('likes.add', { body: { say: words } }); await done(of ? 'Changed' : 'Your assistants will be told'); }), away = () => void doing.run(async () => { await call('likes.remove', { params: { id: of!.id } }); await done('Taken away. No assistant is told that now'); }, 'away');
  return <Sheet of="" title={of ? 'Change this' : 'Add one'} onClose={onClose} footer={<>{of && <Button kind="bad" disabled={off} onClick={away}>Take it away</Button>}<Button kind="go" disabled={off || !words.trim()} onClick={save}>{of ? 'Save' : 'Add it'}</Button></>}>
    <Stack><Field label="In your words" rows={2} maxLength={LONG} value={words} onInput={set} hint={of ? undefined : 'Such as “No meetings on Fridays”. Every assistant you let in can read it, so leave out anything private.'} /><Foot of={doing} /></Stack></Sheet>;
}

/* ---- one an assistant suggested ---- */
const ASKS = 'Remember this?';
function Suggested({ id }: { id: string }) {
  const all = useRoute('likes.waiting', {}, { keep: false }), here = all.data?.waiting.find((w) => w.id === id), [had, keep] = useState<Waits | null>(null), w = here ?? had; if (here && !had) keep(here);
  // (what's been shown stays while it's being answered, which takes it off the list)
  if (w) return <Asked of={w} />;
  if (all.data) return <Page title="This suggestion isn’t here" lead="You may have answered it, its seven days may be up, or it was for somebody else." actions={<Button kind="go" wide href={LIST}>See how you like things</Button>} />;
  return <Page title={ASKS}><LiveOnly of={all} what="This suggestion" lines={3}>{() => null}</LiveOnly></Page>;
}
function Asked({ of: w }: { of: Waits }) {
  const [words, set] = useState(w.say), doing = useDoing(), { now, zone } = useNow(), heed = heedSaid(w), off = !!doing.busy || !online.value;
  const answer = (yes: boolean) => void doing.run(async () => { await call('likes.answer', { params: { id: w.id }, body: yes ? { yes, say: words } : { yes } }); go(LIST, { replace: true }); say(yes ? 'Remembered' : 'It won’t be suggested again'); void again(); }, yes ? 'yes' : 'no');
  return <Page title={ASKS} hello={<Asker name={w.who} known={w.known} title={ASKS} />} lead={suggestedSaid(w, zone, now)}><Stack>
    {heed && <Heed>{heed}</Heed>}<Whole><Field label="You can change the words" rows={2} maxLength={LONG} value={words} onInput={set} /></Whole>
    <Stack gap={2}><Button kind="go" wide disabled={off || !words.trim()} onClick={() => answer(true)}>{doing.busy === 'yes' ? 'Remembering it' : 'Remember it'}</Button><Button wide disabled={off} onClick={() => answer(false)}>Don’t</Button></Stack>
    <Trouble of={doing.error} /><NeedsConnection>Answering needs a connection.</NeedsConnection><Text size={2} tone="mut">Every assistant you let in will be told this, now and later. It’s in How I like things, where you can change it or take it away.</Text></Stack></Page>;
}
