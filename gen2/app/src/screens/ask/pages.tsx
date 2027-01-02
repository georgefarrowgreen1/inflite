// What's behind Ask: what it remembers, the model this device can run, and what was asked before.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Choice, Detail, Empty, Field, Label, Line, Progress, RoundButton, Row, Rows, Sheet, Stack, Switch, Text, Waiting, say } from '@inflite/ui';
import { online, useRoute } from '../../data.ts';
import { useUnlock } from '../../parts/locked.tsx';
import { useNow } from '../../parts/now.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { ago, cap, count } from '../../parts/words.ts';
import { at } from '../../router.ts';
import { proposedBy } from './planner.ts';
import type { Plan } from './records.ts';
import { apple, chooseApple, engine, fetchModel, look, removeModel, stop, type Size } from './engine.ts';
import type { Row as Fact, Tier } from './hive.ts';
import { LONGEST, MOST, correct, forget, forgetAll, memory, recall, remember, reread } from './memory.ts';
import { PLANS_KEPT, lookBack, past, talk, threads, type Past } from './talk.ts';

/* ---- what it remembers ---- */
export function Unlock({ none, onDone }: { none: boolean; onDone?: () => void }) {
  const lock = useUnlock(async () => { await reread(); onDone?.(); });
  return <Stack gap={2}><Line><Button kind="go" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : none ? 'Make my key' : 'Open with your passkey'}</Button></Line>{lock.trouble}{lock.sheet}</Stack>;
}
export function MemoryPage() {
  const m = memory.value, [text, write] = useState(''), [busy, set] = useState(false), [open, edit] = useState<Fact | null>(null), [sure, ask] = useState(false); useEffect(() => { void recall(true); }, []);
  if (!m) return <Waiting label="Opening what Ask remembers" />;
  if (m.state !== 'open') return m.state === 'off' ? <Empty title="It can’t be opened just now" action={<Button onClick={() => { void recall(true); }}>Try again</Button>}>{m.why}</Empty>
    : <Card title={m.state === 'none' ? 'A key keeps this private' : 'Locked on this device'}><Stack gap={3}><Text>{m.state === 'none' ? 'What you tell Ask about yourself is locked with your account key, so that only you can read it. You haven’t got one yet.' : 'What you’ve told Ask is locked with your account key, and this device hasn’t opened it.'}</Text><Unlock none={m.state === 'none'} /></Stack></Card>;
  const add = async () => { if (!text.trim() || busy) return; set(true); const why = await remember(text); set(false); if (why) say(why); else { write(''); say('Remembered'); } }, full = m.rows.length >= MOST;
  const drop = async (f: Fact) => { edit(null); await forget([f.id]); say('Forgotten', () => { void remember(f.text); }); };
  return <Stack gap={4}><Text tone="mut">Things you’ve told Ask, such as “my sister is Ada” or “I ride on Sundays”. It uses them when you ask for something. They’re on this device only, locked with your account key. Press one to put it right.</Text>
    {m.rows.length ? <Rows>{m.rows.map((f) => <Row key={f.id} wrap title={f.text} onOpen={() => edit(f)} end={<RoundButton glyph="bin" label={`Forget: ${f.text}`} onClick={() => { void drop(f); }} />} />)}</Rows> : <Card title="Nothing yet">Tell it something here, or say “remember that…” to Ask.</Card>}
    {full ? <Text size={2}>That’s as much as Ask can remember. Forget something to make room.</Text> : <Stack gap={2}><Field label="Something to remember" value={text} maxLength={LONGEST} onInput={write} onEnter={() => { void add(); }} /><Line><Button kind="go" disabled={!text.trim() || busy} onClick={() => { void add(); }}>Remember it</Button></Line></Stack>}
    {m.rows.length > 0 && <Line><Button kind="plain" glyph="bin" onClick={() => ask(true)}>Forget everything</Button></Line>}
    {open && <FactSheet key={open.id} of={open} onClose={() => edit(null)} onForget={() => { void drop(open); }} />}
    {sure && <Sheet title="Forget everything?" onClose={() => ask(false)} footer={<><Button kind="bad" onClick={() => { ask(false); void forgetAll().then(() => say('Everything’s been forgotten')); }}>Forget everything</Button><Button onClick={() => ask(false)}>Keep it</Button></>}><Text>{`${cap(count(m.rows.length, 'thing'))} you’ve told Ask will go from this device. This can’t be undone.`}</Text></Sheet>}</Stack>;
}
export function FactSheet({ of: f, onClose, onForget }: { of: Fact; onClose: () => void; onForget: () => void }) {
  const [text, write] = useState(f.text), save = () => { onClose(); if (text.trim() !== f.text) void correct(f.id, text).then((m) => say(m.state === 'open' ? 'Put right' : m.why ?? 'That couldn’t be saved.')); };
  return <Sheet title="Put this right" onClose={onClose} footer={<><Button kind="go" disabled={!text.trim()} onClick={save}>Save</Button><Button onClick={onForget}>Forget it</Button></>}><Field label="What Ask remembers" rows={3} value={text} maxLength={LONGEST} onInput={write} /></Sheet>;
}

