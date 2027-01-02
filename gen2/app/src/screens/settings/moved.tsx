// From the older InFlite: one block for each thing that moves, whatever moves later. Its words are in ../../parts/moved.ts.
// Nothing here asks again and again: live says when something has moved on, and the list is read again by itself.
import type { ComponentType } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { BodyOf, MoveId } from '@inflite/contract';
import { Banner, Button, Checklist, Detail, Empty, Fold, Label, Line, Row, Rows, Sheet, Stack, Text, Thing, Waiting, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../../data.ts';
import OnThisDevice, { useHere } from '../../left/here.tsx';
import { early, found } from '../../left/names.ts';
import { how, shutOut } from '../../left/state.ts';
import { JUST_NOW, blockOf, linksOf, type List } from '../../parts/bring-all.ts';
import { canSignIn } from '../../parts/coming-in.ts';
import { Connect } from '../../parts/connect.tsx';
import { Trouble, useDoing, type Doing } from '../../parts/doing.tsx';
import { connected, kindOf } from '../../parts/getting-in.ts';
import { actIn, asksOf, calendarsOf, firstOf, goSaid, inOrder, keepsTrying, leadOf, mainOf, movedSaid, needsYou, notNow, plainly, restOf, restThere, safeSaid, someHere, standsOf, staysOf, stepsOf, titleOf, waitsFirst, wordsFor, type Asked, type Move } from '../../parts/moved.ts';
import { leavesSaid } from '../../parts/moved-money.ts';
import { useNow } from '../../parts/now.ts';
import { removedSaid } from '../../parts/removed.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { count } from '../../parts/words.ts';
import { go, useTitle } from '../../router.ts';
import type { Section, Told } from '../settings.tsx';
import { MailMove } from './mail-move.tsx';
import { PutAside } from './moved-aside.tsx';
import { ChatsMove, NotSent, useNotSent } from './moved-chats.tsx';

/** An area whose move is more than words is drawn by itself, in its place among the others, under the heading it has. `main`: it may have the page's lime button. */
const OWN: Partial<Record<MoveId, ComponentType<{ of: Move; main: boolean; must?: boolean; said?: string }> | null>> = { mail: MailMove, chat: ChatsMove };
const look = () => refresh((n) => n === 'moves.list' || n === 'connections.list');

/** For its row in Settings. How it stands: 'Ready to move'. Null until it's known that there's something to move, as most people never have a row. */
export const useMoved = (on: boolean): Told => {
  const here = useHere(), h = how.value, { data } = useRoute('moves.list', on ? {} : null, { fresh: 60e3 }), { now, zone } = useNow(), unsent = useNotSent(); if (!on) return null; const said = unsent ? 'Some messages weren’t sent' : data ? movedSaid(data.moves, now, zone, data.offer?.areas, data.must?.areas) : null; if (!here || !h) return said;
  return hereSaid(h) ?? said ?? (h.found ? 'Everything on this device has come across' : 'Another person’s things are on this device');
};
/** What this device still has of it that isn't over. (It comes first, as it's nowhere else) */
export const hereSaid = (h: NonNullable<typeof how.value>): string | undefined => h.waiting ? `${count(h.waiting, 'thing')} still to send from this device` : h.open || h.unread ? `${count(h.open || h.unread, 'thing')} on this device couldn’t be ${h.open ? 'saved' : 'read'}` : undefined;

/** What there is to say of it, and why there's nothing when there isn't. The iPhone app's own page says it too (../../native/moved-page.tsx). */
export function useMoving() {
  const here = useHere(), of = useRoute('moves.list', {}), unknown = !early() && (found.value === undefined || !!found.value && !how.value), came = !!me.value?.has.older;
  // (somebody new here who has nothing there may never have heard of it)
  const title = came || here || !of.data || of.data.moves.length ? 'From the older InFlite' : 'Moving here', none = here || unknown && online.value ? null : unknown ? { title: 'You’re offline', says: 'What the older InFlite left on this device is shown once you’re back online.' }
    : { title: 'Nothing to move', says: !came ? of.data?.unsaid ? JUST_NOW : 'Everything you have is here.' : me.value?.has.gen1 ? 'What you keep in the older InFlite shows here when it’s ready to move.' : 'Everything you have is here. If you use the older InFlite, what you keep there shows here when it’s ready to move.' };
  return { here, of, title, looking: unknown && online.value, none, settings: !unknown };
}
/** What this device still had of it is above the rest. */
export const Moved: Section | null = () => {
  const { here, of, title, looking, none: no, settings } = useMoving(); useTitle(title);
  const none = no ? <Empty title={no.title} action={settings && <Button href="/settings">All settings</Button>}>{no.says}</Empty> : looking && !here ? <Waiting label="Looking at what’s on this device" /> : null;
  const moves = <Ready of={of} what="What’s moving" lines={4} empty={({ moves }) => !moves.length} none={none}>{(list) => <All of={list} />}</Ready>; return <Detail title={title}><Stack gap={7}>{here && <OnThisDevice />}<NotSent />{moves}</Stack></Detail>;
};
/** Those there are, in their order, and which of them has the page's one button. */
export function useMoves(of: List) {
  const list = plainly(of, canSignIn(), me.value?.has.older === 'here'), { moves } = list, must = list.must?.areas, may = list.offer?.areas, links = useRoute('connections.list', moves.some((m) => m.id === 'fitness' && m.state === 'moved') ? {} : null, { fresh: 60e3 }).data?.connections, whole = blockOf(list, linksOf(links));
  const order = useRef<MoveId[] | undefined>(undefined); order.current = inOrder(moves, order.current); const all = order.current.map((id) => moves.find((m) => m.id === id)!), main = mainOf(all, shutOut.value.length > 0 || !!whole?.main, may), first = all.find((m) => m.state === 'offered' && !OWN[m.id])?.id;
  return { all, must, may, whole, main, first };
}
/** One of them by itself, with all there is to say of it and to press. */
export function OneMove({ id, of }: { id: MoveId; of: List }) {
  const { all, must, may, whole } = useMoves(of), m = all.find((x) => x.id === id), Own = OWN[id]; if (!m) return <Text>It isn’t here any more.</Text>;
  return Own ? <Own of={m} main must={must?.includes(id)} said={whole?.says} /> : <Block of={m} may={may} main full must={must?.includes(id)} said={whole?.says} />;
}
function All({ of }: { of: List }) {
  const { all, must, may, whole, main, first } = useMoves(of), moves = all;
  return <Stack gap={7}>{whole && <Stack gap={4}><Stack gap={2}><Text size={4} strong as="h2">{whole.title}</Text><Text tone="mut">{whole.says}</Text></Stack><Line><Button kind={whole.main && !shutOut.value.length ? 'go' : undefined} href="/settings/bring">{whole.go}</Button></Line></Stack>}
    {all.map((m) => { const { id } = m, Own = OWN[id]; return Own ? <Own key={id} of={m} main={main === id} must={must?.includes(id)} said={whole?.says} /> : <section key={id} aria-label={titleOf(m, keepsTrying(m, !!must?.includes(id)))}><Block of={m} may={may} main={main === id} full={first === id} must={must?.includes(id)} said={whole?.says} /></section>; })}
    <NeedsConnection>{moves.some((m) => m.canGoBack) ? 'Connect to move anything, or to go back.' : 'Connect to change anything here.'}</NeedsConnection><Morning going={moves.some((m) => m.state === 'moving' || m.state === 'returning')} /></Stack>;
}

const Said = ({ all }: { all: string[] }) => <>{all.map((s) => <Text key={s} tone="mut">{s}</Text>)}</>;
function Plain({ label, all, whole = false }: { label: string; all: string[]; whole?: boolean }) {
  const [few, less] = useState(!whole), some = few && all.length > 6 ? all.slice(0, 5) : all;
  return all.length > 0 && <div><Label>{label}</Label><Rows>{some.map((s) => <Row key={s} wrap title={s} />)}</Rows>{some.length < all.length && <Button kind="plain" onClick={() => less(false)}>{`Show all ${all.length}`}</Button>}</div>;
}
/** `full`: what will happen is told in full in the first that's offered, and a press away in the others. */
function Block({ of: m, may, main, full, must = false, said = '' }: { of: Move; may?: MoveId[]; main: boolean; full: boolean; /** it has to come: it does so by itself, and there's nothing to say to that */ must?: boolean; /** over them all, so that no one of them says it again */ said?: string }) {
  const { now, zone } = useNow(), doing = useDoing(), [leaving, leave] = useState(false), w = wordsFor(m.id, must), act = actIn(m, may), rest = restOf(m), stands = m.state === 'moved' ? standsOf(m, now, zone) : null, off = !!doing.busy || !online.value, first = waitsFirst(m), here = someHere(m), keeps = keepsTrying(m, must), going = m.state !== 'offered' && m.state !== 'moved', kind = main ? 'go' as const : undefined, post = useRoute('connections.list', m.id === 'diary' && stands ? {} : null, { fresh: 60e3 }).data?.connections.some((c) => c.id === 'gen1-day' && connected(c));
  const start = (body: BodyOf<'moves.start'>, name: string, said = '') => { void doing.run(async () => { await confirmThen(() => call('moves.start', { params: { id: m.id }, body })); await look(); }, name).then((r) => { if (r.ok && said) say(said); }); };
  const back = async () => { if ((await doing.run(async () => { await confirmThen(() => call('moves.back', { params: { id: m.id } })); await look(); }, 'back')).ok) leave(false); };
  return <Stack gap={4}>
    {going ? <Checklist title={titleOf(m, keeps)} detail={leadOf(m).filter((x) => !said.includes(x)).join(' ') || undefined} items={stepsOf(m, keeps)} /> : <Stack gap={2}><Text size={4} strong as="h2">{titleOf(m)}</Text>{m.state === 'offered' && <Said all={w.says} />}{stands?.when && <Text tone="mut">{stands.when}</Text>}</Stack>}
    {m.state === 'offered' && <Before of={m} full={full} main={main && first} must={must} />}
    {restThere(m).length > 0 && <First of={m} main={main && first} />}
    <Asks of={m} main={main} doing={doing} />
    <Calendars of={m} busy={doing.busy} onAgain={(name) => start({}, name, 'Trying again')} />
    {stands && <>{stands.rows.length > 0 && <Rows>{stands.rows.map((x) => <Row key={x.id} wrap title={x.title} detail={x.detail} />)}</Rows>}<Stack gap={2}><Said all={post ? [...w.kept, 'Trips and parcels from your old mailbox still arrive.'] : w.kept} /></Stack></>}
    <Plain key={rest.label} label={rest.label} all={rest.says} whole={rest.all} />
    {act === 'notify' && <Stack gap={3}><Banner>{m.parts.find((p) => p.needs === 'notify')?.note ?? 'Reminders will only reach you if notifications are on here.'}</Banner><Line gap={2}><Button kind={kind} href="/settings/notifications">Turn on notifications</Button>{m.state !== 'moved' && <Button disabled={off} onClick={() => start({ quiet: true }, 'quiet')}>{doing.busy === 'quiet' ? 'Moving them' : 'Move without them'}</Button>}</Line></Stack>}
    {m.state === 'stuck' && m.parts.some((p) => p.state === 'stuck' && p.needs !== 'answer') && <Stack gap={2}><Line gap={2}><Button kind={act === 'again' ? kind : undefined} disabled={off} onClick={() => start({}, 'again')}>{doing.busy === 'again' ? 'Starting' : 'Try again'}</Button>{w.without && <Button disabled={off} onClick={() => start({ without: true }, 'without')}>{doing.busy === 'without' ? 'Starting' : `Bring the rest without ${m.parts.some((p) => / without them\b/.test(p.note ?? '')) ? 'them' : 'it'}`}</Button>}</Line><Text size={2} tone="mut">{`${safeSaid(m)}${must ? ' InFlite tries again by itself.' : ''}`}</Text></Stack>}
    {act === 'go' && !first && !(must && m.state === 'offered') && <Line><Button kind={kind} disabled={off} onClick={() => start(w.use ? { step: 'copy' } : {}, 'go')}>{doing.busy === 'go' ? 'Starting' : goSaid(m)}</Button></Line>}
    {m.id === 'money' && m.state !== 'moved' && <PutAside />}
    {act === 'switch' && w.use && <Line gap={2}><Button kind={kind} disabled={off} onClick={() => start({ step: 'switch' }, 'switch')}>{doing.busy === 'switch' ? 'Starting' : w.use}</Button>{m.canGoBack && <Button disabled={!!doing.busy} onClick={() => { doing.clear(); leave(true); }}>Not now</Button>}</Line>}
    {!leaving && <Trouble of={doing.error} />}
    {m.canGoBack && (m.state === 'moved' || m.state !== 'returning' && needsYou(m)) && <Line><Button kind="plain" disabled={!!doing.busy} label={here ? `Go back to the older InFlite with ${w.name}` : `Stop moving ${w.name}`} onClick={() => { doing.clear(); leave(true); }}>{here ? 'Go back to the older InFlite' : 'Stop moving'}</Button></Line>}
    {leaving && act === 'switch' ? <Sheet of={m.id === 'money' ? 'money' : ''} title={`Leave ${w.name} where it is?`} onClose={() => leave(false)} footer={<><Button onClick={() => leave(false)}>Keep the copy</Button><Button kind="bad" disabled={off} onClick={() => { void back(); }}>{doing.busy === 'back' ? 'Deleting it' : 'Delete the copy'}</Button></>}><Stack gap={3}>{notNow(m).map((s) => <Text key={s}>{s}</Text>)}</Stack><NeedsConnection /><Trouble of={doing.error} /></Sheet>
      : leaving && <Sheet of={m.id === 'money' ? 'money' : ''} title={here ? 'Go back to the older InFlite?' : `Stop moving ${w.name}?`} onClose={() => leave(false)} footer={<><Button onClick={() => leave(false)}>{here ? 'Stay' : 'Carry on'}</Button><Button kind="bad" disabled={off} onClick={() => { void back(); }}>{here ? doing.busy === 'back' ? 'Going back' : 'Go back' : doing.busy === 'back' ? 'Stopping' : 'Stop'}</Button></>}><Stack gap={3}>{(here ? [...w.back, ...m.parts.flatMap(leavesSaid)] : ['Nothing has moved yet, so everything stays in the older InFlite. You can move again later.']).map((s) => <Text key={s}>{s}</Text>)}</Stack><NeedsConnection /><Trouble of={doing.error} /></Sheet>}</Stack>;
}
/** `main`: what's to be put right first is the page's one thing to press. */
function First({ of: m, main }: { of: Move; main: boolean }) {
  const first = firstOf(m), lime = main ? first.find((f) => f.href)?.id : undefined;
  return first.length > 0 && <div><Label>Before you start</Label><Rows>{first.map((f) => <Row key={f.id} wrap title={f.title} detail={f.detail} end={f.href && <Button kind={f.id === lime ? 'go' : undefined} href={f.href} label={`${f.act}: ${f.title}`}>{f.act}</Button>} />)}</Rows></div>;
}
function Before({ of: m, full, main, must }: { of: Move; full: boolean; main: boolean; must: boolean }) {
  const [open, set] = useState(false), w = wordsFor(m.id, must); return <>
    <First of={m} main={main} />
    {full ? <Plain label="What happens" all={w.happens} /> : <Fold label="What happens" open={open} onToggle={set}><Rows>{w.happens.map((s) => <Row key={s} wrap title={s} />)}</Rows></Fold>}
    <Plain label="Stays behind" all={staysOf(m)} /></>;
}
/** The older one says that some have gone, or two numbers can't both be right. Nothing changes until it's answered, and it's asked once. */
function Asks({ of: m, main, doing }: { of: Move; main: boolean; doing: Doing }) {
  const off = !!doing.busy || !online.value, answer = ({ id: part, said, about }: Asked, gone: 'keep' | 'remove') => { const here = m.parts.some((p) => p.id === part && p.state === 'moved'); let other = false; void doing.run(async () => { const r = await call('moves.answer', { params: { id: m.id, part }, body: { gone, ...about ? { about } : {} } }); /* (another device had answered that one, and this is the next) */ other = !!about && r?.move?.parts.some((p) => p.id === part && p.needs === 'answer' && p.about !== about); await look(); }, `${gone} ${part}`).then((r) => { if (!r.ok || other) return; if (!said && gone === 'remove' && here) say(removedSaid('What had gone there'), () => go('/bin'), 'Open the Bin'); else say(said ? said[gone] : gone === 'keep' ? 'Kept here' : 'InFlite looks there once more, then removes what’s still gone'); }); };
  return <>{asksOf(m).map((a, i) => <Stack key={a.id} gap={3}><Banner>{a.note}</Banner><Line gap={2}><Button kind={main && !i ? 'go' : undefined} disabled={off} onClick={() => answer(a, 'keep')}>{doing.busy === `keep ${a.id}` ? 'Keeping' : a.keep}</Button><Button disabled={off} onClick={() => answer(a, 'remove')}>{doing.busy === `remove ${a.id}` ? 'Removing' : a.remove}</Button></Line><Text size={2} tone="mut">{a.under ?? a.lost}</Text></Stack>)}</>;
}
/** Calendars that the older one had by a link: one it can't hand over is connected here by its own, and one that couldn't be read is tried again. (Two may have the same name, so each is known by which of them it is.) */
function Calendars({ of: m, busy, onAgain }: { of: Move; busy: string; onAgain: (name: string) => void }) {
  const need = calendarsOf(m), all = useRoute('connections.list', need ? {} : null, { fresh: 60e3 }), [open, set] = useState<{ name: string; id: string } | null>(null), [done, add] = useState<string[]>([]); if (!need) return null; const by = kindOf({ id: 'calendar-link' }, all.data?.connections ?? []), each = need.all.map((c, i) => ({ ...c, id: `${c.name}:${need.all.slice(0, i).filter((x) => x.name === c.name).length}` }));
  return <Stack gap={2}><div><Label>Calendars to connect again</Label><Rows>{each.map(({ id, name, again }) => <Thing key={id} wrap glyph="link" title={name || 'A calendar by its link'} detail={again && 'Couldn’t be read directly'} end={again ? <Button disabled={!online.value || !!busy} label={`Try again: ${name}`} onClick={() => onAgain(id)}>Try again</Button> : done.includes(id) ? <Text as="span" size={2} tone="mut">Connected</Text> : <Button disabled={!online.value || !by} label={`Connect ${name || 'a calendar'}`} onClick={() => set({ name, id })}>Connect</Button>} />)}</Rows></div>
    <Text size={2} tone="mut">{need.until}</Text>
    {open && by && <Sheet of="" title={`Connect ${open.name || 'a calendar'}`} onClose={() => set(null)}><Text tone="mut">Its address is where you first got it: in the calendar app or on the website it came from.</Text><Connect of={by} called={open.name || undefined} onDone={() => { add((x) => [...x, open.id]); set(null); say(`${open.name || 'That calendar'} is connected`); void look(); }} /></Sheet>}</Stack>;
}
/** The morning summary isn't in the list of what moves: it's brought with a tap, where notifications are, or comes by itself where it has to be here. The older one is asked each time, so not at every step of a move. */
export const useMorning = (going: boolean): string | undefined => { const it = useRoute('notices.older', me.value?.has.gen1 && !going ? {} : null, { fresh: 60e3, hold: true }).data?.morning; return it && !it.brought ? `The older InFlite sends it at ${it.at}. ${it.self ? 'It comes from here by itself, once notifications are on here.' : 'You can bring it here in Notifications.'}` : undefined; };
function Morning({ going }: { going: boolean }) {
  const says = useMorning(going); if (!says) return null;
  return <div><Label>Moved separately</Label><Rows><Thing wrap glyph="bell" title="Your morning summary" detail={says} href="/settings/notifications" /></Rows></div>;
}
