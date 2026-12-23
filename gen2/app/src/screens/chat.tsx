// One conversation, with a person or a group. The shell shows this once chats live here, and chat-gen1.tsx until then. It's one of three, each in ./chat/:
// shown.tsx beside the list before anyone's opened it (`OnlyShown`), which never marks anything as read; about.tsx when `params.about` says so; and
// open.tsx. An address from the older InFlite has its id for the chat or the person, and is put right with go(…, { replace: true }).
import type { ComponentType } from 'preact';
import type { ScreenProps } from '../router.ts';

const Chat: ComponentType<ScreenProps> | null = null;
export default Chat;
