// Chats in Settings: your name there, what others see of you, what you're told about, what's on this device, and who's blocked. Guests have it too.
// While chats live in the older InFlite (../../chat/home.ts) there's nothing here to set, so it has no row, and its address says where they are.
import { chatDays } from '@inflite/client';
import { useEffect, useState } from 'preact/hooks';
import type { SendBody } from '@inflite/contract';
import { Avatar, Button, Choice, Empty, Field, Label, Line, Row, Rows, Stack, Switch, Text, Waiting, say } from '@inflite/ui';
import type { Me } from '../../chat/index.ts';
import { home } from '../../chat/home.ts';
import { mine, standing } from '../../chat.ts';
import { failed, load, me, online, useRoute, type CallFailed } from '../../data.ts';
import { ChatsAway } from '../../parts/chats.tsx';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { faceOf } from '../../parts/faces.ts';
import { inApp } from '../../parts/in-app.ts';
import { hoursOf } from '../../parts/notified.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { count, sizeName } from '../../parts/words.ts';
import { useKept } from '../../parts/you.tsx';
import type { Section, Told } from '../settings.tsx';
import { OldMessages } from './moved-chats.tsx';

type Chat = typeof import('../../chat/index.ts');
/** You, as Chat has you here. (The older one's own `mine` says none of this.) */
export const you = (): Me | null => { const m = mine.value; return home.value === 'here' && m && 'receipts' in m ? m as Me : null; };
/** For its row in Settings. What others see: 'They see when you’ve read things'. Null while chats aren't here, and then there's no row. */
export const useChats = (on: boolean): Told => { if (!on || home.value !== 'here') return null; const m = you(); return m ? m.receipts ? 'They see when you’ve read things' : 'They don’t see when you’ve read things' : undefined; };

export const Chats: Section | null = () => home.value === 'here' ? <Here /> : home.value === null ? <Waiting label="Opening your chats’ settings" /> : <There />;
function There() {
  // (where they are is nothing to somebody new, who's never heard of the older one)
  const moves = useRoute('moves.list', {}, { fresh: 60e3 }).data?.moves, on = moves?.some((m) => m.id === 'chat' && m.state !== 'offered');
  return <Empty title={on ? 'Your messages are being brought across' : me.value?.has.older || moves?.length ? 'Your chats are in the older InFlite' : 'Your chats aren’t here yet'} action={<Button href={on ? '/settings/moved' : '/people'}>{on ? 'See how it’s going' : 'Go to People'}</Button>}>{on ? 'You go on talking in the older Chat until everyone’s move here. What there is to choose about them will be on this page then.' : 'What there is to choose about them will be on this page once they’re here.'}</Empty>;
}
function Here() {
  const m = you(), [chat, set] = useState<Chat | null>(null); useEffect(() => { let on = true; if (m && !chat) load.quietly(() => import('../../chat/index.ts')).then((c) => { if (on) set(c); }, () => {}); return () => { on = false; }; }, [!!m]);
  if (!m || !chat) return standing.value === 'opening' || standing.value === 'ready' ? <Waiting lines={6} label="Opening your chats’ settings" /> : <ChatsAway whole />;
  return <Stack><ChatsAway /><Called m={m} chat={chat} /><Seen m={m} chat={chat} /><Notices m={m} chat={chat} /><OnThisDevice chat={chat} /><Blocked chat={chat} /><OldMessages /></Stack>;
}
type Of = { m: Me; chat: Chat };

