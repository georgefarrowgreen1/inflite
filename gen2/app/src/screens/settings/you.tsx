// You, how it looks, and what tells you things.
import { useState } from 'preact/hooks';
import { Button, Choice, Facts, Field, Label, Line, Rows, Select, Stack, Text, say } from '@inflite/ui';
import { me } from '../../data.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { AmountsRow } from '../../parts/amounts-row.tsx';
import { useNow } from '../../parts/now.ts';
import { PlacePick, TickRow } from '../../parts/pick.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import { Morning, ThisDevice, changeYou, useNotifying } from '../../parts/you.tsx';
import { dateName, dayAt, timeAt } from '../../parts/words.ts';

const zones = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return []; } };
const zoneName = (z: string) => z.replaceAll('_', ' ').split('/').reverse().join(', ');
export function You() {
  const who = me.value, { now, zone, today } = useNow(), [name, set] = useState(who?.name ?? ''), doing = useDoing(), bad = doing.error; if (!who) return null;
  const save = async (body: Parameters<typeof changeYou>[0], said: string, what: string) => { if ((await doing.run(() => changeYou(body), what)).ok) say(said); }, renamed = !!name.trim() && name.trim() !== who.name, all = zones();
  return <Stack><Stack gap={2}><Field label="Your name" data-kept={!renamed || undefined} value={name} onInput={set} autoComplete="name" maxLength={80} hint="What people you share with see." error={bad?.field === 'name' ? bad.message : undefined} onEnter={() => { if (renamed) void save({ name: name.trim() }, 'Your name is changed', 'name'); }} />{renamed && <Line><Button disabled={!!doing.busy} onClick={() => { void save({ name: name.trim() }, 'Your name is changed', 'name'); }}>Save your name</Button></Line>}</Stack>
    <div><Label end={who.home && <Button kind="plain" disabled={!!doing.busy} onClick={() => { void save({ home: null }, 'Home is forgotten', 'home'); }}>Forget it</Button>}>Home</Label><Stack gap={2}><Text tone="mut" size={2}>{who.home ? `${who.home.label}. The weather in your day is for here, and it’s where you set off from. Only you can see it.` : 'Say where home is, for the weather in your day and when to set off. Only you can see it.'}</Text><PlacePick label={who.home ? 'Somewhere else' : 'Find it'} onPick={(p) => { void save({ home: { label: p.label, lat: p.lat, lon: p.lon } }, `Home is ${p.label}`, 'home'); }} /></Stack></div>
    <Select label="Time zone" value={who.zone} hint={`It’s ${timeAt(zone, now)} there now.`} onChange={(z) => { void save({ zone: z }, 'Your time zone is changed', 'zone'); }} options={(all.includes(who.zone) ? all : [who.zone, ...all]).map((z) => ({ value: z, label: zoneName(z) }))} />
    <Trouble of={bad} but={['name']} /><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    <Facts items={[...(who.email ? [['Email', who.email] as [string, string]] : []), ['On InFlite since', dateName(dayAt(zone, who.created), today)], ['You’re here as', who.role === 'guest' ? 'A guest, seeing what’s shared with you' : who.role === 'owner' ? 'The person who runs this InFlite' : 'A member']]} /></Stack>;
}

const APPS = [['weather', 'Weather'], ['fitness', 'Fitness'], ['money', 'Money'], ['mail', 'Mail'], ['astra', 'Astra']] as const, USUAL = ['weather', 'fitness', 'money', 'mail'];
export function Look() {
  const who = me.value, theme = useLatest((theme: 'auto' | 'light' | 'dark') => changeYou({ theme })), pins = useLatest((pinned: string[]) => changeYou({ pinned })); if (!who) return null; const pinned = pins.shown ?? (who.pinned.length ? who.pinned : USUAL);
  const pin = (id: string, on: boolean) => { const next = on ? [...pinned, id] : pinned.filter((p) => p !== id); if (next.length) pins.put(next); else { pins.put(pinned); say('Keep at least one, or the usual four come back.'); } };
  return <Stack><div><Label>Theme</Label><Choice label="Theme" value={theme.shown ?? who.theme} onChange={theme.put} options={[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
    <Text tone="mut" size={2}>Automatic follows this device. Text follows the size you’ve chosen in your device’s or browser’s settings.</Text>
    <div><Label>Beside the places</Label><Rows>{APPS.map(([id, label]) => <TickRow key={id} label={label} on={pinned.includes(id)} onChange={(on) => pin(id, on)} />)}</Rows></div><Text tone="mut" size={2}>On a wide screen, these are in the bar on the left. They’re always in Library.</Text>
    <Trouble of={theme.error ?? pins.error} /><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack>;
}

export function Notifications() {
  const notifying = useNotifying();
  return <Stack><ThisDevice of={notifying} /><Morning notifying={notifying} />{me.value?.role !== 'guest' && <div><Label>Investments</Label><Rows><AmountsRow /></Rows></div>}<Text tone="mut" size={2}>You’re told about reminders you’ve set, prices you’ve asked to hear about, mail that’s worth it, a time that’s been settled, a ride a rule has moved, and anything to do with who can get in. Nothing else.</Text></Stack>;
}
