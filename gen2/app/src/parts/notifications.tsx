// Notifications, in Settings: whether they come here, what didn't, how each device is doing, and what may come and when. It's
// the only page with quiet hours or a switch for a kind; anywhere else leads here.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Choice, Empty, Field, Grid, Label, Line, Row, Rows, Stack, Switch, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, load, me, online, refresh, useRoute, type Read } from '../data.ts';
import { AmountsRow } from './amounts-row.tsx';
import { IconRow, canCount } from './icon.tsx';
import { Trouble, useDoing, useLatest } from './doing.tsx';
import { KINDS, deviceCalled, deviceSaid, groupsOf, hasTwin, hoursOf, onSince, testSaid, wentSaid, type Missed, type Mutable, type Notices } from './notified.ts';
import { useMayMail } from './may-mail.tsx';
import { useNow } from './now.ts';
import { NeedsConnection, Ready } from './state.tsx';
import { WeatherRow } from './weather-row.tsx';
import { ago } from './words.ts';
import { Morning, ThisDevice, changeYou, useNotifying } from './you.tsx';

export function Notifications() {
  const notifying = useNotifying(), list = useRoute('push.list', {}), guest = me.value?.role === 'guest', gone = notifying.state === 'on' && !!list.data && !list.stale && !list.data.devices.some((d) => d.here);
  // (it's on in this browser and InFlite has lost it, as a test may have just found: it's put right, or the switch would say what isn't so)
  useEffect(() => { if (gone) void load.quietly(() => import('../notices.ts')).then((n) => n.stayOn()).catch(() => {}); }, [gone]);
  if (!me.value) return null;
  return <Stack><ThisDevice of={notifying} />{canCount() && <Rows><IconRow state={notifying.state} /></Rows>}{list.data && <All missed={list.data.missed} />}<Devices of={list} />
    <Morning notifying={notifying} /><Kinds guest={guest} /><Quiet /><Out /><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack>;
}

/* ---- what didn't come ---- */
const again = () => refresh((n) => n === 'push.list'), FEW = 5;
/** (first, as it's what someone's here for when there's anything: Day's card and "5 notifications while it was quiet" both open this) */
const All = ({ missed }: { missed: Missed[] }) => <>{groupsOf(missed).map((g) => <Group key={g.why} {...g} />)}</>;
function Group({ title, why, all }: { title: string; why: Missed['why']; all: Missed[] }) {
  const { now, zone } = useNow(), [whole, set] = useState(false), doing = useDoing(), shown = whole ? all : all.slice(0, FEW), what = all.length > shown.length ? `Clear all ${all.length}` : 'Clear';
  // (only those that were here to be seen: one that has come since stays)
  const clear = () => void doing.run(async () => { await call('push.seen', { body: { ids: all.map((m) => m.id) } }); await again(); });
  return <div><Label end={<Button kind="plain" label={`${what} “${title}”`} disabled={!!doing.busy || !online.value} onClick={clear}>{doing.busy ? 'Clearing' : what}</Button>}>{title}</Label><Stack gap={2}>{why === 'lost' && <Text size={2} tone="mut">These couldn’t reach any of your devices.</Text>}
    <Rows>{shown.map((m) => <Row key={m.id} wrap title={m.title} detail={m.body} end={ago(m.at, now, zone)} href={m.url} />)}</Rows>{all.length > shown.length && <Button wide onClick={() => set(true)}>{`Show all ${all.length}`}</Button>}<Trouble of={doing.error} /></Stack></div>;
}

/* ---- the devices ---- */
type Tested = AnswerOf<'push.test'>['devices'];
/** Sending one now, and how it went with each of them. (The iPhone app's own page does too: ../native/notices-page.tsx) */
export function useTest() {
  const [went, set] = useState<Tested | null>(null), [came, arrived] = useState(false), asked = useRef(false), test = useDoing();
  // (this browser's service worker says when it has it, which may be before the answer comes)
  useEffect(() => { const sw = navigator.serviceWorker as ServiceWorkerContainer | undefined, hear = (e: MessageEvent<{ t?: string }>) => { if (e.data?.t === 'came' && asked.current) arrived(true); }; sw?.addEventListener('message', hear); return () => sw?.removeEventListener('message', hear); }, []);
  return { went, came, test, send: () => { asked.current = true; arrived(false); set(null); void test.run(async () => { set((await call('push.test')).devices); await again(); }); } };
}
function Devices({ of }: { of: Read<Notices> }) {
  const { now, zone, today } = useNow(), { went, came, test, send } = useTest(), off = useDoing(), clock = { now, zone, today }, some = of.data?.devices.some((d) => d.state !== 'lost');
  return <div><Label end={some && <Button kind="plain" disabled={!!test.busy || !online.value} onClick={send}>{test.busy ? 'Sending' : 'Send a test'}</Button>}>Your devices</Label>
    <Ready of={of} what="The list of your devices" lines={2} empty={(d) => !d.devices.length} none={<Empty title="No device gets notifications yet">Turn notifications on here, and on the phone you keep with you.</Empty>}>{({ devices }) => <Stack gap={2}>
      <Rows>{devices.map((d) => { const t = went?.find((x) => x.id === d.id), here = d.here, twin = hasTwin(d, devices), works = d.state === 'ok'; return <Row key={d.id} wrap title={deviceCalled(d)} detail={t ? `${here ? 'This device. ' : ''}${wentSaid(t.went, here, came)}` : deviceSaid(d, clock, twin)} end={d.weather && d.state === 'ok' ? <Button kind="plain" label={d.weather === 'left' ? `Tell ${d.name} of rain and warnings too` : `Leave rain and warnings to Weather on ${d.name}`} disabled={!!off.busy || !online.value} onClick={() => { void off.run(async () => { await call('push.also', { body: { id: d.id, also: d.weather === 'left' } }); await again(); }, d.id); }}>{d.weather === 'left' ? 'Tell it too' : 'Leave it to Weather'}</Button> : !here && (twin || !works) ? <Button kind="plain" label={`Remove ${deviceCalled(d)}${twin ? `, ${onSince(d, clock)}` : ''}`} disabled={!!off.busy || !online.value} onClick={() => { void off.run(async () => { await call('push.off', { body: { endpoint: d.id } }); await again(); if (works) say('It’s gone. If InFlite’s opened on that device again, it’s back.'); }, d.id); }}>{off.busy === d.id ? 'Removing' : 'Remove'}</Button> : undefined} />; })}</Rows>
      <Text size={2} tone="mut" live>{went ? testSaid(went, came && went.some((x) => devices.some((d) => d.here && d.id === x.id))) : ''}</Text>{some && <NeedsConnection>Sending a test needs a connection.</NeedsConnection>}</Stack>}</Ready><Trouble of={test.error ?? off.error} /></div>;
}

