// What only the iPhone app has: widgets and sharing, its own notifications, and Health straight from the phone. Loaded only
// inside the app (usePhone in ./in-app.ts): a browser never runs it.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, IconPicks, Label, Line, Row, Rows, Stack, Switch, Text, say } from '@inflite/ui';
import { me } from '../data.ts';
import { load } from '../load.ts';
import { type HomeIcon, ask, healthOn, hello, latest, makePass, passHere, plainly, sharesLocked, takeShares } from '../native.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { Connection } from './getting-in.ts';
import { ICONS } from './icons.ts';
import { useUnlock } from './locked.tsx';
export { LockHere, lockRow } from './lock-here.tsx';
import { useNow } from './now.ts';
import { NeedsConnection } from './state.tsx';
import { count, dateName, dayAt } from './words.ts';
import { ThisDevice, useNotifying } from './you.tsx';

/** InFlite's own page in the phone's settings: what it may do is changed there. */
export function PhoneSettings() { const doing = useDoing(); return <Stack gap={2}><Line><Button disabled={!!doing.busy} onClick={() => { void doing.run(() => plainly(ask('settings', {}))); }}>Open iPhone Settings</Button></Line><Trouble of={doing.error} /></Stack>; }

/** The app's icon on the Home Screen, in Look. Nothing in an app from before it could be chosen. */
export function PhoneIcon() {
  const doing = useDoing(), h = hello.value; useEffect(() => { void latest(); }, []); if (!h?.icon) return null;
  const pick = (name: string) => { if (name !== h.icon && !doing.busy) void doing.run(() => plainly(ask('icon', { name: name as HomeIcon })), name).then((r) => { if (r.ok) hello.value = r.got; }); };
  return <div><Label>Icon</Label><Stack gap={2}><IconPicks label="Icon" value={doing.busy || h.icon} onChange={pick} options={ICONS} /><Text tone="mut" size={2}>For the app on your Home Screen.</Text><Trouble of={doing.error} /></Stack></div>;
}

export const sent = (n: number) => n ? `${count(n, 'reading')} sent` : 'There’s nothing new to send';
function SendNow() { const doing = useDoing(); return <Stack gap={2}><Line><Button disabled={!!doing.busy} glyph="repeat" onClick={() => { void doing.run(() => plainly(ask('health.now', {}))).then((r) => { if (r.ok) say(sent(r.got.sent)); }); }}>{doing.busy ? 'Sending' : 'Send it now'}</Button></Line><Trouble of={doing.error} /></Stack>; }
/** On Apple Health's own page: this phone sending it, in place of a Shortcut. */
export function HealthHere({ of: c, on = false, onDone }: { of: Connection; on?: boolean; onDone: () => void }) {
  const doing = useDoing(), h = hello.value; useEffect(() => { void latest(); }, []); if (!h?.can.health) return null;
  if (on && h.health === 'on') return <Card title="This iPhone sends it"><Stack gap={3}><Text>Your sleep, resting heart rate, heart rate variability and workouts, as Health gets them. To change which, open Health, then your picture, then Apps, then InFlite.</Text><SendNow /></Stack></Card>;
  return <Card title="From this iPhone"><Stack gap={3}><Text>{`InFlite reads your sleep, resting heart rate, heart rate variability and workouts from Health, and sends them to your account by itself. Your iPhone asks which it may read.${on ? ' If a Shortcut sends your Health data now, this takes its place.' : ''}`}</Text><Trouble of={doing.error} /><NeedsConnection>Setting this up needs a connection.</NeedsConnection>
    <Button kind={on ? undefined : 'go'} wide disabled={!!doing.busy} onClick={() => { void doing.run(() => healthOn(on)).then((r) => { if (r.ok) onDone(); }); }}>{doing.busy ? `Connecting ${c.name}` : 'Use this iPhone'}</Button></Stack></Card>;
}

