// The page that brings everything over from the older InFlite with one press, shown by itself as somebody first comes from there (screens/welcome.tsx) and
// at /settings/bring; and its card at the top of Day. It's fetched only once there's something to bring or on its way (bringing.tsx). It keeps nothing of
// its own about how a move is going: moves.list says that, the same on every device, and live says when to read it again. Its words are in bring-all.ts.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnswerOf, MoveId } from '@inflite/contract';
import { Banner, Button, Card, Checklist, Detail, Fold, Hidden, Label, Line, Row, Rows, Stack, Text, say, type Step } from '@inflite/ui';
import { call, confirmThen, kept, me, online, refresh, useRoute } from '../data.ts';
import { go, useTitle } from '../router.ts';
import { LATER_SAID, RULE, SEE, STAYS_THERE, behindOf, cardOf, goOf, justChats, linksOf, offerOf, roomSaid, rowOf, standsOf, stopped, toldOf, type Apart, type Is, type Line as One, type List, type Look } from './bring-all.ts';
import { canSignIn, olderSite, openThere, useBack } from './coming-in.ts';
import { Trouble, useDoing } from './doing.tsx';
import { inApp } from './in-app.ts';
import { KEEPS, comes, plainly, wordsOf, type Move } from './moved.ts';
import { needOf } from './must.ts';
import { Page } from './page.tsx';
import { Older, Ready } from './state.tsx';
import { notifyingSaid, useKept, useNotifying } from './you.tsx';

const look = () => refresh((n) => n === 'moves.list'), SLOW = 4000, NOT = 'not-now';
/** "Not now", kept for every device. It's written down on this one first and stays there until InFlite has it, so with no connection it's still what they said (OnDay sends it), and it's never waited for long. It fails only if it can be kept nowhere. */
const later = async (areas: MoveId[]) => {
  const here = await kept.set(NOT, areas).then(() => true, () => false), sent = call('moves.later', { body: { areas } }).then(async () => { await kept.set(NOT, null).catch(() => {}); await look(); });
  await Promise.race([here ? sent.catch(() => {}) : sent, new Promise((ok) => setTimeout(ok, SLOW))]);
};

/** What can come and how it stands, newer than the list until that's been read again. */
export function useComing() {
  const has = !!me.value?.has.gen1, came = has && me.value!.has.older === 'here', list = useRoute('moves.list', has ? {} : null), [got, set] = useState<{ moves: Move[]; at: number } | null>(null), data = has ? list.data : NOTHING;
  // (what was answered to the press is newer than the list until that's been read again: what's begun is never shown as if it weren't)
  const l = data && plainly(got && list.at < got.at ? { ...data, moves: data.moves.map((m) => got.moves.find((x) => x.id === m.id) ?? m) } : data, canSignIn(), came);
  return { l, came, list, away: came && !!data?.must?.sign && !canSignIn(), onBegun: (moves: Move[]) => set({ moves, at: Date.now() }) };
}
/** Beginning it, or leaving it. The iPhone app's own page does both too (../native/bring-page.tsx). `first`: what to do instead of going back to where they were. */
export function useWhole(l: List, older: boolean, onBegun: (moves: Move[]) => void, first?: () => void) {
  const post = useRoute('connections.list', l.moves.some((m) => m.id === 'fitness' && m.state === 'moved') ? {} : null, { fresh: 60e3 }).data?.connections, s = standsOf(l, linksOf(post), older), doing = useDoing(), areas = s.offer.map((m) => m.id);
  // (those on the page, and no others. When it can't be told whether it was begun, the list says)
  const begin = (these: MoveId[], name: string) => void doing.run(async () => { try { onBegun((await confirmThen(() => call('moves.begin', { body: { areas: these } }))).moves); void kept.set(NOT, null).catch(() => {}); } finally { await look(); } }, name);
  const notNow = () => void doing.run(() => later(areas), 'later').then((r) => { /* (there are no receipts as they come in, so it's said on the page before it's pressed) */ if (first) return first(); if (!r.ok) return; say(LATER_SAID); go(l.offer?.show ? '/' : '/settings/moved'); });
  return { s, doing, areas, begin, notNow };
}
/** As they first come in: what its last button says, and going on. */
export interface First { next: string; onDone(): void }
export default function BringAll({ first }: { first?: First }) {
  const { l, came, list, away, onBegun } = useComing();
  return l ? <Whole of={l} older={came} away={away} first={first} onBegun={onBegun} top={list.error && list.error.code !== 'offline' && <Older of={list} />} /> : <Frame first={first} title={came ? 'From the older InFlite' : 'Bring everything here'} says={[]} acts={first && <Button wide onClick={first.onDone}>{first.next}</Button>}><Ready of={list} what="What can come" lines={4}>{() => null}</Ready></Frame>;
}
const NOTHING: List = { moves: [] };

