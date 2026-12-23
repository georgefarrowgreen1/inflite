// Chats, once they live here, as People has them: what can be done with one from its line, who wants to chat and who's been asked, and the ways to start:
// with someone, in a group, or by a link. chats.tsx is the way in, and has the older InFlite's own of each until then.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren, FunctionComponent } from 'preact';
import { Avatar, Banner, Button, Card, CopyBox, Field, Glyph, Hidden, Label, Line, Menu, Person, QrCode, Row, Rows, Sheet, Stack, Text, Thing, Waiting, say, type GlyphName } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { friends, live, mine, pictureOf, requests } from '../chat.ts';
import { home } from '../chat/home.ts';
import { call, failed, load, me, online, onLive, refresh, useRoute } from '../data.ts';
import { at, go } from '../router.ts';
import { Trouble, useDoing } from './doing.tsx';
import { until } from './getting-in.ts';
import { Invite } from './invite.tsx';
import { useNow } from './now.ts';
import { TickRow } from './pick.tsx';
import { NeedsConnection } from './state.tsx';
import { CHAT_DOES, chatHref, doesFor, isWith, quietFor, quietSaid, type ChatDo, type Conversation, type Friend, type Listed, type Request } from './talk.ts';
import { useSpaces } from './where.tsx';

/** Chat's own client. It's at work already when there's anything to ask it. */
export const theirs = () => load(() => import('../chat/index.ts'));
export const firstOf = (name: string) => name.trim().split(/\s+/)[0] || 'They';
/* ---- those they've blocked ---- */
const blocksAgain = () => refresh((n) => n === 'chat.blocks'), SELDOM = 5e3; let asked = 0, soon = false;
// (one's made or lifted from a chat's own page, Settings and their other devices too. All that's heard here is that something in Chat has changed, which may
// only be a message, so it's asked at once and then no more than every so often; and not at all while nothing shows it)
onLive((n) => { if (soon || n.t !== 'changed' || n.kind !== 'chat') return; soon = true; setTimeout(() => { soon = false; asked = Date.now(); void blocksAgain(); }, Math.max(200, asked + SELDOM - Date.now())); });
/** Whom they've blocked, by account. Nobody while chats are in the older InFlite, which keeps its own. */
export function useBlocked(): ReadonlySet<string> { const all = useRoute('chat.blocks', home.value === 'here' ? {} : null).data?.blocked; return useMemo(() => new Set(all?.map((x) => x.account)), [all]); }
/** Lifts it, and what was between them is as it was. Throws what went wrong. */
export async function unblock(account: string, name: string): Promise<void> { await (await theirs()).block(account, false); await blocksAgain(); say(`${firstOf(name)} isn’t blocked any more`); }
type Asks = FunctionComponent<{ account: string; name: string; onClose(): void; onDone?(): void }>;
/** Asks before it blocks someone (../screens/chat/report.tsx), and then this knows of it too. */
export function Block({ onClose, ...who }: { account: string; name: string; onClose: () => void }) {
  const [is, got] = useState<{ Block: Asks } | null>(null); useEffect(() => { let here = true; void load(() => import('../screens/chat/report.tsx')).then((m) => { if (here) got({ Block: m.Block }); }, () => { if (here) { say('That couldn’t be opened. Try again.'); onClose(); } }); return () => { here = false; }; }, []);
  return is && <is.Block {...who} onClose={() => { onClose(); void blocksAgain(); }} onDone={() => { void blocksAgain(); }} />;
}

