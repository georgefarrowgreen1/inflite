// Getting to someone in Chat, from wherever they are: why there are no chats, opening them, asking someone, and groups.
import { useEffect, useState } from 'preact/hooks';
import { Avatar, Banner, Button, Empty, Field, Label, Person, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { home } from '../chat/home.ts';
import { caughtUp, again, answer, ask, befriend, befriendAccount, block, blockedNow, bring, friends, live, mine, pictureOf, requests, standing, type Blocked } from '../chat.ts';
import { failed, online, useRoute } from '../data.ts';
import { go } from '../router.ts';
import { faceOf } from './faces.ts';
import { AddHere, RequestsHere, StartChat, StartGroup, theirs } from './chats-here.tsx';
import { OldMessages, useUnlock } from './locked.tsx';
import { TickRow } from './pick.tsx';
import { askedSaid, chatHref, standingSaid, type Listed } from './talk.ts';
export { Block, ShareLink } from './chats-here.tsx';

/** Why there aren't any chats, or they may be old, with the way on from there. Nothing when all's well. `whole`: it's all there is to show. */
/** What's said of them, and what can be done about it. */
export interface AwayNow { title: string; text: string; act?: { label: string; does: () => void; off?: boolean } }
export function ChatsAway({ whole, tell }: { whole?: boolean; /** for the iPhone app's own page, which has it in its own way */ tell?: (x: AwayNow | null) => void }) {
  const s = standingSaid(standing.value, online.value, home.value === 'here' && live.value), [sheet, set] = useState<'' | 'password'>(''), [busy, wait] = useState(false), lock = useUnlock(() => {});
  const doing = async (f: () => Promise<unknown>) => { if (busy) return; wait(true); try { await f(); } catch (e) { say(failed(e).message); } wait(false); };
  const on = !s ? undefined : { again: ['Try again', () => doing(again)], password: ['Bring them', () => set('password')], none: null,
    open: ['Open them', lock.open],
    setup: ['Make my key', lock.open] }[s.way] as [string, () => void] | null;
  useEffect(() => { tell?.(s ? { title: s.title, text: s.text, ...(on ? { act: { label: on[0], does: on[1], ...(busy || lock.busy ? { off: true } : {}) } } : {}) } : null); }, [s?.title, s?.text, on?.[0], busy, lock.busy]); useEffect(() => () => tell?.(null), []); const why = (lock.trouble as { props?: { of?: { message: string } | null } }).props?.of?.message; useEffect(() => { if (tell && why) say(why); }, [why]); /* (the line that says so is under the app's own page) */
  const button = on && <Button kind={whole && s?.way !== 'again' ? 'go' : undefined} disabled={busy || lock.busy} onClick={on[1]}>{on[0]}</Button>;
  return <>{lock.trouble}{s && (whole ? <Empty title={s.title} action={button}>{s.text}</Empty> : (online.value || standing.value !== 'offline') && <Banner action={button}><strong>{s.title}.</strong> {s.text}</Banner>)}
    {sheet === 'password' && <OldMessages bring={bring} onClose={() => set('')} />}{lock.sheet}</>;
}
/* ---- people who want to chat ---- */
/** Who wants to chat, and once chats live here, who's been asked. */
export const Requests = () => home.value === 'here' ? <RequestsHere /> : <Theirs />;
function Theirs() {
  const [busy, set] = useState(''), all = requests.value, theirs = all.filter((r) => r.dir === 'in'); if (!theirs.length) return null;
  const say1 = async (id: string, name: string, yes: boolean) => { if (busy) return; set(id); try { await answer(id, yes); await caughtUp(); say(yes ? `You and ${name} can chat now` : `${name} won’t be told you said no`); } catch (e) { say(failed(e).message); } set(''); };
  return <div><Label>{theirs.length === 1 ? 'Someone wants to chat' : `${theirs.length} people want to chat`}</Label><Rows>{theirs.map((r) => <Row key={r.id} wrap lead={<Avatar id={r.id} name={r.name || r.handle} />} title={r.name || r.handle} detail={`@${r.handle}`} end={<><Button disabled={busy === r.id} label={`Chat with ${r.name}`} onClick={() => { void say1(r.id, r.name, true); }}>Yes</Button><Button disabled={busy === r.id} label={`Don’t chat with ${r.name}`} onClick={() => { void say1(r.id, r.name, false); }}>No</Button></>} />)}</Rows></div>;
}
/** Asks someone who has an account here, and says what came of it. */
export async function askThem(account: string, name: string): Promise<void> {
  if (home.peek() === 'here') try { const { chat } = await (await theirs()).ask({ account }); if (chat) go(chatHref(chat)); else say(askedSaid('Request sent', name)); } catch (e) { say(failed(e).message); }
  else try { const r = await befriendAccount(account); say(r === null ? `${name} isn’t in Chat yet` : askedSaid(r, name)); void caughtUp(); } catch (e) { say(failed(e).message); }
}

/* ---- starting one ---- */
/** `onGroup`: there's a way to a group from it. Each of these three is the one for where chats live, and stays that while it's open. */
export function NewChat(p: { onClose: () => void; onGroup?: () => void }) { const here = useHere(); return !here ? <NewFriend {...p} /> : live.value ? <StartChat {...p} /> : <Sheet of="chats" title="Start a chat" onClose={p.onClose}><ChatsAway whole /></Sheet>; }
export function NewGroup(p: { onClose: () => void }) { const here = useHere(); return !here ? <NewFlock {...p} /> : live.value ? <StartGroup {...p} /> : <Sheet of="chats" title="Start a group" onClose={p.onClose}><ChatsAway whole /></Sheet>; }
/** `had`: those who are in it, by the id a friend has; by account, once chats live here. */
export function AddToGroup(p: { id: string; had: string[]; onClose: () => void }) { return useHere() ? <AddHere {...p} /> : <AddFlock {...p} />; }
const useHere = () => useState(home.value === 'here')[0];
function NewFriend({ onClose }: { onClose: () => void }) {
  const [q, set] = useState(''), [error, no] = useState(''), [busy, wait] = useState(false), [gone, setGone] = useState<Blocked[]>([]), { data } = useRoute('people.list', {}, { fresh: 60e3 }), all = friends.value, s = q.trim().toLowerCase().replace(/^@/, '');
  useEffect(() => { if (live.value) void blockedNow().then(setGone); }, [live.value]);
  const handle = s.replaceAll(' ', '_'), found = all.filter((f) => !s || f.name.toLowerCase().includes(s) || f.handle.includes(s)), known = new Set(all.map((f) => f.id)), asked = new Set(requests.value.filter((r) => r.dir === 'out').map((r) => r.id));
  const others = (data?.people ?? []).filter((p: Listed) => p.account && !(p.gen1 && known.has(p.gen1)) && (!s || p.name.toLowerCase().includes(s)));
  const byName = async () => { if (busy || s.length < 3) return; wait(true); no(''); try { const r = askedSaid(await befriend(handle)); if (/^(Asked|You)/.test(r)) { onClose(); say(r); void caughtUp(); } else no(r); } catch (e) { no(failed(e).message); } wait(false); };
  if (!live.value) return <Sheet of="chats" title="Start a chat" onClose={onClose}><ChatsAway whole /></Sheet>;
  return <Sheet of="chats" title="Start a chat" onClose={onClose}><Field label="Who with?" type="search" value={q} onInput={(v) => { set(v); no(''); }} placeholder="A name, or @ and their name in Chat" error={error || undefined} hint={mine.value ? `You’re @${mine.value.handle} there, for people who don’t know you here.` : undefined} />
    {found.length > 0 && <Rows>{found.slice(0, 20).map((f) => { const p = data?.people.find((x) => x.gen1 === f.id); return <Person key={f.id} id={p?.id ?? f.id} name={f.name} src={faceOf(p?.account) ?? pictureOf(f.avatar)} detail={`@${f.handle}`} href={chatHref(f.id)} />; })}</Rows>}
    {others.length > 0 && <div><Label>Ask them to chat</Label><Rows>{others.map((p) => <Row key={p.id} lead={<Avatar id={p.id} name={p.name} src={faceOf(p.account)} />} title={p.name} detail={p.detail} end={p.gen1 && asked.has(p.gen1) ? 'Asked' : <Button label={`Ask ${p.name} to chat`} onClick={() => { onClose(); void askThem(p.account!, p.name); }}>Ask</Button>} />)}</Rows></div>}
    {s.length > 2 && !all.some((f) => f.handle === handle) && <Button disabled={busy || !online.value} onClick={() => { void byName(); }}>{`Ask @${handle}`}</Button>}
    {!all.length && !others.length && !s && <Text tone="mut">Nobody’s in Chat with you yet. Ask someone for their name there, and type it above.</Text>}
    {gone.length > 0 && !s && <div><Label>Blocked</Label><Rows>{gone.map((x) => <Row key={x.id} title={x.name || x.handle} detail="They can’t reach you, and aren’t told" end={<Button label={`Unblock ${x.name || x.handle}`} onClick={() => { void block(x.id, false).then(() => { setGone(gone.filter((y) => y.id !== x.id)); }, (e) => no(failed(e).message)); }}>Unblock</Button>} />)}</Rows></div>}</Sheet>;
}
/** People to put in a group: `had` are in it already. */
function Friends({ value, onChange, had = [] }: { value: string[]; onChange: (ids: string[]) => void; had?: string[] }) {
  const all = friends.value.filter((f) => !had.includes(f.id)); if (!all.length) return <Text tone="mut">{had.length ? 'Everyone you chat with is in it already.' : 'There’s nobody to put in it yet. A group is made of people you chat with.'}</Text>;
  return <Rows>{all.map((f) => <TickRow key={f.id} label={f.name} detail={`@${f.handle}`} on={value.includes(f.id)} onChange={(on) => onChange(on ? [...value, f.id] : value.filter((x) => x !== f.id))} />)}</Rows>;
}
function NewFlock({ onClose }: { onClose: () => void }) {
  const [name, set] = useState(''), [who, pick] = useState<string[]>([]), [error, no] = useState(''), [busy, wait] = useState(false);
  const make = async () => { if (busy) return; if (!name.trim()) return no('Give it a name.'); wait(true); try { const r = await ask<{ id?: string; group?: { id: string } }>('meta', 'groups', { name: name.trim(), members: who }); await caughtUp(); onClose(); const id = r.id ?? r.group?.id; if (id) go(chatHref(id, true)); } catch (e) { no(failed(e).message); wait(false); } };
  if (!live.value) return <Sheet of="chats" title="Start a group" onClose={onClose}><ChatsAway whole /></Sheet>;
  return <Sheet of="chats" title="Start a group" onClose={onClose} footer={friends.value.length > 0 && <Button kind="go" disabled={busy || !who.length} onClick={() => { void make(); }}>Start it</Button>}><Stack><Field label="What’s it called?" value={name} onInput={(v) => { set(v); no(''); }} maxLength={40} error={error || undefined} /><Friends value={who} onChange={pick} /><Text size={2} tone="mut">Only the people in it can read what’s said. Someone added later sees what comes after.</Text></Stack></Sheet>;
}
function AddFlock({ id, had, onClose }: { id: string; had: string[]; onClose: () => void }) {
  const [who, pick] = useState<string[]>([]), [busy, wait] = useState(false);
  const add = async () => { wait(true); try { await ask('meta', 'group-add', { id, members: who }); await caughtUp(); onClose(); say(who.length === 1 ? 'Added' : `Added ${who.length} people`); } catch (e) { onClose(); say(failed(e).message); } };
  return <Sheet of="chats" title="Add people" onClose={onClose} footer={<Button kind="go" disabled={busy || !who.length} onClick={() => { void add(); }}>Add them</Button>}><Friends value={who} onChange={pick} had={had} /></Sheet>;
}