/** A step on a screen of its own, or a part of Settings. When it gives way to the next, whatever had the cursor may have gone with it, so the cursor goes to the new title: but never away from something they're on, as it may have changed by itself. */
function Frame({ first, title, says, acts, children }: { first?: First; title: string; says: string[]; acts?: ComponentChildren; children?: ComponentChildren }) {
  const at = useRef<HTMLSpanElement>(null), was = useRef(title); useTitle(first ? null : title);
  useEffect(() => { if (was.current === title) return; was.current = title; const on = document.activeElement; if (!first && (!on || on === document.body)) at.current?.focus(); }, [title]);
  return first ? <Page title={title} lead={says.join(' ') || undefined} actions={acts}>{children}</Page> : <Detail title={<span ref={at} tabIndex={-1}>{title}</span>} lead={says.join(' ') || undefined}><Stack gap={5}>{children}{acts && <Line gap={2}>{acts}</Line>}</Stack></Detail>;
}

function Whole({ of: l, older, away, first, onBegun, top }: { of: List; older: boolean; /** nobody could sign them in there from here, and InFlite keeps trying */ away: boolean; first?: First; onBegun: (moves: Move[]) => void; top: ComponentChildren }) {
  const { s, doing, areas, begin, notNow } = useWhole(l, older, onBegun, first?.onDone), off = !!doing.busy || !online.value, wide = !!first, offered = s.at === 'offer', going = s.at === 'going' || s.at === 'needs';
  const was = useRef(new Map<string, Is>()), [told, tell] = useState(''); useEffect(() => { const t = toldOf(was.current, s.lines); was.current = new Map(s.lines.map((x) => [x.id, x.is])); if (t) tell(t); }, [s.lines.map((x) => `${x.id} ${x.is}`).join()]);
  // (one lime button: what needs them, or else what can be begun, or else the way on)
  const lime = s.at === 'needs' || s.at === 'put' ? 'needs' : s.offer.length ? 'go' : 'on', start = <Button kind={lime === 'go' ? 'go' : undefined} wide={wide && offered} disabled={off} onClick={() => begin(areas, 'go')}>{doing.busy === 'go' ? 'Starting' : goOf(s.offer, going)}</Button>, on = lime === 'on' ? 'go' : undefined;
  const acts = offered ? <>{start}<Button wide={wide} disabled={!!doing.busy} onClick={notNow}>Not now</Button></> : first ? <Button kind={on} wide onClick={first.onDone}>{first.next}</Button> : s.at === 'none' ? <Button href="/settings">All settings</Button> : <Button kind={on} href="/">Go to Today</Button>;
  return <Frame first={first} title={s.title} says={s.says} acts={acts}><Stack gap={5}>{top}
    {offered ? <Before of={s.offer} put={s.first} apart={s.apart} /> : <>
      {(s.sign || away && !s.says.includes(KEEPS)) && <SignIn />}
      <Lines title={going || s.at === 'back' || s.at === 'put' ? 'How it’s going' : 'What came'} of={s.lines} lime={lime === 'needs' && !s.sign} busy={doing.busy} off={off} onAgain={(id) => begin([id], id)} />
      {going && !online.value && <Text tone="mut" live>You’re offline. It carries on without you, and this catches up when you’re back.</Text>}
      {s.offer.length > 0 && <Stack gap={3}><Before of={s.offer} put={s.first} apart={s.apart} more /><Line>{start}</Line></Stack>}
      {s.hand.some((h) => !h.done) && <Checklist title="Still to do" items={s.hand.map((h): Step => ({ id: h.id, title: h.title, ...h.done ? { state: 'done' } : { href: h.href } }))} />}
      {s.know.map((x) => <Text key={x} tone="mut">{x}</Text>)}<Behind label="What stayed in the older InFlite" of={s.stayed} /></>}
    {offered && first && <Text size={2} tone="mut">You can leave this for later. {LATER_SAID}</Text>}
    {s.offer.length > 0 && !online.value && <Text tone="mut" live>Connect to start this.</Text>}<Trouble of={doing.error} /><Hidden live>{told}</Hidden></Stack></Frame>;
}
/** A line for each, as it stands. What stops one is beside it to be put right, and holds up none of the others. */
function Lines({ title, of, lime, busy, off, onAgain }: { title: string; of: One[]; lime: boolean; busy: string; off: boolean; onAgain: (id: MoveId) => void }) {
  const main = lime ? of.find((x) => x.act && x.is !== 'going')?.id : undefined;
  return <Checklist title={title} items={of.map(({ id, title, state, detail, act }): Step => { const kind = id === main ? 'go' as const : undefined; return { id, title, /* (what's beside it to press says that it needs them, and on a phone the words need the room) */ ...act ? {} : { state }, detail, end: act === 'again' ? <Button kind={kind} disabled={off} label={`Try again: ${title}`} onClick={() => onAgain(id)}>{busy === id ? 'Starting' : 'Try again'}</Button> : act && <Button kind={kind} href="/settings/moved" label={`Look: ${title}`}>Look</Button> }; })} />;
}
/** Their sign-in there has ended. It's the one thing, however many wait for it, and they go on by themselves once they're back. */
export const useSignIn = () => { const site = olderSite(location.host, inApp(), true), [went, set] = useState(false); useBack(() => { if (went) void look(); }); return site ? () => { openThere(site); set(true); } : undefined; };
export const SIGN = 'The older InFlite needs you to sign in once, so your things can come. It opens on a page of its own. Come back here after.';
export function SignIn() {
  const open = useSignIn(); if (!open) return <Banner>{KEEPS}</Banner>;
  return <Banner action={<Button kind="go" disabled={!online.value} onClick={open}>Sign in to the older InFlite</Button>}>{SIGN}</Banner>;
}

