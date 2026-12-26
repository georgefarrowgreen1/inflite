// One conversation as it was before chats moved here, for as long as they haven't. The words are opened and sealed on this device by
// the first generation's own client (../chat-gen1.ts); what a message can say and how it's said are in ../parts/talk.ts.
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Banner, Button, ChatFile, ChatHead, ChatMarkButton, ChatMsg, ChatPane, ChatPhoto, ChatReply, ChatThread, ChatVoice, DayMark, Empty, Field, FileButton, Hidden, Line, Linkify, Menu, RoundButton, Row, Rows, Say, Sheet, Source, Stack, Text, Thread, Waiting, say } from '@inflite/ui';
import { caughtUp, ask, block, friends, groups, keywarn, live, mine, outgoing, pictureOf, rows, sendMedia, sendText, shrunk, standing, useChat, useMedia, newestIn } from '../chat-gen1.ts';
import { hold } from '../chat/home.ts';
import { failed, me as here, online, useRoute, writing } from '../data.ts';
import { AddToGroup, ChatsAway } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { useNow } from '../parts/now.ts';
import { useInHand } from '../parts/in-hand.ts';
import { canRecord, useRecorder } from '../parts/record.ts';
import { REACTIONS, aboutNow, byDay, canTakeBack, chatHref, digitsIn, footOf, markOf, membersSaid, quoteOf, saidIn, type Friend, type Group, type Listed, type Msg } from '../parts/talk.ts';
import { ago, count, sizeName } from '../parts/words.ts';
import { OnlyShown, go, type ScreenProps } from '../router.ts';

const MOST = 8 * 1024 * 1024, PICTURE = /\.(jpe?g|png|webp|gif|avif)$/i, TYPES: Record<string, string> = { png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };
type Doing = 'safety' | 'people' | 'add' | 'name' | 'leave' | 'block' | 'remove' | null;
const told = (go: Promise<unknown>, done?: string) => go.then(() => { if (done) say(done); return true; }, (e) => { say(failed(e).message); return false; });

export default function Chat(p: ScreenProps) { return useContext(OnlyShown) ? <Shown {...p} /> : <Open {...p} />; }
/** Beside the list, before anyone's opened it: what was said last, as words. Opening a chat is what tells
 *  the other person it's been read, so this never does. */