/* ---- you ---- */
export const NAME = /^[a-z0-9_]{3,20}$/;
/** As it's kept: somebody may write it with the @ it's shown with, or with capitals and spaces. */
export const nameFrom = (typed: string) => typed.trim().replace(/^@/, '').toLowerCase().replace(/\s+/g, '_');
function Called({ m, chat }: Of) {
  const was = m.handle ?? '', [typed, set] = useState<string | null>(null), [wrong, no] = useState(''), doing = useDoing(), who = me.value, name = nameFrom(typed ?? was), changed = typed !== null && name !== was;
  const save = () => { if (!changed) return; if (!NAME.test(name)) return no(name.length < 3 || name.length > 20 ? 'Use 3 to 20 letters.' : 'Use only a to z, numbers and _.'); void doing.run(() => chat.setMe({ handle: name })).then((r) => { if (r.ok) { set((now) => now === typed ? null : now); say(`You’re @${name} in Chat now`); } }); };
  return <Stack gap={4}><Stack gap={2}><Field label="Your name in Chat" value={typed ?? was} data-kept={!changed || undefined} onInput={(v) => { set(v); no(''); doing.clear(); }} onEnter={save} maxLength={30} autoComplete="off" hint={`People who don’t know you here can ask to chat with ${was ? `@${was}` : 'it'}.`} error={wrong || (doing.error?.field === 'handle' ? doing.error.message : undefined)} />{changed && <Line><Button disabled={!!doing.busy || !online.value} onClick={save}>{doing.busy ? 'Saving' : 'Save your name'}</Button></Line>}<Trouble of={doing.error} but={['handle']} /></Stack>
    {who && <Rows><Row wrap lead={<Avatar id={who.account} name={who.name} src={faceOf(who.account)} hue="navy" />} title="Your photo" detail="People you chat with see it. Change it in You." href="/settings/you" /></Rows>}</Stack>;
}
/** One thing that's on or off for them on every device: it shows at once, and goes back if it couldn't be kept. */
function OnOff({ title, detail, on, save }: { title: string; detail?: string; on: boolean; save: (on: boolean) => Promise<void> }) {
  const it = useLatest(save), now = it.shown ?? on; return <><Row wrap title={title} detail={it.error ? <Text as="span" size={2} tone="bad" live>{it.error.message}</Text> : detail} end={<Switch label={title} on={now} disabled={!online.value} onChange={it.put} />} /></>;
}
function Seen({ m, chat }: Of) {
  const put = (to: SendBody<'chat.set'>) => chat.setMe(to);
  return <div><Label>What others see</Label><Stack gap={2}><Rows><OnOff title="Read receipts" detail="You see theirs only if they see yours." on={m.receipts} save={(receipts) => put({ receipts })} /><OnOff title="Show when I’m here" detail="And when you last were. You see theirs only if they see yours." on={m.about} save={(about) => put({ about })} /><OnOff title="Show when I’m typing" on={m.typing} save={(typing) => put({ typing })} /></Rows><NeedsConnection>Changing these needs a connection.</NeedsConnection></Stack></div>;
}

/* ---- what you're told ---- */
/** What a notice says on this device. Kept as `chat.show`, where the page that draws them reads it; nothing kept is only names. */
export type Show = 'words' | 'names' | 'none';
export const SHOWS: Record<Show, string> = { words: 'Notices here say who it’s from and what they said. This device opens it: InFlite still can’t read it.', names: 'Notices here say who it’s from, and not what they said.', none: 'Notices here say only that there’s a message.' };
export const CHOICES: { value: Show; label: string }[] = [{ value: 'words', label: 'Names and words' }, { value: 'names', label: 'Names only' }, { value: 'none', label: 'Neither' }];
/** The iPhone app this is in: null in a browser, undefined until it's here. */
export type App = typeof import('../../native.ts');
export function useApp(): App | null | undefined { const [app, set] = useState<App | null | undefined>(inApp() ? undefined : null); useEffect(() => { let on = true; if (inApp()) load.quietly(() => import('../../native.ts')).then((n) => { if (on) set(n); }, () => {}); return () => { on = false; }; }, []); return app; }
function Notices({ m, chat }: Of) {
  // (the app's notices never have what was said, and one from before it could heed this isn't offered it: whatever was chosen would be nothing but words)
  const app = useApp(), heeds = app === null || !!app?.hello.value?.can.shows, [kept, keep] = useKept<Show>('chat.show'), show = app ? app.showOf(kept) : kept ?? 'names', choose = (to: Show) => { keep(to); void app?.tellShow(app.showOf(to)).catch(() => {}); }, hours = hoursOf(me.value?.quiet), put = (notices: NonNullable<SendBody<'chat.set'>['notices']>) => chat.setMe({ notices });
  return <div><Label>Notices</Label><Stack gap={3}><Rows><OnOff title="Marks and answers" detail="When someone puts a mark on what you said, or answers a plan." on={m.notices.marks} save={(marks) => put({ marks })} /><OnOff title="People asking to chat" on={m.notices.asks} save={(asks) => put({ asks })} /><OnOff title="Say who it’s from" detail="Off, no notice names anyone, on any of your devices." on={m.notices.names} save={(names) => put({ names })} />
    <Row wrap title="Quiet hours" detail={hours.on ? `Quiet from ${hours.from} to ${hours.to}` : 'None. They’re for everything, in Notifications.'} href="/settings/notifications" /></Rows>
    {heeds && <Stack gap={2}><Text as="span" strong>On this device, show</Text><Choice label="On this device, show" value={show} onChange={choose} options={app ? CHOICES.filter((x) => x.value !== 'words') : CHOICES} /><Text size={2} tone="mut">{show !== 'none' && !m.notices.names ? 'Notices don’t name anyone while “Say who it’s from” is off.' : SHOWS[show]}</Text></Stack>}</Stack></div>;
}

