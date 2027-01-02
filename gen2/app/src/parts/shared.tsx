// Something shared from another app: what is it to be? The service worker has put it by (../sw-share.ts), and nothing's done with it until it's chosen here. Each choice is InFlite's own way of doing
// that thing, begun with what was shared. Shutting it lets go of the copy; closing InFlite in the middle leaves it for a day.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Empty, Glyph, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import * as chat from '../chat/index.ts';
import { home } from '../chat/home.ts';
import { chatsShut } from '../chat.ts';
import { items, me } from '../data.ts';
import { asks, at, go } from '../router.ts';
import { ChatPick } from '../screens/chat/pick.tsx';
import { putsOf } from '../screens/chat/photos.tsx';
import { FilesSheet } from '../screens/library/sheets.tsx';
import { AddSheet } from './add.tsx';
import type { AddKind } from './draft.ts';
import { hand } from './handed.ts';
import { useMayMail } from './may-mail.tsx';
import { GONE, calledOf, filesSaid, forChat, hiddenSaid, restOf, wordsOf } from './shared.ts';
import { filesOf, isOver, letGo, whatsHere, type Came, type What } from './shared-here.ts';
import { putUp } from './uploads.ts';

type As = 'files' | 'note' | 'todo' | 'event' | 'chat';
function Shared({ what, files, onDone }: { what: What; files: File[]; onDone: () => void }) {
  const [as, is] = useState<As | null>(null), mails = useMayMail(), guest = me.value?.role === 'guest', called = calledOf(what), rest = restOf(what), chats = home.value === 'here' && !chatsShut(), used = useRef(false), back = () => { if (!used.current) is(null); };
  // (it's theirs who shared it: whoever's here now may not be)
  const mine = me.value?.account === what.who; useEffect(() => { if (!mine) onDone(); }, [mine]);
  /** What's been chosen has it now. */
  const done = () => { used.current = true; onDone(); };
  // (a page that has all of the screen, or someone on their way in, isn't interrupted)
  if (!mine || at.value.bare || at.value.whole) return null;

  const over = { title: called, notes: rest }, room = files.length > 0 && !guest;
  if (as === 'files') return <FilesSheet files={files} onAdded={done} onClose={back} />;
  if (as === 'note') return <AddSheet kind="note" over={over} onClose={back} onDone={(id) => { if (room) hand({ to: id, files }); done(); go(`/note/${id}`); }} />;
  if (as === 'todo' || as === 'event') return <AddSheet kind={as} over={over} onClose={back} onDone={(id) => { done(); if (room) void goesWith(id, files); }} />;
  if (as === 'chat') return <InChat what={what} files={files} onSent={done} onClose={back} />;

  const words = !!(what.title || what.text || what.url), withIt = files.length > 1 ? 'With the files beside it' : 'With the file beside it', kinds: { kind: AddKind & As; glyph: 'note' | 'check' | 'day'; title: string; detail: string }[] = [
    { kind: 'note', glyph: 'note', title: 'Make a note', detail: room ? withIt : 'With what it says in it' }, { kind: 'todo', glyph: 'check', title: 'Add a to-do', detail: room ? withIt : 'With a day, or whenever' },
    { kind: 'event', glyph: 'day', title: 'Add an event', detail: room ? withIt : 'At a time, or all day' }];
  // (a guest may write things down, and not add files)
  const makes = room || words ? kinds : [], none = !room && !makes.length && !chats;
  return <Sheet of="" title="What’s it for?" onClose={() => { onDone(); say(`It wasn’t kept. It’s still where you shared it from.`); }}><Stack>
    <div>{called && <Text strong>{called}</Text>}{rest && rest !== called && <Text size={2} tone="mut">{rest.length > 200 ? `${rest.slice(0, 200).trimEnd()}…` : rest}</Text>}{files.length > 0 && <Text size={2} tone="mut">{filesSaid(files)}</Text>}</div>
    {files.length < what.files.length && <Banner>{files.length ? 'Some of the files aren’t on this device any more. Share them again if you want them all.' : 'The files aren’t on this device any more. Share them again.'}</Banner>}
    {none ? <Empty title="There’s nowhere for this to go">Adding files is for members of this InFlite.</Empty> : <Rows>
      {room && <Row lead={<Glyph name="file" />} title="Put it in your Library" detail="Choose who can see it, and a folder" onOpen={() => is('files')} />}
      {makes.map((k) => <Row key={k.kind} lead={<Glyph name={k.glyph} />} title={k.title} detail={k.detail} onOpen={() => is(k.kind)} />)}
      {chats && <Row lead={<Glyph name="chat" />} title="Send it in a chat" detail="Only who you send it to can read it" onOpen={() => is('chat')} />}
      {mails && <Row lead={<Glyph name="mail" />} title="Start a letter" detail="You say who it’s to" onOpen={() => { hand({ to: 'letter', files, subject: files.length || what.title || rest ? called : '', body: wordsOf(what) }); done(); go('/mail/new'); }} />}</Rows>}
    {files.length > 0 && !none && <Text size={2} tone="mut">{hiddenSaid(files, chats)}</Text>}
    <Text size={2} tone="mut">It’s only on this device until you choose. Shut this and InFlite lets go of it.</Text></Stack></Sheet>;
}
/** The files go up, and then they're with it. (It may wait for a connection: closed before then, they still go to the Library) */
async function goesWith(id: string, files: File[]) {
  const to = items.now(id), up = (await putUp(files, to && to.space !== 'me' ? { space: to.space } : {}, true)).flatMap((f) => f ? [f.id] : []), now = items.now(id); if (!up.length || !now) return;
  items.change(id, { links: [...new Set([...now.links, ...up])].slice(0, 200) }); say(up.length === 1 ? `The file’s with “${now.title}”` : `${up.length} files are with “${now.title}”`);
}
function InChat({ what, files, onSent, onClose }: { what: What; files: File[]; onSent: () => void; onClose: () => void }) {
  const { puts, said } = useRef(putsOf(files)).current, { words, short } = forChat(what), sent = useRef(new Set<string>()), nothing = !puts.length && !words;
  if (nothing) return <Sheet of="chats" title="Send it in a chat" onClose={onClose} footer={<Button onClick={onClose}>Choose something else</Button>}><Empty title="This can’t go in a chat">{said}</Empty></Sheet>;
  // (one chat after another, as with anything sent from InFlite: pressed again, it goes to no one twice)
  return <ChatPick title="Send it in a chat" begin={words} about={<Stack gap={2}>{puts.length > 0 && <Text size={2} tone="mut">{filesSaid(puts.map((p) => ({ name: p.name ?? 'File', size: p.file.size })))}</Text>}{(said || short) && <Banner>{[said, short && 'There were more words than a chat takes, so the end of them isn’t here.'].filter(Boolean).join(' ')}</Banner>}</Stack>} onClose={onClose}
    onSend={async (to, t) => { for (const id of to) if (!sent.current.has(id)) { await chat.say(id, { t, ...(puts.length ? { files: puts } : {}) }); sent.current.add(id); } onSent(); }} />;
}

let open = false;
/** Asks, if there's something of theirs here to ask about, and otherwise says what became of it. Whatever's somebody else's, or a day old, goes. */
export async function ask(account: string): Promise<void> {
  const came = at.peek().list.query.share as Came | undefined, what = open ? null : await whatsHere().catch(() => null);
  // (said once: opened again, the address is only Day's)
  if (came) { const { path } = at.peek(); if (path.startsWith('/?')) go('/', { replace: true }); }
  if (open || me.peek()?.account !== account) return; if (!what || what.who !== account || isOver(what, Date.now())) { await letGo().catch(() => {}); if (came && Object.hasOwn(GONE, came)) say(GONE[came]); return; }
  open = true; const files = await filesOf(what).catch(() => []); asks.value = <Shared key={what.at} what={what} files={files} onDone={() => { open = false; asks.value = null; void letGo(what.at).catch(() => {}); }} />;
}