function Shown({ params }: ScreenProps) {
  const id = params.id!, clock = useNow(), up = live.value, row = rows.value?.find((r) => r.id === id), group = groups.value.find((g) => g.id === id), friend = friends.value.find((f) => f.id === id), { data } = useRoute('people.list', {}, { fresh: 60e3 }), person = data?.people.find((p) => p.gen1 === id), [said, set] = useState('');
  useEffect(() => { let on = true; set(''); if (up && row?.unread) void newestIn(id, row.at).then((x) => { if (on) set(x); }); return () => { on = false; }; }, [id, up, row?.at, row?.unread]);
  if (!row) return <Waiting lines={2} label="Opening your chat" />; const name = person?.name ?? row.name, words = said || row.line || (row.flying ? 'A pigeon is on its way' : row.at ? 'A sealed message' : 'Nothing’s been said yet');
  return <ChatPane head={<ChatHead id={person?.id ?? id} name={name} src={faceOf(person?.account) ?? pictureOf(row.avatar)} group={row.kind === 'group'} detail={<><Source sealed>Sealed</Source><span>{group ? membersSaid(group, mine.value?.id) : friend ? aboutNow(friend, clock) : ''}</span></>} />} bar={<Line><Button href={chatHref(id, row.kind === 'group')} glyph="chat">{row.unread ? 'Read and answer' : 'Open the chat'}</Button></Line>}>
    <Thread label={`The last message with ${name}`}>{row.at > 0 && <DayMark>{ago(row.at, clock.now, clock.zone)}</DayMark>}<ChatMsg from={row.unread ? name : 'Last said'} quiet={!said && !row.line} foot={row.unread > 1 ? `The newest of ${row.unread}` : row.unread ? 'New' : undefined}>{words}</ChatMsg></Thread></ChatPane>;
}
function Open({ params }: ScreenProps) {
  const id = params.id!, clock = useNow(), { chat, typing, gone } = useChat(id), up = live.value, isGroup = params.kind === 'group' || chat?.kind === 'group', me = mine.value?.id;
  const friend = friends.value.find((f) => f.id === id), group = groups.value.find((g) => g.id === id), row = rows.value?.find((r) => r.id === id), name = friend?.name ?? group?.name ?? row?.name ?? 'Chat', first = name.split(' ')[0]!;
  const { data } = useRoute('people.list', {}, { fresh: 60e3 }), person = isGroup ? undefined : data?.people.find((p) => p.gen1 === id);
  const [open, setOpen] = useState(''), [reply, setReply] = useState<Msg | null>(null), [doing, set] = useState<Doing>(null), [large, see] = useState<Msg | null>(null), [older, wait] = useState(false);
  useEffect(() => { setOpen(''); setReply(null); set(null); see(null); }, [id]);
  const msgs = chat?.msgs ?? [], last = msgs.at(-1), out = new Map(outgoing.value.filter((o) => o.chatId === id).map((o) => [o.id, o]));
  useEffect(() => { if (up && last && last.from !== 'me' && document.visibilityState === 'visible') void ask('read', id).catch(() => {}); }, [last?.id, up]);

  if (!up && !chat) return standing.value === 'opening' ? <Waiting lines={4} label="Opening your chat" /> : <ChatPane head={<ChatHead id={id} name="Chat" />}><ChatsAway whole /></ChatPane>;
  // (one that ends while it's open is still what was open: it's over once nobody of that name can be chatted with)
  if (gone || (rows.value && !row && (!chat || !(isGroup ? group : friend)))) return <ChatPane head={<ChatHead id={id} name="Chat" />}><Empty title={isGroup ? 'You’re not in this group' : 'You can’t chat with them now'} action={<Button href="/people">Go to People</Button>}>{isGroup ? 'You left it, or it isn’t there any more.' : 'They’ve left InFlite, or one of you ended the chat. You can ask them again from People.'}</Empty></ChatPane>;

  const nameOf = (m: Msg) => m.from === 'me' ? 'You' : isGroup ? group?.members.find((x) => x.id === m.from)?.name ?? 'Someone who’s left' : name, changed = isGroup ? (group?.members ?? []).filter((x) => x.id !== me && keywarn.value.friends.includes(x.id)) : friend?.keyChanged ? [{ id, name }] : [];
  const look = typing ? `${first} is typing` : isGroup ? group ? membersSaid(group, me) : '' : friend ? aboutNow(friend, clock) : '';
  const head = <ChatHead id={isGroup ? id : person?.id ?? id} name={name} src={faceOf(person?.account) ?? pictureOf(friend?.avatar)} group={isGroup} href={person && `/people/${encodeURIComponent(person.id)}`} detail={<><Source sealed>Sealed</Source>{look && <span>{look}</span>}</>}
    end={up && <Menu label="More about this chat" items={isGroup ? [{ label: 'People in it', glyph: 'people', onPick: () => set('people') }, { label: 'Add people', glyph: 'plus', onPick: () => set('add') }, { label: 'Change its name', glyph: 'edit', onPick: () => set('name') }, { label: group?.muted ? 'Tell me about new messages' : 'Stop telling me about it', glyph: 'bell', onPick: () => { void told(ask('meta', 'group-mute', { id, muted: !group?.muted }), group?.muted ? 'You’ll be told about new messages' : `You won’t be told about ${name}`); } }, { label: 'Leave it', glyph: 'close', onPick: () => set('leave') }]
      : [...(person ? [{ label: `${first}’s page`, glyph: 'people' as const, href: `/people/${encodeURIComponent(person.id)}` }] : []), { label: 'Check it’s them', glyph: 'key', onPick: () => set('safety') }, { label: 'End this chat', glyph: 'close', onPick: () => set('remove') }, { label: `Block ${first}`, glyph: 'lock', onPick: () => set('block') }]} />} />;
  const answered = (r: Msg) => { setReply(r); setOpen(''); document.querySelector<HTMLElement>('#pane textarea')?.focus(); };
  const line = (m: Msg, i: number, all: Msg[]) => {
    const said = saidIn(m, first, clock), o = out.get(m.id), from = nameOf(m), q = m.replyTo ? msgs.find((x) => x.id === m.replyTo) : undefined, away = m.recalled || m.flight?.lost || !!o || (m.flight?.flying && m.from !== 'me');
    const marks = REACTIONS.flatMap(([emoji, n]) => m.reactions[emoji] ? [{ emoji, name: n, n: m.reactions[emoji]!, mine: m.mine === emoji }] : []);
    return <ChatMsg key={m.id} mine={m.from === 'me'} from={from} who={isGroup && m.from !== 'me' && all[i - 1]?.from !== m.from ? from : undefined} quiet={said.quiet && !!said.text} quote={m.replyTo ? { who: q ? nameOf(q) : 'Earlier', text: quoteOf(q) } : undefined} marks={marks} foot={footOf(m, clock, { out: o, group: isGroup })} about={quoteOf(m).slice(0, 40)}
      media={!away || o ? <Media m={m} from={from} onSee={() => see(m)} /> : undefined} below={o?.state === 'failed' && <Button onClick={() => { void ask<{ ok: boolean }>('retrySend', id, m.id).then((r) => { if (!r.ok) say('It still hasn’t gone. It’s kept here to try again.'); }, (e) => say(failed(e).message)); }}>Try again</Button>}
      open={open === m.id} onOpen={away ? undefined : () => setOpen(open === m.id ? '' : m.id)}
      actions={<>{REACTIONS.map(([emoji, n]) => <ChatMarkButton key={emoji} emoji={emoji} name={n} on={m.mine === emoji} onClick={() => { void told(ask('react', id, m.id, emoji)); setOpen(''); }} />)}<Button onClick={() => answered(m)}>Answer</Button>{!!m.text && <Button onClick={() => { void navigator.clipboard.writeText(m.text!).then(() => say('Copied'), () => say('This browser wouldn’t copy it')); setOpen(''); }}>Copy</Button>}{canTakeBack(m, o) && <Button onClick={() => { void told(ask('recall', id, m.id), 'Taken back'); setOpen(''); }}>Take it back</Button>}</>}>
      {said.text && (said.quiet ? said.text : <Linkify text={said.text} />)}</ChatMsg>;
  };
  return <><ChatPane head={head} bar={chat && (changed.length ? <>{changed.map((c) => <Banner key={c.id} tone="bad" action={<Button onClick={() => set('safety')}>Check it’s them</Button>}>{`${c.name.split(' ')[0]}’s key has changed, as it does on a new device. Check it’s them before you send anything.`}</Banner>)}</> : <Compose id={id} kind={isGroup ? 'group' : 'chat'} name={isGroup ? name : first} draft={chat.draft ?? ''} reply={reply && { id: reply.id, who: nameOf(reply), text: quoteOf(reply) }} onReply={() => setReply(null)} />)}>
    {standing.value === 'offline' && <ChatsAway />}
    {!chat ? <Waiting lines={4} label="Opening your chat" /> : <>
      {chat.older && <Line><Button disabled={older} onClick={() => { wait(true); void told(ask('older', id, msgs[0]?.at ?? 0)).then(() => wait(false)); }}>Earlier messages</Button></Line>}
      {msgs.length === 0 && <Empty title="Nothing’s been said yet">{`What you write is sealed on this device. Only ${isGroup ? 'the people in this group' : `you and ${first}`} can read it.`}</Empty>}
      <ChatThread label={`Messages with ${name}`} last={last?.id ?? ''} mine={last?.from === 'me'}>{byDay(msgs, clock.zone).flatMap((d) => [<DayMark key={d.day}>{markOf(d.day, clock)}</DayMark>, ...d.msgs.map(line)])}</ChatThread><Hidden live>{typing ? `${first} is typing` : ''}</Hidden></>}</ChatPane>
    {doing === 'safety' && <Safety who={changed[0] ?? { id, name }} friend={isGroup ? undefined : friend} onClose={() => set(null)} />}
    {doing === 'people' && group && <People group={group} me={me} account={here.value?.account} people={data?.people ?? []} onClose={() => set(null)} />}{doing === 'add' && group && <AddToGroup id={id} had={group.members.map((m) => m.id)} onClose={() => set(null)} />}
    {doing === 'name' && <Rename id={id} name={name} onClose={() => set(null)} />}
    {doing === 'leave' && <Sure title={`Leave ${name}?`} go="Leave" onClose={() => set(null)} onGo={() => ask('meta', 'group-leave', { id })} said={`You’ve left ${name}`}>You won’t get what’s said after this, and what’s been said goes from here. Someone in it can add you again.</Sure>}
    {doing === 'remove' && <Sure title={`End your chat with ${first}?`} go="End it" onClose={() => set(null)} onGo={() => ask('meta', 'friends', { method: 'DELETE', id })} said={`You and ${first} can’t chat now`}>{`${first} isn’t told. To chat again, one of you has to ask and the other say yes.`}</Sure>}
    {doing === 'block' && <Sure title={`Block ${first}?`} go="Block" onClose={() => set(null)} onGo={() => block(id, true)} said={`${first} is blocked`}>{`${first} can’t message you or ask to, and isn’t told. You can unblock them from “Start a chat” in People.`}</Sure>}
    {large && <Look m={large} from={nameOf(large)} onClose={() => see(null)} />}</>;
}

