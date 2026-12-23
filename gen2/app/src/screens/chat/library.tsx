// Files from their own Library, into a message. What goes is a copy, sealed for that chat: the one in the Library stays where it is, seen by nobody new.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import type { Put } from '../../chat/index.ts';
import { CallFailed, call, failed, items, online } from '../../data.ts';
import { bytesOf } from '../../parts/kept-files.ts';
import { FilePick } from '../../parts/pick.tsx';
import { count } from '../../parts/words.ts';
import { putsOf } from './photos.tsx';

const LARGEST = 25 * 1024 * 1024, gone = () => new CallFailed('cannot', 'That file isn’t in your Library any more.');
type One = { id: string; name: string; got?: File; bad?: string };
async function read(f: Brief | Item, signal: AbortSignal): Promise<File> {
  const item = 'data' in f ? f : (await items.all((i) => i.id === f.id))[0] ?? (await call('items.get', { params: { id: f.id } }).catch((e: unknown) => { throw failed(e).code === 'not_found' ? gone() : e; })).item;
  if (item?.type !== 'document' || item.data.kind !== 'file') throw gone();
  try { return await bytesOf(item as Parameters<typeof bytesOf>[0], signal); } catch (e) { throw failed(e).code === 'not_found' ? gone() : e; }
}
/** `room`: how many more the message takes. */
export function FromLibrary({ room, onDone, onClose }: { room: number; onDone(all: Put[]): void; onClose(): void }) {
  const [picked, pick] = useState<(Brief | Item)[] | null>(null), [all, set] = useState<One[]>([]), stop = useRef<AbortController>(undefined); useEffect(() => () => stop.current?.abort(), []);
  const give = (files: File[]) => { onDone(putsOf(files, { had: 10 - room }).puts); onClose(); };
  /** One at a time, so that a slow connection finishes some. Those there already aren't fetched again. */
  const start = async (files: (Brief | Item)[]) => {
    stop.current?.abort(); const mine = stop.current = new AbortController(); pick(files); let now = files.map((f): One => { const had = all.find((x) => x.id === f.id && x.got); return had ?? { id: f.id, name: f.title || 'File' }; }); set(now);
    for (const f of files) {
      if (now.find((x) => x.id === f.id)!.got) continue; let to: Partial<One>;
      try { const got = await read(f, mine.signal); to = got.size > LARGEST ? { bad: 'Too large for a message' } : got.size ? { got } : { bad: 'There’s nothing in it' }; } catch (e) { to = { bad: failed(e).message }; }
      if (mine.signal.aborted) return; now = now.map((x) => x.id === f.id ? { ...x, ...to } : x); set(now);
    }
    if (now.every((x) => x.got)) give(now.map((x) => x.got!));
  };
  const back = () => { stop.current?.abort(); pick(null); set([]); }, several = (files: (Brief | Item)[]) => { if (files.length > room) { pick(files); return; } void start(files); };
  if (!picked) return <FilePick own={false} reads most={LARGEST} several={several} onClose={onClose} />;
  if (picked.length > room) return <Sheet title="From your Library" onClose={onClose} footer={<><Button onClick={back}>Choose again</Button>{room > 0 && <Button kind="go" onClick={() => { void start(picked.slice(0, room)); }}>{`Add the first ${room === 1 ? 'one' : room}`}</Button>}</>}>
    <Text>{room > 0 ? `Up to 10 can go in one message, so there’s room for ${room} more, and you chose ${picked.length}.` : 'Up to 10 can go in one message, and there are 10 in it already.'}</Text></Sheet>;
  const done = all.every((x) => x.got || x.bad), good = all.filter((x) => x.got), bad = all.length - good.length;
  return <Sheet title="From your Library" onClose={onClose} footer={!done ? <Button onClick={back}>Stop</Button> : <><Button onClick={back}>Choose again</Button><Button onClick={() => { void start(picked); }}>Try again</Button>{good.length > 0 && <Button kind="go" onClick={() => give(good.map((x) => x.got!))}>{good.length > 1 ? `Add the other ${good.length}` : 'Add the other one'}</Button>}</>}><Stack>
    {!done ? <Text live>{all.length > 1 ? `Getting ${count(all.length, 'file')}.` : 'Getting it.'}</Text> : bad > 0 && <Banner tone="bad">{all.length === 1 ? all[0]!.bad : `${count(bad, 'file')} couldn’t be had.${online.value ? '' : ' You’re offline.'}`}</Banner>}
    <Rows>{all.map((x) => <Row wrap key={x.id} title={x.name} detail={all.length > 1 ? x.bad : undefined} end={x.got ? 'Ready' : x.bad ? undefined : 'Getting it'} />)}</Rows></Stack></Sheet>;
}
