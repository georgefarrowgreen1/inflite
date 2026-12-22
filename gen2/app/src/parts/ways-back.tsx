// The ways back in for someone who loses their device: a recovery key, someone they trust, and another device. Used when
// joining and in settings.
import { useEffect, useState } from 'preact/hooks';
import { Button, CopyBox, Label, Person, Rows, Stack, Steps, Text, Waiting } from '@inflite/ui';
import { me, refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { TickRow } from './pick.tsx';
import { NeedsConnection } from './state.tsx';
import { useSpaces } from './where.tsx';

const session = () => import('../session.ts');
const again = () => refresh((n) => n === 'access.list' || n === 'me.get' || n === 'keys.get');

/** A code that's shown once. It isn't gone from until they say it's been written down. */
export function WriteDown({ code, onDone, busy, done = 'Continue' }: { code: string; onDone: () => void; busy?: boolean; done?: string }) {
  const [kept, set] = useState(false);
  return <Stack><CopyBox label="Your recovery key" value={code} large hint="Write it on paper, or put it in a password manager. InFlite can’t show it again, or find it for you." />
    <Rows><TickRow label="I’ve kept it somewhere safe" on={kept} onChange={set} /></Rows>
    <Button kind="go" wide disabled={!kept || busy} onClick={onDone}>{done}</Button></Stack>;
}
/** Makes a recovery key, shows it, and puts it to use once it's been kept. The one before it works until then. */
export function MakeRecovery({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [made, set] = useState<{ code: string; save(): Promise<void> } | null>(null), doing = useDoing(), had = me.value?.has.recovery;
  const make = async () => { const r = await doing.run(async () => { const s = await session(); await s.openKey(); return s.newRecovery(); }); if (r.ok) set(r.got); };
  const save = async () => { if ((await doing.run(() => made!.save())).ok) { void again(); onDone(); } };
  if (made) return <Stack><Trouble of={doing.error} /><WriteDown code={made.code} busy={!!doing.busy} onDone={() => { void save(); }} done="Use this key" /><Button wide onClick={onBack}>Leave it</Button></Stack>;
  return <Stack><Text tone="mut">{`A recovery key is a line of letters and numbers that opens everything if you’ve lost your devices. Anyone who has it can get in, so keep it as you would a passport.${had ? ' A new one takes the place of the one you have.' : ''}`}</Text><Trouble of={doing.error} /><NeedsConnection>Making a recovery key needs a connection.</NeedsConnection>
    <Button kind="go" wide disabled={!!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Making it' : had ? 'Make a new key' : 'Make a recovery key'}</Button><Button wide onClick={onBack}>Back</Button></Stack>;
}
/** Everyone this person shares a space with or knows who has an account here, once each. */
export function useAccounts(): { id: string; name: string }[] | undefined {
  const { spaces, ready } = useSpaces(), known = useRoute('people.list', {}, { fresh: 60e3 }), mine = me.value?.account, all = new Map<string, string>(); if (!ready || (known.waiting && !known.data)) return undefined;
  for (const s of spaces) for (const m of s.members) all.set(m.account, m.name); for (const p of known.data?.people ?? []) if (p.account && !all.has(p.account)) all.set(p.account, p.name);
  all.delete(mine ?? ''); return [...all].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
}
/** Chooses someone who can let them back in, by reading two words to each other. */
export function ChooseTrusted({ not = [], onDone, onBack }: { /** who's been chosen already */ not?: string[]; onDone: (name: string) => void; onBack: () => void }) {
  const all = useAccounts()?.filter((p) => !not.includes(p.id)), [who, set] = useState(''), doing = useDoing(), name = all?.find((p) => p.id === who)?.name;
  const choose = async () => { if ((await doing.run(async () => { const s = await session(); await s.openKey(); await s.trust(who); })).ok) { void again(); onDone(name!); } };
  return <Stack><Text tone="mut">If you’re locked out, they can let you back in after you’ve read them two words. They can’t see anything of yours, and they’re told you chose them.</Text>
    {all === undefined ? <Waiting lines={2} label="Finding people you know" /> : !all.length ? <Text>There’s no one to choose yet. Once you share a space with someone, you can choose them in Settings.</Text> : <><Label>Who do you trust?</Label><Rows>{all.map((p) => <Person key={p.id} id={p.id} name={p.name} on={p.id === who} onOpen={() => set(p.id)} end={p.id === who ? 'Chosen' : undefined} />)}</Rows></>}
    <Trouble of={doing.error} /><NeedsConnection>Choosing someone needs a connection.</NeedsConnection>
    {!!all?.length && <Button kind="go" wide disabled={!who || !!doing.busy} onClick={() => { void choose(); }}>{doing.busy ? 'Asking' : name ? `Choose ${name}` : 'Choose'}</Button>}<Button wide onClick={onBack}>Back</Button></Stack>;
}
/** How to sign in somewhere else too, and says so when it's happened. */
export function AnotherDevice({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { data } = useRoute('access.list', {}, { keep: false, every: 4000 }), n = data?.access.filter((a) => a.kind === 'device').length, [from, set] = useState<number | null>(null), other = data?.access.filter((a) => a.kind === 'device' && !a.here).sort((a, b) => a.created < b.created ? 1 : -1)[0];
  useEffect(() => { if (n !== undefined) set((x) => x === null ? n : Math.min(x, n)); }, [n]); const came = from !== null && n !== undefined && n > from;
  return <Stack><Text tone="mut">Sign in on a phone or computer you’ll still have if you lose this one.</Text>
    <Steps>{[`Open ${location.host}.`, 'If your passkeys are shared between your devices, sign in with yours.', 'If they aren’t, choose “Use another device”, and point this one’s camera at the code.']}</Steps>
    <Text live tone={came ? 'good' : 'mut'}>{came ? `${other?.name ?? 'Another device'} is signed in. It can let you back in.` : n && n > 1 ? `You’re signed in on ${n} devices already.` : 'Waiting for it to sign in.'}</Text>
    {came || (n ?? 0) > 1 ? <Button kind="go" wide onClick={onDone}>Done</Button> : null}<Button wide onClick={onBack}>Back</Button></Stack>;
}
