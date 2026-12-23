// "Send in a chat", from the menu of anything in InFlite. Fetched when it's pressed: which chats is the same choice as forwarding (../screens/chat/pick.tsx).
import { useRef, useState } from 'preact/hooks';
import { Empty, Glyph, Row, Rows, Sheet, Waiting } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { CallFailed } from '../data.ts';
import * as chat from '../chat/index.ts';
import { ChatPick } from '../screens/chat/pick.tsx';
import { bytesOf } from './kept-files.ts';
import { useNow } from './now.ts';
import { putKind, shutOut, tooMuch, waysFor, type Way } from './send-chat.ts';
import { useSpaces } from './where.tsx';
import { count } from './words.ts';

export function SendChat({ item, on, onClose }: { item: Item; on?: string; onClose: () => void }) {
  const { spaces, ready } = useSpaces(), { zone, now } = useNow(), ways = waysFor(item, spaces, { zone, now }, on), [is, choose] = useState<Way['is'] | null>(null), known = ready || item.space === 'me',
    // (looked up each time it's drawn, so that it's what the thing says now; and there's no telling that there's only one way until the spaces are known)
    way = is ? ways.find((w) => w.is === is) : known && ways.length === 1 ? ways[0] : undefined, space = spaces.find((s) => s.id === item.space)?.name ?? 'its space', name = item.title || 'Untitled', no = way && tooMuch(item, way), gone = useRef(new Set<string>()), put = useRef(`put_${crypto.randomUUID()}`);
  if (!known && !ways.length) return <Sheet title="Send in a chat" onClose={onClose}><Waiting label="Looking at how it can go" /></Sheet>;
  if (!ways.length || no) return <Sheet title="Send in a chat" onClose={onClose}><Empty title="This can’t go in a chat">{no ?? 'Put it in a space you share instead.'}</Empty></Sheet>;
  if (!way) return <Sheet title={`Send “${name}” in a chat`} onClose={onClose}><Rows>{ways.map((w) => w.is === 'link' ? <Row key="link" wrap lead={<Glyph name="link" />} title="Send a link to it" detail={`For people who are in ${space} too. They open the one that’s there.`} onOpen={() => choose(w.is)} />
    : <Row key="copy" wrap lead={<Glyph name={w.is === 'file' ? 'file' : 'note'} />} title="Send a copy" detail={w.is === 'file' && item.type === 'document' && putKind(item.data.mime) === 'photo' ? 'A smaller picture, without where it was taken.' : 'What’s done to it afterwards doesn’t come back.'} onOpen={() => choose(w.is)} />)}</Rows></Sheet>;
  return <ChatPick title={`Send “${name}”`} onClose={onClose} onSend={async (to, words) => {
    if (way.is === 'link') { const bad = shutOut((chat.chats.peek() ?? []).filter((c) => to.includes(c.id)), item.space, spaces); if (bad) throw new CallFailed('cannot', bad); }
    const file = way.is === 'file' && item.type === 'document' ? await bytesOf(item) : null;
    // (the file has an id of its own each time this is opened: Chat takes the same id in the same chat to be the same file)
    // (one after another: if this device can't keep one of them, those before it have gone, it says which hasn't, and pressing it again sends to no one twice)
    const all = chat.chats.peek() ?? [], left = to.filter((id) => !gone.current.has(id)); for (const id of left) try { await chat.say(id, { t: words, ...(way.card ? { card: way.card } : {}), ...(file ? { files: [{ id: put.current, file, kind: putKind(file.type), name: file.name }] } : {}) }); gone.current.add(id); }
    catch (e) { if (!gone.current.size || !(e instanceof CallFailed)) throw e; throw new CallFailed(e.code, `It went to ${count(gone.current.size, 'chat')}, and not to ${all.find((c) => c.id === id)?.name ?? 'the next'}. ${e.message}`); }
  }} />;
}
