// Asking once, before something that can't be put back or that somebody else will notice. It stays until it's done, and says what went wrong.
import type { ComponentChildren } from 'preact';
import { chatDays } from '@inflite/client'; import { Button, Sheet, Text, say } from '@inflite/ui';
import { end, leave } from '../../chat/index.ts';
import { me, online } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import type { TalkRow } from '../../parts/talk.ts';
import { first } from './words.ts';

/** `keep` is what not doing it is called. `here`: it's done on this device first, so it needs no connection. */
export function Sure({ title, yes, keep, here, children, onYes, onDone, onClose }: { title: string; yes: string; keep: string; here?: boolean; children: ComponentChildren; onYes(): Promise<unknown>; onDone?(): void; onClose(): void }) {
  const does = useDoing(), go = async () => { if ((await does.run(onYes)).ok) { onClose(); onDone?.(); } };
  return <Sheet title={title} onClose={onClose} footer={<><Trouble of={does.error} />{!here && <NeedsConnection />}<Button onClick={onClose}>{keep}</Button><Button kind="bad" disabled={!!does.busy || !here && !online.value} onClick={() => { void go(); }}>{yes}</Button></>}><Text>{children}</Text></Sheet>;
}
/** Leaving a group, or ending a chat with someone, from the list and from the chat's own page. */
export function Leaving({ chat: c, onDone, onClose }: { chat: Pick<TalkRow, 'id' | 'kind' | 'name' | 'runs' | 'people'>; onDone?(): void; onClose(): void }) {
  const them = first(c.name); if (c.kind === 'group') return <Sure title={`Leave ${c.name}?`} yes="Leave" keep="Stay" onYes={() => leave(c.id)} onDone={() => { onDone?.(); say(`You’ve left ${c.name}`); }} onClose={onClose}>{`You won’t get what’s said after this, and everyone in it will see you’ve gone. You can read what you had until it’s ${chatDays} days old.${c.runs && c.runs === me.value?.account && c.people?.length ? ' Someone else will run it.' : ''}`}</Sure>;
  return <Sure title={`End your chat with ${them}?`} yes="End this chat" keep="Keep chatting" onYes={() => end(c.id)} onDone={() => { onDone?.(); say(`Your chat with ${them} has ended`); }} onClose={onClose}>{`${them} isn’t told. You can both read what was said until it’s ${chatDays} days old. To chat again, one of you has to ask and the other say yes.`}</Sure>;
}