/* ---- what's in a message besides words ---- */
const typeOf = (name = '') => { const end = name.split('.').at(-1)!.toLowerCase(); return PICTURE.test(name) ? TYPES[end] ?? 'image/jpeg' : undefined; };
function Media({ m, from, onSee }: { m: Msg; from: string; onSee: () => void }) {
  if (m.kind === 'viewonce') return m.from === 'me' || m.opened ? <Text as="span">{m.opened ? m.from === 'me' ? 'Photo, seen' : 'A photo you’ve seen' : 'Photo, to see once'}</Text> : <Button glyph="image" label={`See the photo from ${from}, once`} onClick={onSee}>See it, once</Button>;
  return m.media ? <Kept m={m} from={from} onSee={onSee} /> : null;
}
function Kept({ m, from, onSee }: { m: Msg; from: string; onSee: () => void }) {
  const { kind, name } = m.media!, type = kind === 'file' ? typeOf(name) : undefined, url = useMedia(m.media!.ref, type);
  return kind === 'voice' ? <ChatVoice src={url} label={`Recording from ${from}`} /> : kind === 'photo' || type ? <ChatPhoto src={url} alt={`Photo from ${from}`} onOpen={onSee} /> : <ChatFile href={url} name={name ?? 'File'} />;
}
function Look({ m, from, onClose }: { m: Msg; from: string; onClose: () => void }) {
  const once = m.kind === 'viewonce', url = useMedia(m.media?.ref ?? m.id, m.media?.kind === 'file' ? typeOf(m.media.name) : undefined);
  // (it's been seen once it's here, and its place in the chat says so)
  useEffect(() => { if (once && url) void caughtUp(); }, [once, url]);
  return <Sheet title={`Photo from ${from === 'You' ? 'you' : from.split(' ')[0]}`} onClose={onClose} footer={!once && url && <ChatFile href={url} name={m.media?.name ?? 'photo.jpg'} />}><ChatPhoto large src={url} alt={`Photo from ${from}`} />{once && <Text size={2} tone="mut">This can be seen once. It goes when you close it.</Text>}</Sheet>;
}