/* ---- before it's begun ---- */
/** `more`: there's something on its way already, and this could be too. */
function Before({ of, put, apart, more = false }: { of: Move[]; put: One[]; apart: Apart[]; more?: boolean }) {
  const is = (id: MoveId) => of.some((m) => m.id === id), much = useMuch(of.map((m) => m.id)), room = useRoute('files.room', is('files') ? {} : null, { fresh: 60e3 }).data, tight = roomSaid(much.files?.size, room);
  return <Stack gap={5}><div>{more && <Label>This can come too</Label>}<Rows>{of.map((m) => { const r = rowOf(m, much[m.id]); return <Row key={r.id} wrap title={r.title} detail={r.detail} />; })}{justChats(of) && !more && wordsOf('chat').happens.map((x) => <Row key={x} wrap title={x} />)}</Rows></div>
    {of.some((m) => m.parts.some((p) => p.id === 'gen1-reminders' && comes(p))) && <Notified />}{tight && <Banner>{tight}</Banner>}{is('mail') && <Text tone="mut">{RULE}</Text>}
    {put.length + apart.length > 0 && <div><Label>Needs something from you first</Label><Rows>{apart.map((x) => <Row key={x.id} wrap title={x.title} detail={x.detail} end={x.href && <Button href={x.href} label={`${x.act}: ${x.title}`}>{x.act}</Button>} />)}{put.map((x) => <Row key={x.id} wrap title={x.title} detail={x.detail} end={<Button href="/settings/moved" label={`Look: ${x.title}`}>Look</Button>} />)}</Rows></div>}
    <Behind label="What stays behind" of={behindOf(of)} /></Stack>;
}
/** Asked beside the page and never before it, and kept nowhere. No answer: no number, and nothing said of it. */
export function useMuch(ids: MoveId[]): Partial<Record<MoveId, Look>> {
  const asked = useRef(new Set<MoveId>()), [had, set] = useState<Partial<Record<MoveId, AnswerOf<'moves.look'>>>>({});
  useEffect(() => { if (online.value) for (const id of ids) if (!asked.current.has(id)) { asked.current.add(id); void call('moves.look', { params: { id } }).then((x) => set((was) => ({ ...was, [id]: x })), () => { if (!online.peek()) asked.current.delete(id); }); } }, [ids.join(), online.value]);
  return had;
}
/** Reminders wait until a device of theirs can be told, and then come by themselves. So it's asked for here, and leaving it is fine. */
export const useUntold = (): boolean => { const { data } = useRoute('push.list', {}, { fresh: 60e3 }); return !!data && !data.devices.some((d) => d.state === 'ok'); };
export function Notified() {
  const untold = useUntold(), { state, turn } = useNotifying(), doing = useDoing(); if (!untold) return null; const can = state === 'on' || state === 'off' || state === 'lost';
  return <Stack gap={2}><Rows><Row wrap title="Turn on notifications" detail={STAYS_THERE} end={can && <Button disabled={!!doing.busy || !online.value} label="Turn on notifications here" onClick={() => { void doing.run(() => turn(true)); }}>{doing.busy ? 'Turning on' : 'Turn on'}</Button>} /></Rows>{state && !can && <Text size={2} tone="mut">{notifyingSaid(state)}</Text>}<Trouble of={doing.error} /></Stack>;
}
function Behind({ label, of }: { label: string; of: { id: string; title: string; says: string[] }[] }) {
  const [open, set] = useState(false); return of.length > 0 && <Fold label={label} open={open} onToggle={set}><Stack gap={4}>{of.map((x) => <Card key={x.id} title={x.title}>{x.says.map((w) => <Text key={w} size={2}>{w}</Text>)}</Card>)}</Stack></Fold>;
}