/* ---- what can be done with one from its line ---- */
const LOOKS: Record<ChatDo, GlyphName> = { pin: 'up', unpin: 'fell', unread: 'record', read: 'check', quieten: 'moon', leave: 'back', end: 'close', unblock: 'undo' };
export function ChatMenu({ of, onClose }: { of: Conversation; onClose: () => void }) {
  const chat = of.chat!, group = chat.kind === 'group', first = firstOf(of.name), [open, set] = useState<'' | 'quieten' | 'over'>(''), clock = useNow(), doing = useDoing(), away = !online.value;
  /** Done, and the sheet's away; or what went wrong is said in it. */
  const run = async (f: (c: Awaited<ReturnType<typeof theirs>>) => Promise<unknown>, said = '') => { if ((await doing.run(async () => f(await theirs()))).ok) { onClose(); if (said) say(said); } };
  const does = (w: ChatDo) => {
    if (w === 'quieten') return set('quieten'); if (w === 'leave' || w === 'end') return set('over'); if (w === 'unblock') return void doing.run(() => unblock(chat.people![0]!.account, of.name)).then((r) => { if (r.ok) onClose(); });
    // (as far as what's last in it, so that something said this moment is still new)
    void run((c) => w === 'read' ? chat.unread ? c.read(chat.id, chat.at) : c.setChat(chat.id, { again: false }) : c.setChat(chat.id, w === 'unread' ? { again: true } : { pinned: w === 'pin' }));
  };
  if (open === 'over') return <Sheet title={group ? `Leave ${of.name}?` : `End your chat with ${first}?`} onClose={onClose} footer={<><Trouble of={doing.error} /><NeedsConnection /><Button onClick={onClose}>{group ? 'Stay' : 'Keep chatting'}</Button><Button kind="bad" disabled={!!doing.busy || away} onClick={() => { void run((c) => group ? c.leave(chat.id) : c.end(chat.id), group ? `You’ve left ${of.name}` : `Your chat with ${first} has ended`); }}>{group ? 'Leave' : 'End this chat'}</Button></>}>
    <Text>{group ? `You won’t get what’s said after this, and everyone in it will see you’ve gone. What you had stays here to read.${chat.runs && chat.runs === me.value?.account && chat.people?.length ? ' Someone else will run it.' : ''}` : `${first} isn’t told. You both keep what was said. To chat again, one of you has to ask and the other say yes.`}</Text></Sheet>;
  if (open === 'quieten') return <Sheet title={`Quieten ${of.name}`} onClose={onClose} footer={doing.error && <Trouble of={doing.error} />}><Stack gap={3}><Text size={2} tone="mut">{`${quietSaid(chat, clock)} You won’t be told of what’s said, and it isn’t counted. It’s all still here.`.trim()}</Text>
    <Rows>{quietFor(chat, clock).map((q) => <Row key={q.is} title={q.label} end={q.on ? <Glyph name="check" label="As it is now" /> : undefined} onOpen={() => { void run((c) => c.setChat(chat.id, q.to), q.is === 'off' ? `You’ll be told about ${of.name} again` : ''); }} />)}</Rows></Stack></Sheet>;
  return <Sheet title={of.name} onClose={onClose} footer={doing.error && <Trouble of={doing.error} />}><Rows>{doesFor(of).map((w) => <Row key={w} lead={<Glyph name={LOOKS[w]} />} title={CHAT_DOES[w]} onOpen={() => does(w)} />)}</Rows></Sheet>;
}

/* ---- who wants to, and who's been asked ---- */
export function RequestsHere() {
  const doing = useDoing(), [blocking, block] = useState<Request | null>(null), [no, wrong] = useState(''), all = requests.value, away = !online.value, nameOf = (r: Request) => r.name || r.handle || 'Someone'; if (!all.length && !blocking) return null;
  const run = (r: Request, name: string, f: (c: Awaited<ReturnType<typeof theirs>>) => Promise<unknown>) => { wrong(r.id); return doing.run(async () => f(await theirs()), `${r.id} ${name}`); };
  const trouble = (r: Request) => no === r.id && <Trouble of={doing.error} />, busy = !!doing.busy || away;
  // (one of them has the lime, unless something's open beside them: then what's in that is what's next)
  return <Stack gap={3}>{all.filter((r) => r.dir === 'in').map((r, i) => { const name = nameOf(r), first = firstOf(name); return <Card key={r.id} title={<Line gap={3}><Avatar id={r.account ?? r.id} name={name} src={pictureOf(r.avatar)} /><span>{`${name} wants to chat`}</span></Line>}
    actions={<><Button kind={i || at.value.pane ? undefined : 'go'} disabled={busy} label={`Chat with ${name}`} onClick={() => { void run(r, 'yes', (c) => c.answer(r.id, true)).then((x) => { if (x.ok && typeof x.got === 'string') go(chatHref(x.got)); }); }}>{`Chat with ${first}`}</Button><Button disabled={busy} label={`No, don’t chat with ${name}`} onClick={() => { void run(r, 'no', (c) => c.answer(r.id, false)).then((x) => { if (x.ok) say(`${first} won’t be told you said no`); }); }}>No</Button>
      {r.account && <Menu label={`More for ${name}`} items={[{ label: 'Block', glyph: 'close', onPick: () => away ? say('Blocking someone needs a connection.') : block(r) }]} />}</>}>{r.handle && <Text size={2} tone="mut">{`@${r.handle} in Chat`}</Text>}{trouble(r)}</Card>; })}
    {all.some((r) => r.dir === 'out') && <Rows>{all.filter((r) => r.dir === 'out').map((r) => { const name = nameOf(r); return <Row key={r.id} wrap lead={<Avatar id={r.account ?? r.id} name={name} />} title={`You’ve asked ${name}`} detail={no === r.id && doing.error ? doing.error.message : 'You can chat once they say yes.'} end={<Button disabled={busy} label={`Take it back from ${name}`} onClick={() => { void run(r, 'back', (c) => c.unask(r.id)).then((x) => { if (x.ok) say('Taken back'); }); }}>Take it back</Button>} />; })}</Rows>}
    {all.length > 0 && <NeedsConnection>Answering needs a connection.</NeedsConnection>}{blocking && <Block account={blocking.account!} name={nameOf(blocking)} onClose={() => block(null)} />}</Stack>;
}

