// The key someone had before they started with a new one, or before somebody else did it as them. It's kept for thirty days, and until then it's said on
// Day once, and in Settings under Ways back in. What opens it, and what comes of each answer, is ../session.ts's.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Field, Sheet, Stack, Stage, Text, Waiting, say } from '@inflite/ui';
import { CallFailed, failed, me, online, refresh, useRoute } from '../data.ts';
import * as session from '../session.ts';
import { earlierDays, openedBy, toOpen } from './coming-back.ts';
import { Trouble, useDoing } from './doing.tsx';
import { kindOfWay } from './getting-in.ts';
import { keyBox } from './key-box.ts';
import { useNow } from './now.ts';
import { WriteDown } from './ways-back.tsx';
import { listOf } from './words.ts';

const again = () => refresh((n) => n === 'access.list' || n === 'me.get' || n.startsWith('keys.'));
type Kept = session.EarlierKey;

/** Whether there's one that can be opened, and by when. The iPhone app's own page says it too (../native/signing.tsx). */
export function useEarlier() {
  const has = !!me.value?.has.earlier, { data } = useRoute('keys.earlier', has ? {} : null, { keep: false }), { now, zone } = useNow(), [mine, know] = useState(false), can = toOpen(data), e = can ?? data?.earlier, until = e?.until;
  // (or this device may have it open, whatever else does)
  useEffect(() => { if (!e || can) return; let on = true; void session.earlierKey().then((k) => { if (on) know(!!k?.open); }, () => {}); return () => { on = false; }; }, [e?.epoch, !!can]);
  return { is: has && !!e && (!!can || mine), days: until ? earlierDays(until, now, zone) : undefined };
}
/** The steps, on a sheet. */
export const EarlierSheet = ({ onClose }: { onClose: () => void }) => <Sheet of="" title="Your earlier key" onClose={onClose}><EarlierSteps onClose={onClose} onDone={() => { onClose(); say('Everything your earlier key opens is open again'); }} /></Sheet>;
/** For Ways back in: nothing at all unless there's one. `quiet`: something else there is what to press now. */
export function EarlierKey({ quiet }: { quiet?: boolean }) {
  const { is, days } = useEarlier(), [open, set] = useState(false); if (!open && !is) return null; const has = is;
  return <>{has && days && <Card title={`Your earlier key is still here, until ${days.until}`} actions={<Button kind={quiet ? undefined : 'go'} disabled={!online.value} onClick={() => set(true)}>Use it</Button>}>{`It opens what was sealed before there was a new one, on ${days.began}.`}</Card>}
    {open && <EarlierSheet onClose={() => set(false)} />}</>;
}
/** Opened here, then asked whose doing it was, and what that means. `onDone`: it was theirs, and it's beside the one they have. `onEnd`: whether it's
 *  come to its last words, which have a Done of their own, so whatever else would leave it isn't wanted. */