/* ---- writing ---- */
interface Going { key: number; text: string }
function Compose({ id, kind, name, draft, reply, onReply }: { id: string; kind: 'chat' | 'group'; name: string; draft: string; reply: { id: string; who: string; text: string } | null; onReply: () => void }) {
  const [text, write] = useState(draft), [more, show] = useState(false), [going, setGoing] = useState<Going[]>([]), [busy, wait] = useState(''), [unkept, miss] = useState(false), now = useRef({ text: draft, kept: draft as string | null, n: 0 }); now.current.text = text;
  // (counted as being written, so that the page doesn't go in the middle of it; but not for ever, if what keeps it has stopped answering. What couldn't be kept is only here)
  const keep = () => {
    const x = now.current, t = x.text; if (t === x.kept) return; x.kept = t; const lost = () => { if (x.kept === t) x.kept = null; miss(true); };
    void writing(Promise.race([ask<{ ok: boolean }>('draft', id, t.slice(0, 4000)).then((r) => r.ok), new Promise<boolean>((ok) => { setTimeout(ok, 3000, false); })])).then((ok) => { if (ok) miss(false); else lost(); }, lost);
  };
  useEffect(() => { if (text === now.current.kept) return; const t = setTimeout(keep, 400); return () => clearTimeout(t); }, [text]);
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') keep(); }; document.addEventListener('visibilitychange', hide); addEventListener('beforeunload', keep); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('beforeunload', keep); keep(); }; }, []);
  const send = async () => {
    const t = text.trim(), key = ++now.current.n; if (!t) return; if (t.length > 4000) return say(`That’s ${count(t.length - 4000, 'letter')} too long. Send it in two.`);
    write(''); onReply(); setGoing((g) => [...g, { key, text: t }]); now.current.kept = '';
    // (the client only clears a draft it knows it's sent)
    try { await sendText(id, t, reply?.id); void ask('draft', id, now.current.text).catch(() => {}); } catch (e) { say(failed(e).message); if (!now.current.text) write(t); } setGoing((g) => g.filter((x) => x.key !== key));
  };
  const put = async (file: Blob | undefined, as: 'photo' | 'keep' | 'file' | 'voice') => {
    if (!file) return; show(false); wait(as === 'voice' ? 'Sending your recording' : as === 'file' ? 'Sending your file' : 'Sending your photo');
    try {
      if (as === 'file' && file.size > MOST) return say(`That’s ${sizeName(file.size)}, and a file in a chat can be up to 8 MB. Put it in your Library and share it from there.`);
      const small = as === 'photo' || as === 'keep' ? await shrunk(file) : file; await sendMedia(id, kind, as === 'keep' ? new File([small], 'photo.jpg', { type: small.type }) : small, as === 'keep' ? 'file' : as);
    } catch (e) { say(failed(e).message); } finally { wait(''); }
  };
  const rec = useRecorder((b) => { void put(b, 'voice'); }); useInHand(rec.on || !!busy || going.length > 0);
  // (chats may move while this is open: it stays until what's in hand has gone, or is back in the box)
  const inHand = rec.on || !!busy || going.length > 0; useInHand(inHand); useLayoutEffect(() => hold(inHand), [inHand]); useLayoutEffect(() => () => hold(false), []);
  return <>{going.map((g) => <ChatMsg key={g.key} mine from="You" foot="Sending">{g.text}</ChatMsg>)}{busy && <Text size={2} tone="mut" live>{busy}</Text>}
    {reply && <ChatReply who={`Answering ${reply.who === 'You' ? 'yourself' : reply.who}`} text={reply.text} onClose={onReply} />}{rec.error && <Text size={2} tone="bad" live>{rec.error}</Text>}
    {more && !rec.on && <Line><FileButton glyph="image" accept="image/*" onPick={(f) => { void put(f[0], 'photo'); }}>Photo, seen once</FileButton><FileButton glyph="image" accept="image/*" onPick={(f) => { void put(f[0], 'keep'); }}>Photo to keep</FileButton><FileButton glyph="file" onPick={(f) => { void put(f[0], 'file'); }}>File</FileButton>{canRecord() && <Button glyph="mic" onClick={() => { show(false); void rec.start(); }}>Record</Button>}</Line>}
    {rec.on ? <Line spread><Text live={false}>{`Recording, ${Math.floor(rec.secs / 60)}:${String(rec.secs % 60).padStart(2, '0')}`}</Text><Line><Button onClick={() => rec.stop(false)}>Throw it away</Button><Button kind="go" onClick={() => rec.stop(true)}>Send it</Button></Line></Line>
      : <Say label={`Message ${name}`} kept={!unkept && text.length <= 4000} placeholder={online.value ? `Message ${name}` : 'It’ll go when you’re back online'} value={text} onInput={write} onSend={() => { void send(); }} start={<RoundButton glyph={more ? 'close' : 'plus'} kind="plain" label={more ? 'Put these away' : 'Send something else'} expanded={more} onClick={() => show(!more)} />} />}</>;
}