/* ---- starting one ---- */
const asksOf = () => new Map(requests.value.flatMap((r) => r.dir === 'out' && r.account ? [[r.account, r] as const] : []));
/** Those who are there to be chatted with: friends, then others with an account here who aren't, blocked or not. */
function useThem(s: string) {
  const { data } = useRoute('people.list', {}, { fresh: 60e3 }), blocked = useBlocked(), everyone = data?.people ?? [], is = (...names: (string | undefined)[]) => !s || names.some((n) => n?.toLowerCase().includes(s)), own = me.value?.account;
  const nameOf = (f: Friend) => everyone.find((p) => isWith(f, p)), pals = friends.value.map((f) => ({ ...f, known: nameOf(f) })).filter((f) => is(f.name, f.known?.name, f.handle)), others = everyone.filter((p: Listed) => p.account && p.account !== own && !friends.value.some((f) => isWith(f, p)) && is(p.name, p.goesBy));
  return { pals, others, blocked, first: !!data };
}
export function StartChat({ onClose, onGroup }: { onClose: () => void; onGroup?: () => void }) {
  const [q, set] = useState(''), [byName, found] = useState<{ q: string; who: AnswerOf<'chat.find'> } | null>(null), [open, to] = useState<'' | 'link' | 'invite'>(''), doing = useDoing(), s = q.trim().toLowerCase().replace(/^@/, ''), { pals, others, blocked, first } = useThem(s), { spaces } = useSpaces(), asked = asksOf(), away = !online.value, handle = s.replaceAll(' ', '_'), hit = byName?.q === handle ? byName : null, one = hit?.who, own = one?.account === me.value?.account, theirName = one ? firstOf(one.name) : '';
  const ask = async (who: { account: string }, name: string) => { const r = await doing.run(async () => (await theirs()).ask(who), who.account); if (!r.ok) return; onClose(); if (r.got.chat) go(chatHref(r.got.chat)); else say(`Asked. You can chat once ${name} says yes.`); };
  // (only when it's asked for, not as it's typed: InFlite hears no more of whom they're looking for than it has to)
  const look = async () => { const r = await doing.run(() => call('chat.find', { body: { handle } }), 'name'); if (r.ok) found({ q: handle, who: r.got }); };
  const lift = (account: string, name: string) => { void doing.run(() => unblock(account, name), account); }, Lift = ({ account, name }: { account: string; name: string }) => <Button disabled={!!doing.busy || away} label={`Unblock ${name}`} onClick={() => lift(account, name)}>Unblock</Button>;
  if (open === 'link') return <ShareLink onClose={onClose} />; if (open === 'invite') return <Invite spaces={spaces} friend onClose={onClose} />;
  return <Sheet title="Start a chat" onClose={onClose} footer={doing.error && <Trouble of={doing.error} />}><Field label="Who with?" type="search" value={q} onInput={(v) => { set(v); doing.clear(); }} placeholder="A name" autoComplete="off" onEnter={() => { if (s.length > 1 && !pals.length && !others.length && !hit && !away) void look(); }} hint={mine.value?.handle ? `You’re @${mine.value.handle} in Chat, for people who don’t know you here.` : undefined} />
    {pals.length > 0 && <Rows>{pals.slice(0, s ? 20 : 8).map((f) => { const name = f.known?.name ?? f.name, no = !!f.account && blocked.has(f.account); return no ? <Row key={f.id} lead={<Avatar id={f.known?.id ?? f.account!} name={name} />} title={name} detail="You’ve blocked them" end={<Lift account={f.account!} name={name} />} /> : <Person key={f.id} id={f.known?.id ?? f.account ?? f.id} name={name} src={pictureOf(f.avatar)} detail={f.handle ? `@${f.handle}` : undefined} href={chatHref(f.id)} />; })}</Rows>}
    {others.length > 0 && <div><Label>Ask them to chat</Label><Rows>{others.slice(0, s ? 20 : 8).map((p) => <Row key={p.id} lead={<Avatar id={p.id} name={p.name} />} title={p.name} detail={blocked.has(p.account!) ? 'You’ve blocked them' : p.goesBy ? `Goes by ${p.goesBy}` : p.detail} end={blocked.has(p.account!) ? <Lift account={p.account!} name={p.name} /> : asked.has(p.account!) ? 'Asked' : <Button disabled={!!doing.busy || away} label={`Ask ${p.name} to chat`} onClick={() => { void ask({ account: p.account! }, firstOf(p.name)); }}>Ask</Button>} />)}</Rows></div>}
    {s.length > 1 && !pals.some((f) => f.handle === handle) && <div><Label>By their name in Chat</Label><Rows>{one ? <Row lead={<Avatar id={one.account} name={one.name} />} title={own ? `${one.name} (you)` : one.name} detail={`@${one.handle}`} end={own ? undefined : blocked.has(one.account) ? <Lift account={one.account} name={one.name} /> : asked.has(one.account) ? 'Asked' : <Button kind="go" disabled={!!doing.busy || away} label={`Ask ${one.name} to chat`} onClick={() => { void ask({ account: one.account }, theirName); }}>Ask</Button>} />
      : <Row wrap title={`@${handle}`} detail={hit ? 'Nobody goes by that name in Chat. Check how it’s spelt.' : 'The name they chose for themselves there'} end={!hit && <Button disabled={!!doing.busy || away} label={`Find @${handle} in Chat`} onClick={() => { void look(); }}>{doing.busy === 'name' ? 'Looking' : 'Find'}</Button>} />}</Rows><Hidden live>{hit ? one ? `Found ${one.name}` : 'Nobody goes by that name' : ''}</Hidden></div>}
    {first && !s && !pals.length && !others.length && <Text tone="mut">Nobody you know is here to chat with yet. Send someone a link, or invite them.</Text>}
    <NeedsConnection>Asking someone new needs a connection.</NeedsConnection>
    <Rows>{onGroup && friends.value.length > 1 && !s && <Thing glyph="people" title="Start a group" detail="With people you chat with" onOpen={onGroup} />}<Thing glyph="link" title="Share your link" detail="For someone who’s already on InFlite" onOpen={() => to('link')} />{me.value?.role !== 'guest' && <Thing glyph="mail" title="Invite someone" detail="For someone who isn’t yet" onOpen={() => to('invite')} />}</Rows></Sheet>;
}
/** People to put in a group, by account. `had` are in it already. */
function Pals({ value, onChange, had = [], onLink }: { value: string[]; onChange: (accounts: string[]) => void; had?: string[]; onLink: () => void }) {
  const [q, set] = useState(''), blocked = useBlocked(), all = friends.value.filter((f) => f.account && !had.includes(f.account) && !blocked.has(f.account)), s = q.trim().toLowerCase(), shown = all.filter((f) => !s || f.name.toLowerCase().includes(s) || f.handle.includes(s));
  return <Stack gap={3}>{all.length > 8 && <Field label="Find someone" hideLabel type="search" placeholder="A name" value={q} onInput={set} />}{all.length ? shown.length ? <Rows>{shown.map((f) => <TickRow key={f.id} label={f.name} detail={f.handle ? `@${f.handle}` : undefined} on={value.includes(f.account!)} onChange={(on) => onChange(on ? [...value, f.account!] : value.filter((x) => x !== f.account))} />)}</Rows> : <Text tone="mut">Nobody you chat with is called that.</Text> : <Text tone="mut">{had.length ? 'Everyone you chat with is in it already.' : 'There’s nobody to put in it yet.'}</Text>}
    <Row wrap title="Only people you chat with can be in it" detail="Someone else can be, once they’ve opened your link." end={<Button onClick={onLink}>Share your link</Button>} /></Stack>;
}
/** A sheet that picks people, and gives way to the link for someone who isn't there to be picked. */
function Picking({ title, yes, ready, had, value, onChange, doing, onYes, onClose, children }: { title: string; yes: string; ready: boolean; had?: string[]; value: string[]; onChange: (a: string[]) => void; doing: ReturnType<typeof useDoing>; onYes: () => void; onClose: () => void; children?: ComponentChildren }) {
  const [link, share] = useState(false); if (link) return <ShareLink onClose={() => share(false)} />;
  return <Sheet title={title} onClose={onClose} footer={<>{doing.error?.field !== 'name' && <Trouble of={doing.error} />}<NeedsConnection /><Button kind="go" disabled={!ready || !!doing.busy || !online.value} onClick={onYes}>{yes}</Button></>}><Stack>{children}<Pals value={value} onChange={onChange} had={had} onLink={() => share(true)} /></Stack></Sheet>;
}
export function StartGroup({ onClose }: { onClose: () => void }) {
  const [name, set] = useState(''), [who, pick] = useState<string[]>([]), doing = useDoing();
  const make = async () => { const r = await doing.run(async () => (await theirs()).group(name.trim(), who)); if (r.ok) { onClose(); go(chatHref(r.got, true)); } };
  return <Picking title="Start a group" yes={doing.busy ? 'Starting it' : 'Start it'} ready={!!name.trim() && who.length > 0} value={who} onChange={pick} doing={doing} onYes={() => { void make(); }} onClose={onClose}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); doing.clear(); }} maxLength={60} error={doing.error?.field === 'name' ? doing.error.message : undefined} hint="Everyone in it sees this. Only they can read what’s said." /></Picking>;
}
/** `had`: the accounts of those who are in it. */
export function AddHere({ id, had, onClose }: { id: string; had: string[]; onClose: () => void }) {
  const [who, pick] = useState<string[]>([]), doing = useDoing(), add = async () => { if ((await doing.run(async () => (await theirs()).add(id, who))).ok) { onClose(); say(who.length === 1 ? `${firstOf(friends.value.find((f) => f.account === who[0])?.name ?? '')} is in it now` : `${who.length} people are in it now`); } };
  return <Picking title="Add people" yes={doing.busy ? 'Adding them' : 'Add them'} ready={who.length > 0} had={had} value={who} onChange={pick} doing={doing} onYes={() => { void add(); }} onClose={onClose}><Text size={2} tone="mut">They’ll see what’s said from now on, and nothing from before.</Text></Picking>;
}

