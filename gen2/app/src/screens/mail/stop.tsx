// Asking a sender to stop: who's asked, exactly what goes to them, and what came of it. Nothing's asked until it's pressed.
import { useEffect, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Address, Button, Check, Facts, Out, Row, Rows, Sheet, Text, say } from '@inflite/ui';
import { call, failed, online, refresh, useRoute } from '../../data.ts';
import { plain } from '../../parts/mail.ts';
import { change, decide } from '../../parts/post.ts';
import { NeedsConnection } from '../../parts/state.tsx';

export type Stop = NonNullable<NonNullable<AnswerOf<'mail.thread'>['about']>['stop']>;
/** Their site wants the person to do it, whether it always did or has just said so. */
const theirs = (s: Stop) => s.way === 'page' && !!s.href;
/** How asking has gone, in a sentence. Nothing when nobody has been asked. */
export const stopSaid = (s: Stop): string => s.said ? plain(s.said) : s.state === 'asked' ? 'They’ve been asked. It can take a few days.' : s.state === 'done' ? 'Done: they’ve said yes.' : s.state === 'failed' ? theirs(s) ? 'Their site needs you to do it yourself.' : 'Asking them didn’t work.' : '';
/** They were asked, and have gone on writing all the same. */
export const stillWriting = (s: Stop) => (s.state === 'asked' || s.state === 'done') && !!s.said;

/** `stop`: as the conversation has it now, so that what becomes of it is seen here too. `came`: the address of yours it's asked from. */
export function StopSheet({ thread, address, name, stop: live, came, onClose }: { thread: string; address: string; name: string; stop: Stop; came?: string; onClose: () => void }) {
  const sent = useRoute('mail.list', { query: { box: 'inbox', person: address, limit: 100 } }, { fresh: 5000 }), ids = sent.data?.threads.map((t) => t.id) ?? [], more = !!sent.data?.next, [too, setToo] = useState(true), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), [got, setGot] = useState<Stop | null>(null), [filed, setFiled] = useState(false);
  // (what InFlite has now is newer than what it said when it was asked: their site answers later)
  useEffect(() => { setGot(null); }, [live.state, live.way, live.said]);
  const s = got ?? live, asking = s.state === 'can', site = plain(s.to), many = more ? '' : ` (${ids.length.toLocaleString('en-GB')})`, back = (all: string[]) => all.length ? () => change(all, { box: 'inbox' }) : undefined;
  const ask = async () => {
    setBusy(true); setWrong('');
    try { const r = await call('mail.unsubscribe', { params: { id: thread }, body: { message: s.message, archive: asking && too && ids.length > 0 } }); setGot(r.stop); if (r.stop.state !== 'failed') say('Asked them to stop', back(r.threads)); else if (r.threads.length) say('Archived what they’d sent', back(r.threads)); void refresh((_, x) => x === 'mail'); } catch (e) { setWrong(failed(e).message); } finally { setBusy(false); }
  };
  const go = theirs(s) && s.state !== 'asked' && s.state !== 'done' ? <Out href={s.href!}>{`Go to ${site}`}</Out> : null, spam = s.state === 'failed' && !go || stillWriting(s);
  return <Sheet title={asking && s.way === 'press' ? `Ask ${site} to stop?` : asking && s.way === 'mail' ? `Ask ${name} to stop?` : `Unsubscribe from ${name}`} onClose={onClose}
    footer={go ? <><Button onClick={onClose}>{filed ? 'Close' : 'Not now'}</Button>{go}</> : asking ? <><Button onClick={onClose}>Not now</Button><Button kind="go" disabled={busy || !online.value} onClick={() => { void ask(); }}>{busy ? 'Asking' : 'Unsubscribe'}</Button></> : spam ? <>{s.state === 'failed' ? <Button disabled={busy || !online.value} onClick={() => { void ask(); }}>{busy ? 'Asking' : 'Try again'}</Button> : <Button onClick={onClose}>Close</Button>}<Button onClick={() => { decide({ address, unwanted: true }, `Mail from ${name} goes to Spam from now on`); onClose(); }}>Send to Spam</Button></> : <Button onClick={onClose}>Close</Button>}>
    {!asking && <Text live>{stopSaid(s)}</Text>}
    {asking && (s.way === 'press' ? <Text>InFlite tells them once, and nothing else about you.</Text> : s.way === 'page' ? <Text>Their site has to do this. You’ll leave InFlite.</Text>
      : <><Text><Address>{`InFlite sends a message to ${site}${came ? ` from ${plain(came)}` : ''}. This is all of it:`}</Address></Text><Facts items={[['Subject', plain(s.subject ?? 'Unsubscribe')], ['Message', 'Please unsubscribe me.']]} /></>)}
    {ids.length > 0 && (go ? <Rows><Row wrap title={more ? `Archive the last ${ids.length} they’ve sent` : `Archive what they’ve already sent${many}`} end={<Button disabled={filed} label="Archive what they’ve already sent" onClick={() => { setFiled(true); change(ids, { box: 'archive' }); }}>{filed ? 'Archived' : 'Archive'}</Button>} /></Rows>
      : asking && <Rows><Row wrap lead={<Check label="Archive what they’ve already sent" on={too} onChange={setToo} />} title={`Archive what they’ve already sent${many}`} onOpen={() => setToo(!too)} /></Rows>)}
    {asking && s.way !== 'page' && <NeedsConnection />}{wrong && <Text tone="bad" live>{wrong}</Text>}</Sheet>;
}
/** Whether it's worth suggesting: most of their last few weren't opened, and there have been a few. */
export const worthAsking = (n: { of: number; read: number }) => n.of >= 4 && n.of - n.read >= Math.max(4, Math.ceil(n.of * 2 / 3));
/** "You haven’t opened their last 9." */
export const unopened = (n: { of: number; read: number }) => n.read ? `You’ve opened ${n.read} of their last ${n.of}.` : `You haven’t opened their last ${n.of}.`;
