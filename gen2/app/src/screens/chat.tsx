// One conversation, with a person or a group. The shell shows this once chats live here, and chat-gen1.tsx until then. It's one of three, each in ./chat/:
// shown.tsx beside the list before anyone's opened it (`OnlyShown`), which never marks anything as read; about.tsx when `params.about` says so; and
// open.tsx. An address from the older InFlite has its id for the chat or the person, and is put right with go(…, { replace: true }).
import { useContext, useEffect } from 'preact/hooks';
import { Button, ChatHead, ChatPane, Empty, Waiting } from '@inflite/ui';
import { chats, standing, useTalk } from '../chat/index.ts';
import { ChatsAway } from '../parts/chats.tsx';
import { chatHref } from '../parts/talk.ts';
import { OnlyShown, go, type ScreenProps } from '../router.ts';
import About from './chat/about.tsx';
import Open from './chat/open.tsx';
import Shown from './chat/shown.tsx';

export default function Chat(p: ScreenProps) {
  const still = useContext(OnlyShown), all = chats.value, { id, kind, about } = p.params, c = all?.find((x) => x.id === id);
  if (!all) return standing.value === 'opening' || standing.value === 'ready' ? <Opening /> : <ChatPane head={<ChatHead id={id!} name="Chat" />}><ChatsAway whole /></ChatPane>;
  if (!c || (c.kind === 'group') !== (kind === 'group')) return <Elsewhere key={id} {...p} still={still} />;
  return still ? <Shown {...p} /> : about && About ? <About {...p} /> : <Open {...p} />;
}
const Opening = () => <Waiting lines={4} label="Opening your chat" />;
/** An address that isn't this chat's own: from the older InFlite, or of the other kind. Or there's no such chat, or not any more. */
function Elsewhere({ params: { id, kind, about }, query, still }: ScreenProps & { still: boolean }) {
  const { chat } = useTalk(id!), group = kind === 'group', to = chat && `${chatHref(chat.id, chat.kind === 'group')}${about ? '/about' : ''}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`;
  useEffect(() => { if (to && !still) go(to, { replace: true }); }, [to, still]); if (chat && still) return <Shown params={{ id: chat.id, kind: chat.kind }} query={{}} pane />; if (chat !== null) return <Opening />;
  return <ChatPane head={<ChatHead id={id!} name="Chat" />}><Empty title={group ? 'You’re not in this group' : 'You can’t chat with them now'} action={<Button href="/people">Go to People</Button>}>{group ? 'You left it, or it isn’t there any more.' : 'They’ve left InFlite, or one of you ended the chat. You can ask them again from People.'}</Empty></ChatPane>;
}
