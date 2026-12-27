// A conversation beside the list, before anyone's opened it: what was said last, as words. Opening a chat is what tells the others it's
// been read, so this never does: it never calls read() or here(). Nor does it take the cursor, or listen for a key.
import { Avatar, Button, ChatHead, ChatPane, DayMark, Empty, Line as Side, NewLine, TalkGroup, TalkMsg, Text, Waiting } from '@inflite/ui';
import { chatDays } from '@inflite/client';
import { chats, mine, useTalk, type Line } from '../../chat/index.ts';
import { useNow } from '../../parts/now.ts';
import { chatHref, markOf } from '../../parts/talk.ts';
import { timeAt } from '../../parts/words.ts';
import type { ScreenProps } from '../../router.ts';
import { Top, useHue } from './who.tsx';
import { first, happenedSaid, isOut, lineSaid, newOf, pieces } from './words.ts';

/** How many of the last are shown. */
const FEW = 8;
export default function Shown({ params }: ScreenProps) {
  const id = params.id!, chat = chats.value?.find((c) => c.id === id), { lines, chat: known, who } = useTalk(id), clock = useNow(), me = mine.value?.account, hue = useHue(); if (!chat) return <Waiting lines={2} label="Opening your chat" />;
  const group = chat.kind === 'group', them = chat.people[0], last = lines.slice(-FEW), said = (l: Line) => lineSaid(l, me);
  return <ChatPane head={<ChatHead id={group ? id : them ? hue(them.account) : id} name={chat.name} src={chat.avatar ?? undefined} group={group} detail={<Top chat={chat} typing={chat.typing} who={who} />} />} bar={<Side>{chat.unread > FEW && <Text size={2} tone="mut">{`The newest of ${chat.unread}`}</Text>}<Button href={chatHref(id, group)} glyph="chat">{chat.unread && !chat.over ? 'Read and answer' : 'Open the chat'}</Button></Side>}>
    {known === undefined || last.some((l) => l.not === 'opening') ? <Waiting lines={3} label="Opening your chat" /> : !last.length ? <Empty title={chat.fresh ? 'Nothing’s been said yet' : `Nothing’s been said in the last ${chatDays} days`}>{chat.fresh ? undefined : `Messages go ${chatDays} days after they’re sent.`}</Empty> : pieces(last, clock.zone, newOf(lines, chat.unread)).map((p) => {
      if (p.is === 'day') return <DayMark key={p.key}>{markOf(p.day, clock)}</DayMark>; if (p.is === 'new') return <NewLine key="new" />; if (p.is === 'note') return <DayMark key={p.key}>{happenedSaid(p.of, me)}</DayMark>; const a = p.lines[0]!;
      return <TalkGroup key={p.key} mine={a.mine} who={a.mine ? undefined : group ? a.name : first(a.name)} avatar={group && !a.mine ? <Avatar id={hue(a.by)} name={a.name} src={a.avatar ?? undefined} size="small" /> : undefined} time={isOut(p.lines.at(-1)!) ? undefined : timeAt(clock.zone, p.at)}>{p.lines.map((l) => <TalkMsg key={l.id} id={l.id} quiet={!l.body?.t}>{l.body?.t ?? said(l)}</TalkMsg>)}</TalkGroup>;
    })}</ChatPane>;
}
