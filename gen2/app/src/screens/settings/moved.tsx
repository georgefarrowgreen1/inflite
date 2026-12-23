// From the older InFlite: one block for each thing that moves, whatever moves later. Its words are in ../../parts/moved.ts.
// Nothing here asks again and again: live says when something has moved on, and the list is read again by itself.
import type { ComponentType } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { BodyOf, MoveId } from '@inflite/contract';
import { Banner, Button, Checklist, Empty, Fold, Label, Line, Row, Rows, Sheet, Stack, Text, Thing, Waiting, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../../data.ts';
import OnThisDevice, { useHere } from '../../left/here.tsx';
import { early, found } from '../../left/names.ts';
import { how } from '../../left/state.ts';
import { Connect } from '../../parts/connect.tsx';
import { Trouble, useDoing, type Doing } from '../../parts/doing.tsx';
import { connected, kindOf } from '../../parts/getting-in.ts';
import { actOf, asksOf, calendarsOf, firstOf, inOrder, leadOf, mainOf, movedSaid, needsYou, safeSaid, standsOf, staysOf, stepsOf, titleOf, wordsOf, type Asked, type Move } from '../../parts/moved.ts';
import { keptFor, leavesSaid } from '../../parts/moved-money.ts';
import { useNow } from '../../parts/now.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { count } from '../../parts/words.ts';
import type { Section, Told } from '../settings.tsx';
import { MailMove } from './mail-move.tsx';
import { PutAside } from './moved-aside.tsx';
import { ChatsMove, NotSent, useNotSent } from './moved-chats.tsx';

/** An area whose move is more than words is drawn by itself, in its place among the others. `main`: it may have the page's lime button. */
const OWN: Partial<Record<MoveId, ComponentType<{ of: Move; main: boolean }> | null>> = { mail: MailMove, chat: ChatsMove };
const look = () => refresh((n) => n === 'moves.list' || n === 'connections.list');

/** For its row in Settings. How it stands: 'Ready to move'. Null until it's known that there's something to move, as most people never have a row. */
export const useMoved = (on: boolean): Told => {
  const here = useHere(), h = how.value, { data } = useRoute('moves.list', on ? {} : null, { fresh: 60e3 }), { now, zone } = useNow(), unsent = useNotSent(); if (!on) return null; const said = unsent ? 'Some messages weren’t sent' : data ? movedSaid(data.moves, now, zone) : null; if (!here || !h) return said;
  // (what this device still has comes first, as it's nowhere else)
  return h.waiting ? `${count(h.waiting, 'thing')} still to send from this device` : h.open || h.unread ? `${count(h.open || h.unread, 'thing')} on this device couldn’t be ${h.open ? 'saved' : 'read'}` : said ?? (h.found ? 'Everything on this device has come across' : 'Another person’s things are on this device');
};

/** What this device still had of it is above the rest. */
export const Moved: Section | null = () => {
  const here = useHere(), of = useRoute('moves.list', {}), unknown = !early() && (found.value === undefined || !!found.value && !how.value);
  const none = here ? null : unknown ? online.value ? <Waiting label="Looking at what’s on this device" /> : <Empty title="You’re offline">What the older InFlite left on this device is shown once you’re back online.</Empty>
    : <Empty title="Nothing to move" action={<Button href="/settings">All settings</Button>}>Everything you have is here. If you use the older InFlite, what you keep there shows here when it’s ready to move.</Empty>;
  const moves = <Ready of={of} what="What’s moving" lines={4} empty={({ moves }) => !moves.length} none={none}>{({ moves }) => <All of={moves} />}</Ready>; return <Stack gap={7}>{here && <OnThisDevice />}<NotSent />{moves}</Stack>;
};
function All({ of: moves }: { of: Move[] }) {
  const order = useRef<MoveId[] | undefined>(undefined); order.current = inOrder(moves, order.current); const all = order.current.map((id) => moves.find((m) => m.id === id)!), main = mainOf(all), first = all.find((m) => m.state === 'offered' && !OWN[m.id])?.id;
  return <Stack gap={7}>{all.map((m) => { const { id } = m, Own = OWN[id]; return <section key={id} aria-label={titleOf(m)}>{Own ? <Own of={m} main={main === id} /> : <Block of={m} main={main === id} full={first === id} />}</section>; })}
    <NeedsConnection>Connect to move anything, or to go back.</NeedsConnection><Morning going={moves.some((m) => m.state === 'moving' || m.state === 'returning')} /></Stack>;
}

const Said = ({ all }: { all: string[] }) => <>{all.map((s) => <Text key={s} tone="mut">{s}</Text>)}</>;
function Plain({ label, all }: { label: string; all: string[] }) {
  const [few, less] = useState(true), some = few && all.length > 6 ? all.slice(0, 5) : all;
  return all.length > 0 && <div><Label>{label}</Label><Rows>{some.map((s) => <Row key={s} wrap title={s} />)}</Rows>{some.length < all.length && <Button kind="plain" onClick={() => less(false)}>{`Show all ${all.length}`}</Button>}</div>;
}
/** `full`: what will happen is told in full in the first that's offered, and a press away in the others. */
function Block({ of: m, main, full }: { of: Move; main: boolean; full: boolean }) {
  const { now, zone } = useNow(), doing = useDoing(), [leaving, leave] = useState(false), w = wordsOf(m.id), act = actOf(m), stands = m.state === 'moved' ? standsOf(m, now, zone) : null, off = !!doing.busy || !online.value, going = m.state !== 'offered' && m.state !== 'moved', kind = main ? 'go' as const : undefined, post = useRoute('connections.list', m.id === 'diary' && stands ? {} : null, { fresh: 60e3 }).data?.connections.some((c) => c.id === 'gen1-day' && connected(c));
  const start = (body: BodyOf<'moves.start'>, name: string, said = '') => { void doing.run(async () => { await confirmThen(() => call('moves.start', { params: { id: m.id }, body })); await look(); }, name).then((r) => { if (r.ok && said) say(said); }); };
  const back = async () => { if ((await doing.run(async () => { await confirmThen(() => call('moves.back', { params: { id: m.id } })); await look(); }, 'back')).ok) leave(false); };
  return <Stack gap={4}>
    {going ? <Checklist title={titleOf(m)} detail={leadOf(m).join(' ') || undefined} items={stepsOf(m)} /> : <Stack gap={2}><Text size={4} strong as="h2">{titleOf(m)}</Text>{m.state === 'offered' && <Said all={w.says} />}{stands?.when && <Text tone="mut">{stands.when}</Text>}</Stack>}
    {m.state === 'offered' && <Before of={m} full={full} />}
    <Asks of={m} main={main} doing={doing} />
    <Calendars of={m} busy={doing.busy} onAgain={(name) => start({}, name, 'Trying again')} />
    {stands && <>{stands.rows.length > 0 && <Rows>{stands.rows.map((x) => <Row key={x.id} wrap title={x.title} detail={x.detail} />)}</Rows>}<Stack gap={2}><Said all={post ? [...w.kept, 'Trips and parcels from your old mailbox still arrive.'] : w.kept} /></Stack></>}
    {m.state !== 'offered' && m.state !== 'returning' && <Plain label="Still in the older InFlite" all={m.left} />}
    {act === 'notify' && <Stack gap={3}><Banner>{m.parts.find((p) => p.needs === 'notify')?.note ?? 'Reminders will only reach you if notifications are on here.'}</Banner><Line gap={2}><Button kind={kind} href="/settings/notifications">Turn on notifications</Button>{m.state !== 'moved' && <Button disabled={off} onClick={() => start({ quiet: true }, 'quiet')}>{doing.busy === 'quiet' ? 'Moving them' : 'Move without them'}</Button>}</Line></Stack>}
    {m.state === 'stuck' && m.parts.some((p) => p.state === 'stuck' && p.needs !== 'answer') && <Stack gap={2}><Line gap={2}><Button kind={act === 'again' ? kind : undefined} disabled={off} onClick={() => start({}, 'again')}>{doing.busy === 'again' ? 'Starting' : 'Try again'}</Button>{w.without && <Button disabled={off} onClick={() => start({ without: true }, 'without')}>{doing.busy === 'without' ? 'Starting' : `Bring the rest without ${m.parts.some((p) => / without them\b/.test(p.note ?? '')) ? 'them' : 'it'}`}</Button>}</Line><Text size={2} tone="mut">{safeSaid(m)}</Text></Stack>}
    {act === 'go' && <Line><Button kind={kind} disabled={off} onClick={() => start({}, 'go')}>{doing.busy === 'go' ? 'Starting' : w.go}</Button></Line>}
    {!leaving && <Trouble of={doing.error} />}
    {m.canGoBack && (m.state === 'moved' || m.state !== 'returning' && needsYou(m)) && <Line><Button kind="plain" disabled={!!doing.busy} label={`Go back to the older InFlite with ${w.name}`} onClick={() => { doing.clear(); leave(true); }}>Go back to the older InFlite</Button></Line>}
    {leaving && <Sheet title="Go back to the older InFlite?" onClose={() => leave(false)} footer={<><Button onClick={() => leave(false)}>Stay</Button><Button kind="bad" disabled={off} onClick={() => { void back(); }}>{doing.busy === 'back' ? 'Going back' : 'Go back'}</Button></>}><Stack gap={3}>{[...w.back, ...m.parts.flatMap(leavesSaid)].map((s) => <Text key={s}>{s}</Text>)}</Stack><NeedsConnection /><Trouble of={doing.error} /></Sheet>}</Stack>;
}
function Before({ of: m, full }: { of: Move; full: boolean }) {
  const first = firstOf(m), [open, set] = useState(false), w = wordsOf(m.id); return <>
    {first.length > 0 && <div><Label>Before you start</Label><Rows>{first.map((f) => <Row key={f.id} wrap title={f.title} detail={f.detail} end={f.href && <Button href={f.href} label={`${f.act}: ${f.title}`}>{f.act}</Button>} />)}</Rows></div>}
    {full ? <Plain label="What happens" all={w.happens} /> : <Fold label="What happens" open={open} onToggle={set}><Rows>{w.happens.map((s) => <Row key={s} wrap title={s} />)}</Rows></Fold>}
    <Plain label="Stays behind" all={staysOf(m)} />{m.parts.some((p) => keptFor(p.note)) && <PutAside />}</>;
}
/** The older one says that some have gone, or two numbers can't both be right. Nothing changes until it's answered, and it's asked once. */
function Asks({ of: m, main, doing }: { of: Move; main: boolean; doing: Doing }) {
  const off = !!doing.busy || !online.value, answer = ({ id: part, said }: Asked, gone: 'keep' | 'remove') => { const here = m.parts.some((p) => p.id === part && p.state === 'moved'); void doing.run(async () => { await call('moves.answer', { params: { id: m.id, part }, body: { gone } }); await look(); }, `${gone} ${part}`).then((r) => { if (r.ok) say(said ? said[gone] : gone === 'keep' ? 'Kept here' : here ? 'Removed here too. You can undo this in Changes' : 'InFlite looks there once more, then removes what’s still gone'); }); };
  return <>{asksOf(m).map((a, i) => <Stack key={a.id} gap={3}><Banner>{a.note}</Banner><Line gap={2}><Button kind={main && !i ? 'go' : undefined} disabled={off} onClick={() => answer(a, 'keep')}>{doing.busy === `keep ${a.id}` ? 'Keeping' : a.keep}</Button><Button disabled={off} onClick={() => answer(a, 'remove')}>{doing.busy === `remove ${a.id}` ? 'Removing' : a.remove}</Button></Line><Text size={2} tone="mut">{a.under ?? `If you remove ${a.keep === 'Keep it' ? 'it' : 'them'}, you can undo that in Changes.`}</Text></Stack>)}</>;
}
/** Calendars that the older one had by a link: one it can't hand over is connected here by its own, and one that couldn't be read is tried again. (Two may have the same name, so each is known by which of them it is.) */
function Calendars({ of: m, busy, onAgain }: { of: Move; busy: string; onAgain: (name: string) => void }) {
  const need = calendarsOf(m), all = useRoute('connections.list', need ? {} : null, { fresh: 60e3 }), [open, set] = useState<{ name: string; id: string } | null>(null), [done, add] = useState<string[]>([]); if (!need) return null; const by = kindOf({ id: 'calendar-link' }, all.data?.connections ?? []), each = need.all.map((c, i) => ({ ...c, id: `${c.name}:${need.all.slice(0, i).filter((x) => x.name === c.name).length}` }));
  return <Stack gap={2}><div><Label>Calendars to connect again</Label><Rows>{each.map(({ id, name, again }) => <Thing key={id} wrap glyph="link" title={name || 'A calendar by its link'} detail={again && 'Couldn’t be read directly'} end={again ? <Button disabled={!online.value || !!busy} label={`Try again: ${name}`} onClick={() => onAgain(id)}>Try again</Button> : done.includes(id) ? <Text as="span" size={2} tone="mut">Connected</Text> : <Button disabled={!online.value || !by} label={`Connect ${name || 'a calendar'}`} onClick={() => set({ name, id })}>Connect</Button>} />)}</Rows></div>
    <Text size={2} tone="mut">{need.until}</Text>
    {open && by && <Sheet title={`Connect ${open.name || 'a calendar'}`} onClose={() => set(null)}><Text tone="mut">Its address is where you first got it: in the calendar app or on the website it came from.</Text><Connect of={by} called={open.name || undefined} onDone={() => { add((x) => [...x, open.id]); set(null); say(`${open.name || 'That calendar'} is connected`); void look(); }} /></Sheet>}</Stack>;
}
/** The morning summary isn't in the list of what moves: it's brought with a tap, where notifications are. The older one is asked each time, so not at every step of a move. */
function Morning({ going }: { going: boolean }) {
  const it = useRoute('notices.older', me.value?.has.gen1 && !going ? {} : null, { fresh: 60e3, hold: true }).data?.morning; if (!it || it.brought) return null;
  return <div><Label>Moved separately</Label><Rows><Thing wrap glyph="bell" title="Your morning summary" detail={`The older InFlite sends it at ${it.at}. You can bring it here in Notifications.`} href="/settings/notifications" /></Rows></div>;
}