export function EarlierSteps({ onClose, onDone, onEnd }: { onClose: () => void; onDone: () => void; onEnd?: (yes: boolean) => void }) {
  const [key, know] = useState<Kept | null | undefined>(undefined), [bad, fail] = useState<CallFailed | null>(null), [tries, look] = useState(0), [at, step] = useState<'which' | 'someone' | 'over'>('which'), [code, type] = useState(''), [made, make] = useState<{ code: string; save(): Promise<void> } | null>(null), doing = useDoing(), { now, zone } = useNow(), { data } = useRoute('access.list', {}, { keep: false }), { data: all } = useRoute('keys.earlier', {}, { keep: false }), [was, set] = useState<string[]>([]);
  useEffect(() => { let on = true; fail(null); void session.earlierKey().then((k) => { if (on) know(k); }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [tries]);
  const ended = at === 'over' || key === null; useEffect(() => { onEnd?.(ended); }, [ended]);
  const drawn = () => {
    if (at === 'over') return <Stack><Text live strong>Your account key is replaced.</Text><Text>Everything but this device is signed out. Your sealed notes take the new key from here.</Text><Text>{was.length ? `${listOf(was)} can’t help you back in with your new key. Choose them again.` : 'Choose someone you trust, so that you have another way back in.'}</Text><Button kind="go" wide onClick={onClose}>Done</Button></Stack>;
    if (key === undefined) return bad ? <Stack><Trouble of={bad} /><Button wide onClick={() => look(tries + 1)}>Try again</Button></Stack> : <Waiting lines={2} />;
    if (!key) return <Stack><Text>It isn’t here any more. It was kept for 30 days, or it’s been used already.</Text><Button kind="go" wide onClick={onClose}>Done</Button></Stack>;
    // (there may be more than one, and what's typed or touched is tried on them all)
    const byCode = key.recovery || openedBy(all, 'recovery'), byKey = key.passkey || openedBy(all, 'passkey');
    const open = (by?: string) => void doing.run(async () => { const did = await session.openEarlier(by).catch((e: unknown) => { const f = failed(e); throw by && f.code === 'cannot' ? new CallFailed('cannot', f.message, { field: 'code' }) : e; }); if (!did) throw new CallFailed('cannot', `That passkey can’t open it.${byCode ? ' Use the recovery key you had then.' : ' Try one you had before, or a device you used then.'}`); know(await session.earlierKey()); }, by ? 'code' : 'passkey');
    if (!key.open) return <Stack><Text tone="mut">Open it with something you had before the new one: a passkey, or the recovery key you wrote down then. A device you used then opens it by itself.</Text>
      {byCode && <><Field label="Your earlier recovery key" value={code} onInput={type} {...keyBox} error={doing.error?.field === 'code' ? doing.error.message : undefined} /><Button kind="go" wide disabled={!code.trim() || !!doing.busy} onClick={() => open(code.trim())}>{doing.busy === 'code' ? 'Opening it' : 'Open it'}</Button></>}
      {byKey && <Button kind={byCode ? undefined : 'go'} wide disabled={!!doing.busy} onClick={() => open()}>{doing.busy === 'passkey' ? 'Waiting for your passkey' : 'Use a passkey'}</Button>}
      {!byCode && !byKey && <Text>Nothing on this device opens it. Open InFlite on a device you used then, and go to Settings, then Ways back in.</Text>}<Trouble of={doing.error} but={['code']} /></Stack>;
    // (someone back in with only what they had before has just that one open: the one they have now has to be open here too)
    const mine = () => void doing.run(async () => { await session.joinEarlier().catch(async (e: unknown) => { if (failed(e).field !== 'key') throw e; if (!await session.openKey()) throw new CallFailed('cannot', 'That passkey can’t open the key you have now. On a device that has it open, go to Settings, then Ways back in, and use your earlier key there.'); await session.joinEarlier(); }); await again(); onDone(); }, 'mine');
    const over = () => void doing.run(async () => { make(await session.overEarlier()); }), save = () => void doing.run(async () => { const all = data?.access.filter((w) => kindOfWay(w) === 'trusted').map((w) => w.name) ?? []; await made!.save(); set(all); make(null); step('over'); await again(); });
    if (made) return <Stack><Text>This is your new recovery key. Nothing has changed until you press the button.</Text><WriteDown code={made.code} busy={!!doing.busy} done={doing.busy ? 'Replacing your key' : 'Replace my key'} onDone={save} /><Trouble of={doing.error} /><Button wide disabled={!!doing.busy} onClick={() => { make(null); doing.clear(); }}>Back</Button></Stack>;
    if (at === 'someone') return <Stack><Text>Then someone else did. This makes you a new key from your earlier one, and signs out everything but this device.</Text><Trouble of={doing.error} /><Button kind="go" wide disabled={!!doing.busy} onClick={over}>{doing.busy ? 'Getting ready' : 'Do that'}</Button><Button wide disabled={!!doing.busy} onClick={() => { doing.clear(); step('which'); }}>Back</Button></Stack>;
    return <Stack><Text strong>{`Did you start with a new key on ${earlierDays(key.until, now, zone).began}?`}</Text><Text tone="mut">If you did, what your earlier key opens is opened again, and you keep the one you have. If you didn’t, someone else has been in your account.</Text><Trouble of={doing.error} />
      <Button kind="go" wide disabled={!!doing.busy} onClick={mine}>{doing.busy === 'mine' ? 'Opening it again' : 'Yes, it was me'}</Button><Button wide disabled={!!doing.busy} onClick={() => { doing.clear(); step('someone'); }}>No</Button></Stack>;
  };
  return <Stage at={at === 'over' ? at : key === undefined ? '' : !key ? 'gone' : !key.open ? 'shut' : made ? 'made' : at}>{drawn()}</Stage>;
}