/* ---- the model ---- */
export const NAMES: Record<Tier, string> = { compact: 'Small', standard: 'Medium', plus: 'Large' };
export const SAYS: Record<Tier, string> = { compact: 'The quickest, and the least able. It suits an older phone.', standard: 'Better sentences. It suits a recent phone or any laptop.', plus: 'The best of the three. It needs this device’s graphics chip, which it has.' };
export function DevicePage() { useEffect(() => { void look(true); }, []); return apple.value ? <Apple of={apple.value} /> : <Downloaded />; }
export const APPLE = { ready: 'It’s already on this iPhone, so there’s nothing to download.', off: 'It comes with Apple Intelligence, which is off. Turn that on in Settings on this iPhone, then come back.', getting: 'This iPhone is still fetching it. Ask uses it as soon as it’s here.' };
/** In the iPhone app, on a phone that can have it: it's used in place of any that's downloaded, so none's offered. */
function Apple({ of: a }: { of: NonNullable<typeof apple.value> }) {
  const e = engine.value, old = e && 'sizes' in e ? e.sizes.filter((s) => s.here) : [];
  return <Stack gap={4}><Text tone="mut">Ask understands the way you say things, can talk something over with you, and can sum up a note or an email. Nothing you say or it reads leaves this iPhone to be answered.</Text>
    <Card title="Apple’s model" actions={<Switch label="Use Apple’s model" on={a.chosen} onChange={(on) => { chooseApple(on); say(on ? 'Ask uses Apple’s model' : 'Ask doesn’t use Apple’s model now'); }} />}><Stack gap={2}><Text>{APPLE[a.state]}</Text><Text size={2}>{a.chosen ? 'Dates, names and amounts are checked against your records before you see them. It can still get things wrong.' : 'Ask still finds things, answers from your records and makes plans.'}</Text></Stack></Card>
    {old.length > 0 && <Card title="The one you downloaded" actions={<Button onClick={() => { void removeModel().then(() => say('Removed from this device')); }}>Remove it</Button>}><Text>{`Ask doesn’t need it here now. Removing it frees ${old.map((s) => s.size).join(' and ')}.`}</Text></Card>}</Stack>;
}
function Downloaded() {
  const e = engine.value, [tier, pick] = useState<Tier | null>(null), [sure, ask] = useState(false);
  if (!e) return <Waiting label="Checking this device" />; if (e.state === 'cannot') return <Card title="Not on this browser">{`${e.why} Ask works here without one.`}</Card>; if (e.state === 'missing') return <Empty title="This couldn’t be checked" action={<Button onClick={() => { void look(true); }}>Try again</Button>}>{e.why}</Empty>;
  if (!('sizes' in e)) return null; const want = e.sizes.find((s) => s.tier === (tier ?? e.tier)) ?? e.sizes[0]!, on = e.state === 'on', here = e.sizes.filter((s) => s.here), get = (s: Size) => { pick(null); void fetchModel(s.tier); };
  return <Stack gap={4}><Text tone="mut">Ask finds things, answers from your records and makes plans without this. With a model on this device, it can also read what it finds and put the answer into a sentence. It runs here: nothing it reads leaves the device, and it says so when the answer isn’t there.</Text>
    {e.state === 'getting' ? <Card title={`Downloading ${e.size}`} actions={<Button onClick={stop}>Stop</Button>}><Stack gap={2}><Progress label={`${Math.floor(e.percent)}% done`} value={e.percent / 100} /><Text size={2}>You can go on using InFlite. If it stops, it picks up from where it was.</Text></Stack></Card>
      : <>{on && <Card title="It’s on this device" actions={<Button onClick={() => ask(true)}>Remove it</Button>}><Text>{`${here.map((s) => `${NAMES[s.tier]}, ${s.size}`).join('; ')}. ${e.keeps ?? ''}`}</Text></Card>}
        <div>{(e.sizes.length > 1 || !on) && <Label>{on ? 'Another size' : 'Which one'}</Label>}<Card><Stack gap={3}>{e.sizes.length > 1 && <Choice label="Size" value={want.tier} onChange={pick} options={e.sizes.map((s) => ({ value: s.tier, label: NAMES[s.tier] }))} />}<Text>{`${want.size}. ${SAYS[want.tier]}`}</Text>{e.why && <Text tone="bad" live>{e.why}</Text>}{want.here ? <Text size={2}>This one’s here already.</Text> : <Line><Button kind="go" disabled={!online.value} onClick={() => get(want)}>{`Download ${want.size}`}</Button></Line>}<NeedsConnection>The download needs a connection.</NeedsConnection></Stack></Card></div></>}
    <Text size={2} tone="mut">It works on an iPhone, iPad or Mac with Safari 16.4 or newer, and on Android, Windows, Mac and Linux with an up-to-date Chrome, Edge or Firefox. Use Wi-Fi: it’s a large file.</Text>
    {sure && <Sheet title="Remove the model?" onClose={() => ask(false)} footer={<><Button kind="bad" onClick={() => { ask(false); void removeModel().then(() => say('Removed from this device')); }}>Remove it</Button><Button onClick={() => ask(false)}>Keep it</Button></>}><Text>{`That frees ${here.map((s) => s.size).join(' and ')}. Ask goes on finding, answering and planning, and you can download it again.`}</Text></Sheet>}</Stack>;
}