/* ---- about the chat ---- */
function Sure({ title, go: on, children, onGo, onClose, said }: { title: string; go: string; children: string; onGo: () => Promise<unknown>; onClose: () => void; said: string }) {
  const [busy, wait] = useState(false), [error, no] = useState('');
  const yes = async () => { wait(true); try { await onGo(); onClose(); go('/people', { replace: true }); say(said); void caughtUp(); } catch (e) { no(failed(e).message); wait(false); } };
  return <Sheet title={title} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={busy} onClick={() => { void yes(); }}>{on}</Button></>}><Text>{children}</Text>{error && <Text tone="bad" live>{error}</Text>}</Sheet>;
}
function Rename({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [v, set] = useState(name), [error, no] = useState(''), save = async () => { if (!v.trim()) return no('Give it a name.'); try { await ask('meta', 'group-name', { id, name: v.trim() }); await caughtUp(); onClose(); say(`It’s called ${v.trim()} now, for everyone in it`); } catch (e) { no(failed(e).message); } };
  return <Sheet title="Change its name" onClose={onClose} footer={<Button kind="go" onClick={() => { void save(); }}>Save</Button>}><Field label="What’s it called?" value={v} onInput={set} maxLength={40} error={error || undefined} onEnter={() => { void save(); }} /></Sheet>;
}
function People({ group, me, account, people, onClose }: { group: Group; /** who they are in Chat */ me?: string; /** and here */ account?: string; people: Listed[]; onClose: () => void }) {
  return <Sheet title={group.name} onClose={onClose}><Rows>{group.members.map((m) => { const own = m.id === me, p = people.find((x) => x.gen1 === m.id); return <Row key={m.id} lead={<Avatar id={p?.id ?? m.id} name={m.name} hue={own ? 'navy' : undefined} src={faceOf(own ? account : p?.account) ?? pictureOf(friends.value.find((f) => f.id === m.id)?.avatar)} />} title={own ? 'You' : m.name} href={p ? `/people/${encodeURIComponent(p.id)}` : undefined} />; })}</Rows></Sheet>;
}
/** The number both of them see, if nobody's in between. */
function Safety({ who, friend, onClose }: { who: { id: string; name: string }; friend?: Friend; onClose: () => void }) {
  const [is, set] = useState<{ digits: string; verified: boolean; keyChanged: boolean } | null>(null), [error, no] = useState(''), first = who.name.split(' ')[0]!;
  useEffect(() => { void ask<{ digits: string; verified: boolean; keyChanged: boolean }>('safety', who.id).then(set, (e) => no(failed(e).message)); }, [who.id]);
  const same = async () => { try { if (is!.keyChanged) await ask('trust', who.id); if (friend) await ask('verify', who.id, true); onClose(); say(`Checked. It’s ${first}`); } catch (e) { no(failed(e).message); } };
  return <Sheet title={`Is it ${first}?`} onClose={onClose} footer={is && (is.verified && !is.keyChanged ? <Button onClick={() => { void told(ask('verify', who.id, false)).then(onClose); }}>Forget I checked</Button> : <><Button onClick={onClose}>Not yet</Button><Button kind="go" onClick={() => { void same(); }}>They match</Button></>)}>
    <Stack><Text>{is?.keyChanged ? `${first}’s key isn’t the one you’ve been talking to. Call them, or meet, and compare these numbers before you go on.` : is?.verified ? `You’ve checked that these match ${first}’s. If the key ever changes, you’ll be told.` : `Call ${first}, or meet, and compare these numbers with the ones on their screen. If they’re the same, nobody’s in between.`}</Text>
      {is ? <Text size={4} num strong>{digitsIn(is.digits).join(' ')}</Text> : !error && <Waiting lines={1} />}{error && <Text tone="bad">{error}</Text>}</Stack></Sheet>;
}