function Waiting({ n }: { n: number }) {
  const lock = useUnlock(() => takeShares()), shut = sharesLocked.value;
  return <Card title={`${count(n, 'thing')} you shared ${n === 1 ? 'is' : 'are'} waiting`}><Stack gap={3}><Text>{shut ? 'What you share is kept in Library as sealed notes, and this iPhone hasn’t opened your notes yet.' : 'It’s kept on this iPhone, and goes to your account when there’s a connection.'}</Text>{shut && <Line><Button disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Open with your passkey'}</Button></Line>}{lock.trouble}{lock.sheet}</Stack></Card>;
}
/** Whether the app draws InFlite's main pages itself, over the web's (native/run.tsx), in an app where this page's are still there to go back to. One that was built from the ground up always does, and nor has one from before it could. */
function Drawn() {
  const doing = useDoing(), h = hello.value; if (!h?.can.native || h.can.native >= 4) return null; const put = (on: boolean) => { if (!doing.busy) void doing.run(() => plainly(ask('native.use', { on }))).then((r) => { if (r.ok) hello.value = r.got; }); };
  return <><Rows><Row wrap title="Pages drawn by this iPhone" detail="Your main pages are the app’s own. Turned off, they look as they do on the web." end={<Switch label="Pages drawn by this iPhone" on={h.native === 'on'} disabled={!!doing.busy} onChange={put} />} /></Rows><Trouble of={doing.error} /></>;
}
/** How large Astra’s been drawn since InFlite was opened, which only this page knows. Nothing if it hasn’t been. */
const astraSays = () => load.quietly(() => import('../screens/astra/drawn.ts')).then((d) => d.drawnSays(), () => undefined);
/** How many times each sort of page couldn’t be shown since InFlite was opened, and why: never which, nor what was on it. Nothing if they all were. */
const missedSays = () => load.quietly(() => import('../native/stand-in.ts')).then((m) => { const all = Object.entries(m.missed()); return all.length ? `Not shown: ${all.map(([what, n]) => `${what} ${n}`).join(', ')}` : undefined; }, () => undefined);
/** Both, for what's copied with how fast the app is here. Its own page copies them too (../native/iphone-page.tsx). */
export const moreSays = async (): Promise<string> => [await astraSays(), await missedSays()].filter(Boolean).join('\n').slice(0, 2000);
/** How fast the app is here, and all the figures copied for whoever's putting it right. Nothing in an app that doesn't know. */
function Pace() {
  const doing = useDoing(), can = hello.value?.can.pace, [says, set] = useState(''); useEffect(() => { if (can) void ask('pace', {}).then((r) => set(r.says), () => {}); }, [can]); if (!says) return null;
  return <><Rows><Row wrap title="Speed" detail={says} end={<Button disabled={!!doing.busy} onClick={() => { void doing.run(async () => { const more = await moreSays(); return plainly(ask('pace', { copy: true, ...(more && { more }) })); }).then((r) => { if (r.ok) { set(r.got.says); say('Copied'); } }); }}>Copy</Button>} /></Rows><Trouble of={doing.error} /></>;
}
/** What's kept of that on this phone, once it's here. The app's own page has it too (../native/iphone-page.tsx). */
export function useAsking() {
  const can = !!hello.value?.can.mind, [own, had] = useState<(Pick<typeof import('../screens/ask/mind/first.ts'), 'firstOff' | 'setFirst'> & Pick<typeof import('../screens/ask/memory.ts'), 'knownOff' | 'setKnown'>) | null>(null);
  useEffect(() => { if (!can) return; let here = true; void Promise.all([load.quietly(() => import('../screens/ask/mind/first.ts')), load.quietly(() => import('../screens/ask/memory.ts'))]).then(([a, b]) => { if (here) had({ firstOff: a.firstOff, setFirst: a.setFirst, knownOff: b.knownOff, setKnown: b.setKnown }); }, () => {}); return () => { here = false; }; }, [can]);
  return { can, own };
}
/** Ask, where this phone can think for itself, and nothing anywhere else: whether it offers things and uses what it remembers, both this phone's own,
 *  and a page that tries it out on made-up questions (../screens/settings/try-ask.tsx). What the two are kept in is only fetched here. */
function Asking() {
  const { can, own } = useAsking(); if (!can) return null;
  return <div><Label>Ask</Label><Rows>
    {own && <Row wrap title="Offer things itself" detail="Once a day at most, on Today." end={<Switch label="Offer things itself" on={!own.firstOff.value} onChange={own.setFirst} />} />}
    {own && <Row wrap title="Use what Ask remembers" detail="Off, it answers without it. Nothing’s forgotten." end={<Switch label="Use what Ask remembers" on={!own.knownOff.value} onChange={own.setKnown} />} />}
    <Row wrap title="Try Ask out" detail="Questions about a made-up life, each marked, so you can see how good it is." href="/settings/iphone/ask" /></Rows></div>;
}
export function useOnWatch() {
  const can = !!hello.value?.can.watch, [its, had] = useState<Pick<typeof import('../native/watch-plan.ts'), 'watchOn' | 'setWatch'> | null>(null);
  useEffect(() => { if (!can) return; let here = true; void load.quietly(() => import('../native/watch-plan.ts')).then(({ watchOn, setWatch }) => { if (here) had({ watchOn, setWatch }); }, () => {}); return () => { here = false; }; }, [can]);
  return can ? its : null;
}
/** The next week's sessions in Apple's Workout app on their Watch (../native/watch-plan.ts). Nothing in an app that can't put them there. */
function OnWatch() {
  const its = useOnWatch(), doing = useDoing(); if (!its) return null;
  return <><Rows><Row wrap title="Sessions on Apple Watch" detail="The next 7 days’ rides and runs, in its Workout app." end={<Switch label="Sessions on Apple Watch" on={its.watchOn.value} disabled={!!doing.busy} onChange={(to) => { if (!doing.busy) void doing.run(() => its.setWatch(to)); }} />} /></Rows><Trouble of={doing.error} /></>;
}
/** "This iPhone", in Settings. */
export function ThisIphone() {
  const h = hello.value, who = me.value, notifying = useNotifying(), doing = useDoing(), { today, zone } = useNow(); useEffect(() => { void latest(); }, []); if (!h || !who) return <Text tone="mut">The app isn’t answering. Close InFlite and open it again.</Text>;
  const pass = passHere(h, who.account), guest = who.role === 'guest', until = pass && dateName(dayAt(zone, pass.expires), today);
  return <Stack>{h.waiting > 0 && <Waiting n={h.waiting} />}{!!h.refused && <Card title={`${count(h.refused, 'thing')} you shared ${h.refused === 1 ? 'wasn’t' : 'weren’t'} added`}><Text>InFlite wouldn’t take {h.refused === 1 ? 'it, so it’s' : 'them, so they’re'} only on this iPhone. Close InFlite and open it again to see why, and to try once more or remove {h.refused === 1 ? 'it' : 'them'}.</Text></Card>}
    <div><Label>Widgets and sharing</Label><Stack gap={2}><Rows><Row wrap title={guest ? 'Not for guests' : pass ? 'On' : 'Not set up yet'} detail={guest ? 'To have them, ask whoever invited you to make you a member. Everything else in the app works.' : pass ? `Your day and the weather can be on your Home Screen, and InFlite is in every app’s Share menu. They can only read those two, add things and tick off what’s to do, until ${until!}.` : 'Your day and the weather on your Home Screen, and InFlite in every app’s Share menu. It takes your passkey once.'} /></Rows>
      {!guest && !pass && <Line><Button disabled={!!doing.busy} onClick={() => { void doing.run(makePass).then((r) => { if (r.ok) say('Widgets and sharing are on'); }); }}>{doing.busy ? 'Setting them up' : 'Set them up'}</Button></Line>}<Trouble of={doing.error} />{!guest && !pass && <NeedsConnection>Setting them up needs a connection.</NeedsConnection>}
      {pass && <Text size={2} tone="mut">Signing out here ends them. So does ending “Widgets and sharing, iPhone” in What can get in, which also stops this iPhone sending Health.</Text>}</Stack></div>
    <div><Label>Notifications</Label><ThisDevice of={notifying} /></div>
    {!guest && <div><Label>Health</Label><Stack gap={2}><Rows>{h.can.health ? <Row wrap title="Apple Health" detail={h.health === 'on' ? 'This iPhone sends your sleep, heart and workouts.' : 'Not sent from this iPhone.'} href="/settings/connections/apple-health" /> : <Row wrap title="Apple Health" detail="This device doesn’t have it." />}</Rows>{h.health === 'on' && <SendNow />}<OnWatch /></Stack></div>}
    <Asking />
    <div><Label>The app</Label><Stack gap={2}><Rows><Row title="Version" detail={`${h.app.version} (${h.app.build})`} /></Rows>{h.can.keeps && h.native === 'on' && <Text size={2} tone="mut">Your days, People, Fitness and Library’s front page are kept on this iPhone, so they open at once. Of Library, that’s only the names of notes, lists and files, and the day a file came. These pages can’t be read while it’s locked, and go when you sign out.</Text>}<Pace /><Drawn /><PhoneSettings /></Stack></div></Stack>;
}