/* ---- what was asked before ---- */
export function EarlierPage() {
  const { now, zone } = useNow(), all = past.value, [sure, ask] = useState(false), load = lookBack; useEffect(() => { void load(); }, []);
  const plans = useRoute('plans.list', {}).data?.plans.filter((p) => p.state === 'done' || p.state === 'part-done') ?? [];
  const drop = async (p: Past) => { const t = await threads(), was = await t?.get(p.id).catch(() => null); try { await t?.remove(p.id); } catch { say('That couldn’t be removed.'); return; } await load(); say('Removed', was ? () => { void t!.save(was).then(load); } : undefined); };
  return <Stack gap={4}>{all === null ? <Waiting label="Opening your conversations" /> : all === 'off' ? <Empty title="Conversations can’t be kept here" action={<Button onClick={() => { void load(); }}>Try again</Button>}>This browser won’t keep them, which is usual in a private window. Ask still works.</Empty> : !all.length ? <Empty title="No conversations yet" action={<Button kind="go" href="/ask">Ask something</Button>}>{`What you ask is kept on this device, sealed, so you can come back to it. ${PLANS_KEPT}`}</Empty>
    : <><Text tone="mut">{`These are on this device only, and sealed here. ${PLANS_KEPT} Answers that came from your records aren’t kept, so ask again to see them as they are now.`}</Text><Rows>{all.map((p) => <Row key={p.id} title={p.title} detail={`${cap(ago(p.updated, now, zone))}, ${count(p.count, 'thing')} asked`} href={p.id === talk.value.id ? '/ask' : `/ask/${p.id}`} end={<RoundButton glyph="bin" label={`Remove: ${p.title}`} onClick={() => { void drop(p); }} />} />)}</Rows><Line><Button kind="plain" glyph="bin" onClick={() => ask(true)}>Remove them all</Button></Line></>}
    {plans.length > 0 && <div><Label>Plans that were done</Label><Rows>{plans.map((p) => <Row key={p.id} title={p.title} detail={count(p.steps.length, 'step')} href={`/ask/plan/${p.id}`} />)}</Rows></div>}
    {sure && <Sheet title="Remove every conversation?" onClose={() => ask(false)} footer={<><Button kind="bad" onClick={() => { ask(false); void threads().then((t) => t?.clear()).then(load).then(() => say('Removed')); }}>Remove them all</Button><Button onClick={() => ask(false)}>Keep them</Button></>}><Text>What you’ve asked goes from this device. What Ask did for you stays. This can’t be undone.</Text></Sheet>}</Stack>;
}
/** Beside Ask on a wide screen: the plans that wait for a yes, and what was asked lately. */
export function Behind({ plans }: { plans: Plan[] }) {
  const { now, zone } = useNow(), all = Array.isArray(past.value) ? past.value : [], here = at.value.path;
  return <Detail title={plans.length ? 'Waiting for you' : 'Earlier'}>{plans.length > 0 && <Rows>{plans.map((p) => <Row key={p.id} title={p.title} detail={`${count(p.steps.length, 'step')}. ${proposedBy(p)}`} href={`/ask/plan/${p.id}`} on={here === `/ask/plan/${p.id}`} />)}</Rows>}
    {all.length > 0 && <div>{plans.length > 0 && <Label>Earlier</Label>}<Stack gap={3}><Rows>{all.slice(0, 12).map((p) => <Row key={p.id} title={p.title} detail={`${cap(ago(p.updated, now, zone))}, ${count(p.count, 'thing')} asked`} href={p.id === talk.value.id ? '/ask' : `/ask/${p.id}`} on={p.id === talk.value.id} />)}</Rows><Text size={2} tone="mut">{`These are on this device only, and sealed here. ${PLANS_KEPT}`}</Text></Stack></div>}</Detail>;
}
