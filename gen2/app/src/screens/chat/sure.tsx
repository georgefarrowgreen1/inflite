// Asking once, before something that can't be put back or that somebody else will notice. It stays until it's done, and says what went wrong.
import type { ComponentChildren } from 'preact';
import { Button, Sheet, Text } from '@inflite/ui';
import { online } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { NeedsConnection } from '../../parts/state.tsx';

/** `keep` is what not doing it is called. `here`: it's done on this device first, so it needs no connection. */
export function Sure({ title, yes, keep, here, children, onYes, onDone, onClose }: { title: string; yes: string; keep: string; here?: boolean; children: ComponentChildren; onYes(): Promise<unknown>; onDone?(): void; onClose(): void }) {
  const does = useDoing(), go = async () => { if ((await does.run(onYes)).ok) { onClose(); onDone?.(); } };
  return <Sheet title={title} onClose={onClose} footer={<><Trouble of={does.error} />{!here && <NeedsConnection />}<Button onClick={onClose}>{keep}</Button><Button kind="bad" disabled={!!does.busy || !here && !online.value} onClick={() => { void go(); }}>{yes}</Button></>}><Text>{children}</Text></Sheet>;
}
