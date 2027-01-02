// What InFlite is connected to: what each may do, when it last read, what it has read and changed, and stopping it.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, DayNote, Detail, Empty, Facts, Label, Line, Row, Rows, Sheet, Stack, Text, Waiting, say, useNarrow } from '@inflite/ui';
import { callIt } from '@inflite/contract/whence.ts';
import { call, load, me, refresh, useRoute } from '../data.ts';
import { at, go, useTitle, type ScreenProps } from '../router.ts';
import { BringFile } from '../parts/bring.tsx';
import { Connect } from '../parts/connect.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { DRIVE } from '../parts/drive.ts';
import { FromHere } from '../parts/fit/from.tsx';
import { byLink, connected, kindOf, linksOf, mayDo, returned, saidOnce, type Connection } from '../parts/getting-in.ts';
import { inApp, usePhone } from '../parts/in-app.ts';
import { useNow } from '../parts/now.ts';
import { whenSaid } from '../parts/said.ts';
import { Gone, NeedsConnection, Ready } from '../parts/state.tsx';
import { ago, cap, count, dateName, dayAt } from '../parts/words.ts';

const again = () => refresh((n, s) => s === 'live' || n === 'access.list' || n === 'day.get');
/** What came of signing in to one, for as long as this page says it: the iPhone app's own page for it says it too (../native/connections.tsx). */
export const cameBack = signal<Record<string, string> | null>(null);
export default function Connections({ params, query }: ScreenProps) {
  const guest = me.value?.role === 'guest', all = useRoute('connections.list', guest ? null : {}), { now, zone } = useNow(), back = cameBack.value; useTitle('Connections');
  // (said once: the address is put back, so that opening it again doesn't say it again)
  useEffect(() => { if (query.on || query.not) { cameBack.value = query; go(at.peek().path.split('?')[0]!, { replace: true }); void again(); } }, [query.on, query.not]);
  useEffect(() => () => { cameBack.value = null; }, []);
  // (somewhere to keep files, not something that's read: it's looked after with them)
  const files = params.id === DRIVE && !guest; useEffect(() => { if (files) go('/settings/storage', { replace: true }); }, [files]); if (files) return <Waiting label="Opening Storage" />;
  if (guest) return <Detail title="Connections"><Empty title="Guests can’t connect anything">You see what’s shared with you. To connect your own calendars, ask whoever invited you to make you a member.</Empty></Detail>;
  const group = (label: string, all: Connection[]) => { const { over, rows } = saidOnce(all, now, zone); return all.length > 0 && <div><Label>{label}</Label>{over && <DayNote>{over}</DayNote>}<Rows>{rows.map(({ of: c, detail }) => <Row key={c.id} wrap title={c.name} detail={detail} href={c.state === 'soon' ? undefined : c.id === DRIVE ? '/settings/storage' : `/settings/connections/${c.id}`} />)}</Rows></div>; };
  if (params.id) return <Ready of={all} what="That connection">{({ connections: all }) => { const connections = linksOf(all, me.value?.has.older), c = connections.find((x) => x.id === params.id); return c ? <One key={c.id} of={c} all={connections} /> : <Elsewhere id={params.id!} />; }}</Ready>;
  return <Detail title="Connections" lead="Each one reads only what it says, and you can stop it at any time."><Ready of={all} what="Your connections" lines={5}>{({ connections: all }) => { const connections = linksOf(all, me.value?.has.older), on = connections.filter(connected), off = connections.filter((c) => c.state === 'off'), soon = connections.filter((c) => c.state === 'soon'), said = back && returned(back, connections); return <Stack>
    {said && <Banner tone={said.ok ? undefined : 'bad'} action={!said.ok && connections.some((c) => c.id === said.id) ? <Button href={`/settings/connections/${said.id}`}>Try again</Button> : undefined}>{said.say}</Banner>}
    {group('Connected', on)}{!on.length && <Text>Nothing’s connected yet. A calendar’s a good one to start with.</Text>}
    {group(on.length ? 'You could add' : 'Choose one', off)}{group('Waiting on someone else', soon)}<BringFile /></Stack>; }}</Ready></Detail>;
}
/** What may have moved here with nothing to be said of it: somebody new had none of it there, and hears nothing of a move. */
export const HERE: Partial<Record<string, string>> = { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders', 'gen1-markets': 'Investments' };
/** One that isn't in the list. What has moved here from the older InFlite isn't something it's connected to any more, and it says so. */
function Elsewhere({ id }: { id: string }) {
  const { data, waiting } = useRoute('moves.list', id.startsWith('gen1-') ? {} : null), part = data?.moves.flatMap((m) => m.parts).find((p) => p.id === id); if (waiting) return <Waiting label="Opening that connection" />;
  if (data && !data.moves.length && !data.unsaid && me.value?.has.gen1 && !me.value.has.older && HERE[id]) return <Detail title={HERE[id]}><Empty title="It’s kept here now" action={<Button href="/settings/connections">See them all</Button>}>There’s nothing to connect for it.</Empty></Detail>;
  return part?.state === 'moved' ? <Detail title={part.name}><Empty title="It’s kept here now" action={<Button href="/settings/moved">See how it moved</Button>}>This came from the older InFlite, and has moved here. There’s nothing to connect any more.</Empty></Detail> : <Gone what="That connection" href="/settings/connections" back="See them all" />;
}
export const DID = { read: 'Read', changed: 'Changed', connected: 'Connected', paused: 'Paused', failed: 'Failed', removed: 'Removed' };
/** Pausing it, reading it now, and one that's just been connected: this page's, and the iPhone app's own (../native/connection-page.tsx). */
export function useKeeping(c: Connection, all: Connection[], o: { added: () => void }) {
  const doing = useDoing();
  const set = async (body: { paused?: boolean; sync?: true }, said: string) => { if ((await doing.run(() => call('connections.set', { params: { id: c.id }, body }))).ok) { await again(); say(said); } };
  // (each calendar by its link is a connection of its own, with its own address, which is in the list by the time it's opened. The same address twice is the one there is)
  const done = async (id?: string) => { const had = all.find((x) => x.id === id && x.state === 'on'); say(had ? `${had.name} was connected already` : `${callIt((c.many ? kindOf(c, all) : undefined)?.name ?? c.name, true)} is connected`); await again(); o.added(); if (id && id !== c.id && at.peek().path.split('?')[0] === `/settings/connections/${c.id}`) go(`/settings/connections/${id}`, { replace: !connected(c) }); };
  return { set, done, doing };
}
/** What's asked before it's stopped, and whether what it brought goes too. */
export function Disconnect({ of: c, onClose }: { of: Connection; onClose: () => void }) {
  const doing = useDoing(), theirs = c.signIn === 'key';
  const stop = async (keep: boolean) => { if ((await doing.run(async () => { if (inApp()) await (await load(() => import('../native.ts'))).healthOff(c.id); return call('connections.end', { params: { id: c.id }, query: keep ? { keep: '1' } as never : {} }); })).ok) { onClose(); void again(); say(keep ? `${callIt(c.name, true)} is disconnected` : `${callIt(c.name, true)} is disconnected, and what it brought is going`); go('/settings/connections', { replace: true }); } };
  return <Sheet of="" title={`Disconnect ${callIt(c.name)}?`} onClose={onClose} footer={<Button onClick={onClose}>Stay connected</Button>}><Text>{`InFlite stops ${theirs ? 'taking things from' : 'reading'} ${callIt(c.name)}, and forgets how to. Nothing’s deleted there. If you delete what it brought here, it’s gone for good, with anything you’ve added to it.`}</Text><Stack gap={2}><Button kind="bad" wide disabled={!!doing.busy} onClick={() => { void stop(false); }}>Disconnect, and delete what it brought</Button><Button wide disabled={!!doing.busy} onClick={() => { void stop(true); }}>Disconnect, and keep what it brought</Button></Stack><Trouble of={doing.error} /></Sheet>;
}
function One({ of: c, all }: { of: Connection; all: Connection[] }) {
  const { now, zone, today } = useNow(), on = connected(c), log = useRoute('connections.log', on ? { params: { id: c.id } } : null), [ending, end] = useState(false), [anew, over] = useState(false), [few, less] = useState(true), [adding, added] = useState(!on), [keyed, key] = useState(false), theirs = c.signIn === 'key', phone = usePhone(), [more, another] = useState(false), kind = c.many ? kindOf(c, all) : undefined, narrow = useNarrow();
  const { set, done, doing } = useKeeping(c, all, { added: () => { added(false); another(false); } });
  const back = !narrow && <Line><Button href="/settings/connections" glyph="back">All connections</Button></Line>;
  // (a key that's only shown once stays until it's been copied, though it's connected by then)
  if (!on || adding) return <Detail title={c.name} lead={c.gives}>{back}{!keyed && <div><Label>What it may do</Label><Stack gap={1}>{mayDo(c).map((x) => <Text key={x} tone="mut">{x}</Text>)}</Stack></div>}{c.state === 'soon' ? <Banner>{c.note ?? 'This isn’t ready yet.'}</Banner> : <Connect of={c} onKey={() => key(true)} onDone={(id) => { void done(id); }} />}</Detail>;
  return <Detail title={c.name} lead={byLink(c) ?? c.account ?? c.gives}>{back}
    {c.state === 'signed-out' && <Banner tone="bad">{c.note ?? `${callIt(c.name, true)} needs you to sign in again. What it brought before is still here.`}</Banner>}{c.state === 'failing' && <Banner tone="bad">{c.note ?? `${callIt(c.name, true)} isn’t answering. InFlite keeps trying.`}</Banner>}{c.state === 'paused' && <Banner>It’s paused. Nothing’s read or changed until you start it again.</Banner>}
    {c.state === 'signed-out' ? <Connect of={c} again onDone={() => { say(`${callIt(c.name, true)} is connected again`); }} /> : <Line gap={2}>{!theirs && c.state !== 'paused' && <Button disabled={!!doing.busy} glyph="repeat" onClick={() => { void set({ sync: true }, `Reading ${callIt(c.name)} now`); }}>Read it now</Button>}<Button disabled={!!doing.busy} onClick={() => { void set({ paused: c.state !== 'paused' }, c.state === 'paused' ? `${callIt(c.name, true)} is going again` : `${callIt(c.name, true)} is paused`); }}>{c.state === 'paused' ? 'Start it again' : 'Pause it'}</Button><Button disabled={!!doing.busy} onClick={() => end(true)}>Disconnect</Button></Line>}
    <Trouble of={doing.error} /><NeedsConnection>Changing a connection needs one.</NeedsConnection>
    {phone && c.id === 'apple-health' && c.state !== 'paused' && <phone.HealthHere of={c} on onDone={() => { void again(); say('This iPhone sends it now'); }} />}
    <Facts items={[['What it may do', <>{mayDo(c).map((x) => <Text key={x} size={2} tone="mut">{x}</Text>)}</>], [theirs ? 'Last sent' : 'Last read', c.lastSync ? cap(whenSaid(c.lastSync, zone, now)) : 'Not yet'], ...(c.nextSync && !theirs ? [['Next', Date.parse(c.nextSync) <= now ? 'In a moment' : cap(whenSaid(c.nextSync, zone, now))] as [string, string]] : []), ['So far', `${count(c.read, 'thing')} read${c.writes.length ? `, ${count(c.changed, 'thing')} changed there` : ''}`], ...(c.connected ? [['Connected', dateName(dayAt(zone, c.connected), today)] as [string, string]] : [])]} />
    {c.reads.includes('activity') && <FromHere of={c} all={all} />}
    <Ready of={log} what="What it’s done" lines={2}>{({ log: all }) => !all.length ? null : <div><Label>What it’s done</Label><Rows>{(few ? all.slice(0, 5) : all).map((l, i) => <Row key={`${l.at}${i}`} wrap title={l.say || DID[l.did]} detail={ago(l.at, now, zone)} />)}</Rows>{few && all.length > 5 && <Button kind="plain" onClick={() => less(false)}>{`Show all ${all.length}`}</Button>}</div>}</Ready>
    {theirs && <Line><Button onClick={() => over(true)}>{c.id === 'apple-health' ? 'Get a new prompt' : 'Make a new key'}</Button></Line>}{anew && <Sheet of="" title={c.id === 'apple-health' ? 'A new prompt' : `A new key for ${callIt(c.name)}`} onClose={() => over(false)}><Connect of={c} again onDone={() => over(false)} /></Sheet>}
    {c.state === 'signed-out' && <Line><Button disabled={!!doing.busy} onClick={() => end(true)}>Disconnect</Button></Line>}
    {kind && <Line><Button glyph="plus" onClick={() => another(true)}>Add another</Button></Line>}{more && kind && <Sheet of="" title="Add another calendar" onClose={() => another(false)}><Connect of={kind} called="this calendar" onDone={(id) => { void done(id); }} /></Sheet>}
    {ending && <Disconnect of={c} onClose={() => end(false)} />}</Detail>;
}