/* ---- Day ---- */
/** What there is to bring, until they've begun it or said "Not now"; or that some of it has stopped, until that's put right. Never both: the page has it all. `said`: Day has said already that something from there needs them. */
export function OnDay({ of, said }: { of: List; said: boolean }) {
  const l = plainly(of, canSignIn(), me.value?.has.older === 'here'), rides = l.must && l.moves.some((m) => m.id === 'fitness' && m.state === 'moved'), need = needOf(l, linksOf(useRoute('connections.list', rides ? {} : null, { fresh: 60e3 }).data?.connections));
  const offer = offerOf(l), doing = useDoing(), [gone, leave] = useState(false), [not, had] = useState<MoveId[] | null>(), c = cardOf(offer), [seen, see] = useKept<MoveId[]>('late.seen'), late = need?.late;
  // (they've said it on this device already, and it couldn't be sent then)
  useEffect(() => { let here = true; void kept.get<MoveId[]>(NOT).catch(() => null).then((x) => { if (here) had(x ?? null); }); return () => { here = false; }; }, []);
  useEffect(() => { if (not && online.value) void later(not).catch(() => {}); }, [not, online.value]);
  // (what InFlite is trying again by itself can be put away here, until something else is late as well)
  if (need && !(late && (seen === undefined || seen && late.every((id) => seen.includes(id))))) return <Banner action={<Line><Button href={need.href}>Look</Button>{late && <Button kind="plain" onClick={() => see(late)}>Not now</Button>}</Line>}>{need.title}</Banner>;
  if (stopped(l).some((m) => !late?.includes(m.id))) return said ? null : <Banner action={<Button href="/settings/bring">Look</Button>}>Something from the older InFlite needs you</Banner>; if (gone || !l.offer?.show || !offer.length || not === undefined || not && offer.every((m) => not.includes(m.id))) return null;
  const notNow = () => void doing.run(() => later(offer.map((m) => m.id))).then((r) => { if (r.ok) { leave(true); say(LATER_SAID); } });
  return <Card title={c.title} actions={<><Button href="/settings/bring">{SEE}</Button><Button kind="plain" disabled={!!doing.busy} onClick={notNow}>Not now</Button></>}><Text size={2}>{c.says}</Text><Trouble of={doing.error} /></Card>;
}
