// Chats in Settings, for the app to draw (../screens/settings/chats.tsx). Chat's own code is fetched once this is opened, as there.
import { chatDays } from '@inflite/client';
import { useEffect, useState } from 'preact/hooks';
import { Button, Field, Sheet, say as pass } from '@inflite/ui';
import type { SendBody } from '@inflite/contract';
import { home } from '../chat/home.ts';
import { live, standing } from '../chat.ts';
import { failed, load, me, online, useRoute } from '../data.ts';
import { ChatsAway } from '../parts/chats.tsx';
import { Trouble, useDoing, useLatest } from '../parts/doing.tsx';
import { hoursOf } from '../parts/notified.ts';
import { NeedsConnection } from '../parts/state.tsx';
import { standingSaid } from '../parts/talk.ts';
import { count, sizeName } from '../parts/words.ts';
import { useKept } from '../parts/you.tsx';
import { CHOICES, NAME, SHOWS, byFinger, nameFrom, useApp, you, type Show } from '../screens/settings/chats.tsx';
import { useOldMessages } from '../screens/settings/moved-chats.tsx';
import { chatsPaper } from './iphone-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { UP } from './settled-bits.ts';
import { sheet, usePaper } from './wires.tsx';

type Chat = typeof import('../chat/index.ts');
/** What's on or off for them on every device, by what it's called there. */
const PUTS: Record<string, (on: boolean) => SendBody<'chat.set'>> = { receipts: (receipts) => ({ receipts }), about: (about) => ({ about }), typing: (typing) => ({ typing }), marks: (marks) => ({ notices: { marks } }), asks: (asks) => ({ notices: { asks } }), names: (names) => ({ notices: { names } }) };
const usePut = (id: string, chat: Chat | null) => useLatest(async (on: boolean) => { await chat!.setMe(PUTS[id]!(on)); });
const Away = ({ shut }: { shut: () => void }) => <Sheet of="chats" title="Chats" onClose={shut}><ChatsAway whole /></Sheet>;
function Handle({ chat, was, shut }: { chat: Chat; was: string; shut: () => void }) {
  const [typed, set] = useState(was), [wrong, no] = useState(''), doing = useDoing(), name = nameFrom(typed), save = () => { if (name === was) return shut(); if (!NAME.test(name)) return no(name.length < 3 || name.length > 20 ? 'Use 3 to 20 letters.' : 'Use only a to z, numbers and _.'); void doing.run(() => chat.setMe({ handle: name })).then((r) => { if (r.ok) { shut(); pass(`You’re @${name} in Chat now`); } }); };
  return <Sheet of="chats" title="Your name in Chat" onClose={shut} footer={<Button kind="go" disabled={!name || !!doing.busy || !online.value} onClick={save}>{doing.busy ? 'Saving' : 'Save'}</Button>}><Field label="Your name in Chat" value={typed} onInput={(v) => { set(v); no(''); doing.clear(); }} onEnter={save} maxLength={30} autoFocus autoComplete="off" hint={`People who don’t know you here can ask to chat with ${was ? `@${was}` : 'it'}.`} error={wrong || (doing.error?.field === 'handle' ? doing.error.message : undefined)} /><Trouble of={doing.error} but={['handle']} /><NeedsConnection /></Sheet>;
}
function Page(p: MakerProps) { return home.value === 'here' ? <Here {...p} /> : <There {...p} />; }
function There({ say }: MakerProps) {
  const moves = useRoute('moves.list', {}, { fresh: 60e3 }).data?.moves, on = moves?.some((m) => m.id === 'chat' && m.state !== 'offered');
  usePaper(say, home.value === null ? undefined : { title: 'Chats', look: 'plain', up: UP, parts: [{ id: 'none', k: 'none', title: on ? 'Your messages are being brought across' : me.value?.has.older || moves?.length ? 'Your chats are in the older InFlite' : 'Your chats aren’t here yet', text: on ? 'You go on talking in the older Chat until everyone’s move here. What there is to choose about them will be on this page then.' : 'What there is to choose about them will be on this page once they’re here.', acts: [{ id: 'see', label: on ? 'See how it’s going' : 'Go to People', href: on ? '/settings/moved' : '/people' }] }] });
  return null;
}
function Here({ at, say }: MakerProps) {
  const m = you(), [chat, got] = useState<Chat | null>(null), app = useApp(), [kept, keep] = useKept<Show>('chat.show'), [enter, enters] = useKept<boolean>('chat.enter'), [has, holds] = useState<{ messages: number; files: number } | null>(null), [lost, lose] = useState(false), [blocked, all] = useState<{ account: string; name: string }[] | null>(null), [bad, fail] = useState(''), doing = useDoing(), old = useOldMessages();
  useEffect(() => { let on = true; if (m && !chat) load.quietly(() => import('../chat/index.ts')).then((c) => { if (on) got(c); }, () => {}); return () => { on = false; }; }, [!!m]);
  const count2 = async () => { if (chat) await chat.onDevice().then((x) => { holds(x); lose(false); }, () => lose(true)); }, whom = async () => { if (chat) await chat.blocked().then((x) => { all(x); fail(''); }, (e: unknown) => { const f = failed(e); fail(f.code === 'offline' ? 'Connect to see whom you’ve blocked.' : `Whom you’ve blocked couldn’t be read. ${f.message}`); }); };
  useEffect(() => { void count2(); }, [chat]); useEffect(() => { void whom(); }, [chat, online.value]);
  // (what's pressed shows at once, one after another, and goes back if it couldn't be kept)
  const puts: Record<string, ReturnType<typeof usePut>> = { receipts: usePut('receipts', chat), about: usePut('about', chat), typing: usePut('typing', chat), marks: usePut('marks', chat), asks: usePut('asks', chat), names: usePut('names', chat) }, is = (id: string, was: boolean) => puts[id]!.shown ?? was, s = standingSaid(standing.value, online.value, live.value), over = useOver(at, doing.error, ...Object.values(puts).map((x) => x.error)), hours = hoursOf(me.value?.quiet), show = app ? app.showOf(kept) : kept ?? 'names';
  const away = s ? { title: s.title, text: s.text, ...(s.way !== 'none' ? { act: s.way === 'again' ? 'Try again' : s.way === 'password' ? 'Bring them' : s.way === 'open' ? 'Open them' : 'Make my key' } : {}) } : undefined, names = m ? is('names', m.notices.names) : true, go = (id: string) => (v?: string) => { if (v && chat) puts[id]!.put(v === 'on'); };
  usePaper(say, !m || !chat ? standing.value === 'opening' || standing.value === 'ready' || !away ? undefined : { title: 'Chats', look: 'plain', up: UP, parts: [{ id: 'stand:away', k: 'none', title: away.title, text: away.text, acts: away.act ? [{ id: 'mend', label: away.act }] : [] }] } : chatsPaper({ ...over, handle: m.handle ?? '', ...(away && (online.value || standing.value !== 'offline') ? { away } : {}), receipts: is('receipts', m.receipts), about: is('about', m.about), typing: is('typing', m.typing), marks: is('marks', m.notices.marks), asks: is('asks', m.notices.asks), names, quiet: hours.on ? `Quiet from ${hours.from} to ${hours.to}` : 'None. They’re for everything, in Notifications.',
    ...(app?.hello.value?.can.shows ? { show: { on: show, items: CHOICES.filter((x) => x.value !== 'words'), says: show !== 'none' && !names ? 'Notices don’t name anyone while “Say who it’s from” is off.' : SHOWS[show] } } : {}), enter: enter ?? !byFinger(), kept: has ? `${count(has.messages, 'message')}, ${has.files ? `${sizeName(has.files)} of photos and files` : 'and no photos'}` : lost ? 'This couldn’t be counted just now.' : 'Counting', files: !!has?.files, days: chatDays, busy: doing.busy, blocked, ...(bad ? { lost: bad } : {}),
    ...(old ? { old: { lines: old.lines, ...(old.b?.why ? { why: old.b.why } : {}), ...(old.b?.left && !old.told ? { left: `This iPhone still has ${count(old.b.left, 'thing')} you were writing or sending in the older Chat.` } : {}), looking: old.looking || old.doing.busy === 'look', looks: !!old.b, more: !!old.m } } : {}) }), {
    ...FIRST, mend: () => sheet((shut) => <Away shut={shut} />), name: () => chat && m && sheet((shut) => <Handle chat={chat} was={m.handle ?? ''} shut={shut} />), ...Object.fromEntries(Object.keys(PUTS).map((id) => [id, go(id)])),
    show: (v) => { if (v !== 'names' && v !== 'none') return; keep(v); void app?.tellShow(app.showOf(v)).catch(() => {}); }, enter: (v) => { if (v) enters(v === 'on'); }, clear: () => chat && doing.run(async () => { await chat.clearFiles(); await count2(); }, 'clear').then((r) => { if (r.ok) pass('Cleared. Each comes back when you next look at it'); }), look: () => old?.go('look'), add: () => old?.go('add'),
    ...Object.fromEntries((blocked ?? []).map((x) => [`free:${x.account}`, () => doing.run(async () => { await chat!.block(x.account, false); await whom(); }, x.account).then((r) => { if (r.ok) pass(`${x.name} isn’t blocked any more`); })])) });
  return null;
}
export default settledAs(Page);
