// You, how it looks, and what tells you things.
import { useState } from 'preact/hooks';
import { Button, Choice, Facts, Field, IconPicks, Label, Line, Row, Rows, Select, Stack, Text, say } from '@inflite/ui';
import { home } from '../../chat/home.ts';
import { failed, me } from '../../data.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { Email } from '../../parts/email.tsx';
import { ICONS } from '../../parts/icons.ts';
import { inApp, usePhone } from '../../parts/in-app.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { useNow } from '../../parts/now.ts';
import { YourPhoto } from '../../parts/photo.tsx';
import { PlacePick, TickRow } from '../../parts/pick.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import { NONE, hidden } from '../../parts/shows.ts';
import ShowsSheet from '../../parts/shows.tsx';
import { Units } from '../../parts/units.tsx';
import { changeYou } from '../../parts/you.tsx';
import { dateName, dayAt, timeAt } from '../../parts/words.ts';

export const zones = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return []; } };
export const zoneName = (z: string) => z.replaceAll('_', ' ').split('/').reverse().join(', ');
export function You() {
  const who = me.value, { now, zone, today } = useNow(), [name, set] = useState(who?.name ?? ''), doing = useDoing(), bad = doing.error; if (!who) return null;
  const save = async (body: Parameters<typeof changeYou>[0], said: string, what: string) => { if ((await doing.run(() => changeYou(body), what)).ok) say(said); }, renamed = !!name.trim() && name.trim() !== who.name, all = zones();
  const forget = async (was: NonNullable<typeof who.home>) => { if ((await doing.run(() => changeYou({ home: null }), 'home')).ok) say('Home is forgotten', () => { changeYou({ home: was }).then(() => say(`Home is ${was.label}`), (e) => say(failed(e).message)); }); };
  return <Stack><Stack gap={2}><YourPhoto />{home.value === 'here' && <Text size={2} tone="mut">People you chat with see your photo, and so does anyone you ask to chat, so they know who’s asking.</Text>}</Stack><Stack gap={2}><Field label="Your name" data-kept={!renamed || undefined} value={name} onInput={set} autoComplete="name" maxLength={80} hint="What people you share with see." error={bad?.field === 'name' ? bad.message : undefined} onEnter={() => { if (renamed) void save({ name: name.trim() }, 'Your name is changed', 'name'); }} />{renamed && <Line><Button disabled={!!doing.busy} onClick={() => { void save({ name: name.trim() }, 'Your name is changed', 'name'); }}>Save your name</Button></Line>}</Stack><Email />
    <div><Label end={who.home && <Button kind="plain" disabled={!!doing.busy} onClick={() => { void forget(who.home!); }}>Forget it</Button>}>Home</Label><Stack gap={2}><Text tone="mut" size={2}>{who.home ? `${who.home.label}. The weather in your day is for here, and it’s where you set off from. Only you can see it.` : 'Say where home is, for the weather in your day and when to set off. Only you can see it.'}</Text><PlacePick label={who.home ? 'Somewhere else' : 'Find it'} onPick={(p) => { void save({ home: { label: p.label, lat: p.lat, lon: p.lon } }, `Home is ${p.label}`, 'home'); }} /></Stack></div>
    <Select label="Time zone" value={who.zone} hint={`It’s ${timeAt(zone, now)} there now.`} onChange={(z) => { void save({ zone: z }, 'Your time zone is changed', 'zone'); }} options={(all.includes(who.zone) ? all : [who.zone, ...all]).map((z) => ({ value: z, label: zoneName(z) }))} />
    <Trouble of={bad} but={['name']} /><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    <Facts items={[['On InFlite since', dateName(dayAt(zone, who.created), today)], ['You’re here as', who.role === 'guest' ? 'A guest, seeing what’s shared with you' : who.role === 'owner' ? 'The person who runs this InFlite' : 'A member']]} />
    <Text size={2} tone="mut">Have another InFlite account? Sign in with that one, and delete this one here.</Text></Stack>;
}

/** InFlite's own icon, for this device. public/theme.js puts it on the tab, and reads it as InFlite opens. (The iPhone app's is in the app.) */
function Icon() {
  const [icon, set] = useState(() => document.documentElement.dataset.icon ?? 'porcelain'), pick = (i: string) => { set(i); document.documentElement.dataset.icon = i; try { localStorage.setItem('icon', i); } catch { /* storage is off, so it's until this closes */ } };
  return <div><Label>Icon</Label><Stack gap={2}><IconPicks label="Icon" value={icon} onChange={pick} options={ICONS} /><Text tone="mut" size={2}>For this device: on the browser’s tab, and on your Home Screen when you add InFlite to it. One that’s there already may need adding again.</Text></Stack></div>;
}
/** What can be in the bar on a wide screen, and what is until they choose. */
export const APPS = [['weather', 'Weather'], ['fitness', 'Fitness'], ['money', 'Money'], ['mail', 'Mail'], ['astra', 'Astra']] as const, USUAL = ['weather', 'fitness', 'money', 'mail'];
export const KEEP_ONE = 'Keep at least one, or the usual ones come back.', besideSaid = (mail: boolean) => `On a wide screen, these are in the bar on the left. ${mail ? 'Weather, Fitness, Money and Mail' : 'Weather, Fitness and Money'} are always in Library.`;
/** Which are there once one's put in or taken out. Null: it would leave none, and then the usual ones would come back. */
export const pinnedAfter = (now: string[], id: string, on: boolean, mail: boolean): string[] | null => { const next = on ? [...now, id] : now.filter((p) => p !== id); return next.some((p) => p !== 'mail' || mail) ? next : null; };
export function Look() {
  const [choosing, choose] = useState(false), phone = usePhone(), who = me.value, mail = useMayMail(), theme = useLatest((theme: 'auto' | 'light' | 'dark') => changeYou({ theme })), pins = useLatest((pinned: string[]) => changeYou({ pinned })); if (!who) return null; const pinned = pins.shown ?? (who.pinned.length ? who.pinned : USUAL);
  const pin = (id: string, on: boolean) => { const next = pinnedAfter(pinned, id, on, mail); pins.put(next ?? pinned); if (!next) say(KEEP_ONE); };
  return <Stack><div><Label>Theme</Label><Choice label="Theme" value={theme.shown ?? who.theme} onChange={theme.put} options={[{ value: 'auto', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
    <Text tone="mut" size={2}>Automatic follows this device. Text follows the size you’ve chosen in your device’s or browser’s settings.</Text>{!inApp() ? <Icon /> : phone && <phone.PhoneIcon />}<Units />
    <Rows><Row wrap title="What Today shows" detail={hidden(who.day ?? NONE) || 'Everything'} onOpen={() => choose(true)} /></Rows>{choosing && <ShowsSheet onClose={() => choose(false)} />}
    <div><Label>Beside the places</Label><Rows>{APPS.filter(([id]) => id !== 'mail' || mail).map(([id, label]) => <TickRow key={id} label={label} on={pinned.includes(id)} onChange={(on) => pin(id, on)} />)}</Rows></div><Text tone="mut" size={2}>{besideSaid(mail)}</Text>
    <Trouble of={theme.error ?? pins.error} /><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack>;
}

export { Notifications } from '../../parts/notifications.tsx';