/* ---- a link ---- */
/** The last one made here, until it's been copied or sent: there are only five, so opening this twice doesn't use up two. */
let unsent: { account: string; url: string; until: number } | null = null;
export const shareIt = (url: string) => navigator.share({ title: 'Chat with me on InFlite', url });
export function ShareLink({ onClose }: { onClose: () => void }) {
  const [link, set] = useState<{ url: string; until: number } | null>(null), doing = useDoing(), { now, zone } = useNow(), on = online.value, ready = live.value, shares = 'share' in navigator, sent = () => { unsent = null; };
  const make = async () => {
    const r = await doing.run(async () => { const c = await theirs(), had = unsent, account = me.peek()!.account; if (had?.account === account && had.until > Date.now()) try { if ((await c.linkFrom(had.url.split('#')[1]!)).own) return had; } catch (e) { /* (it's been used) */ if (failed(e).code !== 'not_found') throw e; } const l = await c.link(); unsent = { ...l, account }; return l; }); if (r.ok) set(r.got);
  };
  useEffect(() => { if (on && ready && !link) void make(); }, [on, ready]);
  return <Sheet title="Share your link" onClose={onClose} footer={link && <>{shares && <Button onClick={onClose}>Done</Button>}<Button kind="go" glyph={shares ? 'share' : undefined} onClick={() => { if (!shares) return onClose(); void shareIt(link.url).then(sent, () => {}); }}>{shares ? 'Share it' : 'Done'}</Button></>}>
    <Text>It works once, for a week. Whoever opens it can chat with you straight away, so send it only to them.</Text>
    {link ? <><div onClick={sent}><CopyBox label="Your link" value={link.url} hint={`${until(new Date(link.until).toISOString(), now, zone)}.`} /></div><QrCode value={link.url} label="Your link, for a camera" /></> : doing.error ? <Banner tone="bad" action={doing.error.code === 'cannot' ? undefined : <Button onClick={() => { void make(); }}>Try again</Button>}>{doing.error.message}</Banner> : !on ? <Text tone="mut">This needs a connection.</Text> : <Waiting lines={1} label="Making your link" />}</Sheet>;
}
