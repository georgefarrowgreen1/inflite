// Choosing who something goes to: a message that's being forwarded, or anything sent to a chat from elsewhere in InFlite.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Empty, Field, Label, Rows, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import { chats, standing, type Chat } from '../../chat/index.ts';
import { chatsShut } from '../../chat.ts';
import { failed, online } from '../../data.ts';
import { ChatsAway } from '../../parts/chats.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { TickRow } from '../../parts/pick.tsx';
import { count, listOf } from '../../parts/words.ts';

const FEW = 6, MOST = 5, plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const has = (c: Chat, q: string) => plain([c.name, ...c.people.flatMap((p) => [p.name, p.handle ?? ''])].join(' ')).includes(plain(q.replace(/^@/, '')));
const detailOf = (c: Chat) => c.kind === 'group' ? c.people.length ? listOf([...c.people.slice(0, 4).map((p) => p.name.split(' ')[0]!), ...(c.people.length > 4 ? [count(c.people.length - 4, 'other')] : [])]) : 'Nobody else is in it yet' : c.people[0]?.handle ? `@${c.people[0].handle}` : undefined;
/** `onSend` does it, and says nothing itself: what it throws is said here, with everything still as it was, and when it's done this shuts and says so. */
export function ChatPick({ title, about, begin = '', onSend, onClose }: { title: string; /** what's going, over the chats */ about?: ComponentChildren; /** words to begin with */ begin?: string; onSend(chats: string[], words: string): Promise<void>; onClose(): void }) {
  const [q, find] = useState(''), [chosen, choose] = useState<string[]>([]), [words, write] = useState(begin), [full, isFull] = useState(false), [all, showAll] = useState(false), doing = useDoing(), here = useRef(true); useEffect(() => () => { here.current = false; }, []);
  // (nothing can be said in one that's over)
  const shut = chatsShut(), open = shut ? [] : chats.value?.filter((c) => !c.over), on = chosen.filter((id) => open?.some((c) => c.id === id)), asked = q.trim(), found = open?.filter((c) => !asked || has(c, asked)) ?? [], few = asked || all ? found.slice(0, 50) : found.filter((c, i) => i < FEW || on.includes(c.id));
  const put = (id: string, yes: boolean) => { if (yes && on.length >= MOST) { isFull(true); return; } isFull(false); choose(yes ? [...on, id] : on.filter((x) => x !== id)); };
  const send = async () => {
    const to = listOf(on.map((id) => { const c = open!.find((x) => x.id === id)!; return c.kind === 'group' ? c.name : c.name.split(' ')[0]!; })); let bad = '';
    const r = await doing.run(() => onSend(on, words.trim()).catch((e: unknown) => { bad = failed(e).message; throw e; }));
    // (they may have shut it while it was working, and what came of it is said all the same)
    if (r.ok) { say(online.peek() ? `On its way to ${to}` : `It’ll go to ${to} when you’re back online`); if (here.current) onClose(); } else if (bad && !here.current) say(bad);
  };
  return <Sheet shape="p" title={title} onClose={onClose} footer={on.length > 0 || doing.error ? <><Trouble of={doing.error} /><Button kind="go" disabled={!on.length || !!doing.busy} onClick={() => { void send(); }}>{doing.busy ? 'Sending it' : on.length > 1 ? `Send to ${on.length} chats` : 'Send'}</Button></> : undefined}><Stack>{about}
    {!open ? standing.value === 'opening' || standing.value === 'ready' ? <Waiting label="Opening your chats" /> : <ChatsAway whole /> : !open.length ? shut ? <Empty title="Chats are locked">Open them first, in People.</Empty> : <Empty title="There’s nobody to send it to yet">Once you’re chatting with someone, they’ll be here. You can ask them in People.</Empty> : <>
      {open.length > FEW && <Field label="Find a chat" type="search" value={q} onInput={find} placeholder="A name or a group" />}
      {few.length > 0 ? <div><Label>{asked ? 'Found' : open.length > 1 ? 'Newest first' : 'Your chat'}</Label><Rows>{few.map((c) => <TickRow key={c.id} label={c.name} detail={detailOf(c)} on={on.includes(c.id)} onChange={(yes) => put(c.id, yes)} />)}</Rows></div> : <Text size={2} tone="mut" live>None of your chats has that name.</Text>}
      {!asked && !all && found.length > few.length && <Button onClick={() => showAll(true)}>Show the rest</Button>}
      {(asked || all) && found.length > few.length && <Text size={2} tone="mut">There are more than these. Find one by its name.</Text>}
      <Text size={2} tone="mut" live>{full ? `Up to ${MOST} at once. Take one out to choose another, or send it again after.` : on.length > 1 ? `${on.length} chosen, and each gets its own.` : ''}</Text>
      <Field label="Add a line" value={words} onInput={write} rows={2} maxLength={8000} hint="If you’d like to. It goes with it." /></>}
  </Stack></Sheet>;
}