/* ---- this device ---- */
/** With only a finger to write with, Enter makes a line until they say otherwise (`chat.enter`; ../chat/compose.tsx reads it the same way). */
export const byFinger = () => matchMedia('(pointer: coarse)').matches;
function OnThisDevice({ chat }: { chat: Chat }) {
  const [enter, keep] = useKept<boolean>('chat.enter'), [has, set] = useState<{ messages: number; files: number } | null>(null), [lost, lose] = useState(false), doing = useDoing(), look = () => chat.onDevice().then((x) => { set(x); lose(false); }, () => lose(true)); useEffect(() => { void look(); }, []);
  const clear = () => void doing.run(async () => { await chat.clearFiles(); await look(); }).then((r) => { if (r.ok) say('Cleared. Each comes back when you next look at it'); });
  return <div><Label>This device</Label><Stack gap={3}><Rows><Row wrap title="Enter sends" detail="When it’s off, Enter starts a new line." end={<Switch label="Enter sends" on={enter ?? !byFinger()} onChange={keep} />} />
    <Row wrap title="Kept here" detail={has ? `${count(has.messages, 'message')}, ${has.files ? `${sizeName(has.files)} of photos and files` : 'and no photos'}` : lost ? 'This couldn’t be counted just now.' : 'Counting'} /></Rows>
    {!!has?.files && <Stack gap={2}><Line><Button disabled={!!doing.busy} onClick={clear}>{doing.busy ? 'Clearing' : 'Clear photos kept here'}</Button></Line><Text size={2} tone="mut">{`Your messages stay for their ${chatDays} days. Photos and files aren’t deleted from your chats: each comes back when you next look at it, with a connection.`}</Text></Stack>}<Trouble of={doing.error} /></Stack></div>;
}

/* ---- people ---- */
function Blocked({ chat }: { chat: Chat }) {
  const [all, set] = useState<{ account: string; name: string }[] | null>(null), [bad, fail] = useState<CallFailed | null>(null), doing = useDoing(), look = () => chat.blocked().then((x) => { set(x); fail(null); }, (e: unknown) => fail(failed(e))); useEffect(() => { void look(); }, [online.value]);
  const free = (x: { account: string; name: string }) => void doing.run(async () => { await chat.block(x.account, false); await look(); }, x.account).then((r) => { if (r.ok) say(`${x.name} isn’t blocked any more`); });
  return <div><Label>Blocked people</Label><Stack gap={2}>{all?.length ? <Rows>{all.map((x) => <Row key={x.account} wrap lead={<Avatar id={x.account} name={x.name} />} title={x.name} end={<Button disabled={!!doing.busy || !online.value} label={`Unblock ${x.name}`} onClick={() => free(x)}>{doing.busy === x.account ? 'Unblocking' : 'Unblock'}</Button>} />)}</Rows> : null}
    {all ? <Text size={2} tone="mut">{all.length ? 'They can’t message you or see when you’re here, and aren’t told.' : 'You haven’t blocked anyone. You can from a chat’s own page.'}</Text> : bad ? <Text size={2} tone="mut">{bad.code === 'offline' ? 'Connect to see whom you’ve blocked.' : `This couldn’t be read. ${bad.message}`}</Text> : <Waiting lines={1} label="Opening the people you’ve blocked" />}{bad && bad.code !== 'offline' && <Line><Button onClick={() => { void look(); }}>Try again</Button></Line>}<Trouble of={doing.error} /></Stack></div>;
}