/* ---- what may come, and when ---- */
function Kinds({ guest }: { guest: boolean }) {
  const mails = useMayMail(), kept = (me.value?.off ?? []) as Mutable[], put = useLatest((off: Mutable[]) => changeYou({ off })), off = put.shown ?? kept;
  return <div><Label>What you’re told about</Label><Stack gap={2}><Rows>{KINDS.filter(({ kind }) => kind === 'mail' ? mails : !guest || kind !== 'fitness').flatMap(({ kind, title, detail }) => [
    <Row key={kind} wrap title={title} detail={detail} end={<Switch label={title} on={!off.includes(kind)} onChange={(on) => put.put(on ? off.filter((k) => k !== kind) : [...off, kind])} />} />, kind === 'weather' && <WeatherRow key="where" />, kind === 'money' && <AmountsRow key="amounts" />])}</Rows>
    <Text size={2} tone="mut">Reminders you set, your morning summary and anything about your account’s safety always come.</Text><Trouble of={put.error} /></Stack></div>;
}
export function Quiet() {
  const who = me.value, kept = hoursOf(who?.quiet), [from, setFrom] = useState(kept.from), [to, setTo] = useState(kept.to), doing = useDoing(), changed = from !== kept.from || to !== kept.to, same = !!from && from === to; useEffect(() => { setFrom(kept.from); setTo(kept.to); }, [who?.quiet]);
  const save = (quiet: string, what: string) => { void doing.run(() => changeYou({ quiet }), what); }, put = () => { if (from && to && !same && changed) save(`${from}-${to}`, 'hours'); };
  return <Stack gap={3}><Rows><Row wrap title="Quiet hours" detail="What comes between two times you choose waits, then comes as one." end={<Switch label="Quiet hours" on={doing.busy === 'on' || (doing.busy !== 'off' && kept.on)} onChange={(on) => save(on ? `${kept.from}-${kept.to}` : '', on ? 'on' : 'off')} />} /></Rows>
    {kept.on && <Grid min="small"><Field label="From" type="time" data-kept={from === kept.from || undefined} value={from} onInput={setFrom} onEnter={put} /><Field label="To" type="time" data-kept={to === kept.to || undefined} value={to} onInput={setTo} onEnter={put} error={same ? 'Choose two different times.' : undefined} /></Grid>}
    {kept.on && changed && from && to && !same && <Line><Button disabled={!!doing.busy} onClick={put}>{`Change them to ${from} to ${to}`}</Button></Line>}
    <Text size={2} tone="mut">{kept.on ? who?.off?.includes('weather') ? 'Reminders you set and your morning summary still come.' : 'Reminders you set, your morning summary, and amber and red warnings still come.' : who?.quiet === null && !who.off?.includes('weather') ? 'Rain notices wait from 22:00 to 07:00 anyway.' : 'Nothing waits, whatever the hour.'}</Text><Trouble of={doing.error} /></Stack>;
}
/** While they're out training, by what's in their day. */
function Out() {
  const put = useLatest((ride: 'all' | 'apps' | 'none') => changeYou({ ride }));
  return <div><Label>While you’re out</Label><Stack gap={2}><Choice label="While you’re out" value={put.shown ?? me.value?.ride ?? 'all'} onChange={put.put} options={[{ value: 'all', label: 'Hold everything' }, { value: 'apps', label: 'All but messages' }, { value: 'none', label: 'Hold nothing' }]} />
    <Text size={2} tone="mut">For a planned ride, run or walk with a time. What was held comes as one when you’re back.</Text><Trouble of={put.error} /></Stack></div>;
}
