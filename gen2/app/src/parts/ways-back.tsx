// The ways back in for someone who loses their device: a recovery key, someone they trust, and another device. Used when
// joining and in settings.
import { useEffect, useState } from 'preact/hooks';
import { Button, CopyBox, Label, Loud, Person, Rows, Stack, Steps, Text, Waiting } from '@inflite/ui';
import { load, me, refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { faceOf } from './faces.ts';
import { TickRow } from './pick.tsx';
import { NeedsConnection } from './state.tsx';
import { setUnwritten } from './unwritten.ts';
import { useSpaces } from './where.tsx';
import { knownAccounts, type Known, type Way } from './getting-in.ts';
import { useNow } from './now.ts';

const session = () => load(() => import('../session.ts'));
const again = () => refresh((n) => n === 'access.list' || n === 'me.get' || n === 'keys.get');

/** A code that's shown once. It isn't gone from until they say it's been written down. */
export function WriteDown({ code, onDone, busy, done = 'Continue' }: { code: string; onDone: () => void; busy?: boolean; done?: string }) {
  const [kept, set] = useState(false);
  return <Stack><CopyBox label="Your recovery key" value={code} large secret hint="Write it on paper, or put it in a password manager. InFlite can’t show it again, or find it for you." />
    <Rows><TickRow label="I’ve kept it somewhere safe" on={kept} onChange={set} /></Rows>
    <Button kind="go" wide disabled={!kept || busy} onClick={onDone}>{done}</Button></Stack>;
}
/** Makes a recovery key, shows it, and puts it to use once it's been kept. The one before it works until then. */
export function MakeRecovery({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [made, set] = useState<{ code: string; save(): Promise<void> } | null>(null), doing = useDoing(), had = me.value?.has.recovery;
  const make = async () => { const r = await doing.run(async () => { const s = await session(); await s.openKey(); return s.newRecovery(); }); if (r.ok) set(r.got); };
  const save = async () => { if ((await doing.run(() => made!.save())).ok) { void setUnwritten(); void again(); onDone(); } };
  if (made) return <Stack><Trouble of={doing.error} /><WriteDown code={made.code} busy={!!doing.busy} onDone={() => { void save(); }} done="Use this key" /><Button wide onClick={onBack}>Leave it</Button></Stack>;
  return <Stack><Text tone="mut">{`A recovery key is a line of letters and numbers that opens everything if you’ve lost your devices. Anyone who has it can get in, so keep it as you would a passport.${had ? ' A new one takes the place of the one you have.' : ''}`}</Text><Trouble of={doing.error} /><NeedsConnection>Making a recovery key needs a connection.</NeedsConnection>
    <Button kind="go" wide disabled={!!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Making it' : had ? 'Make a new key' : 'Make a recovery key'}</Button><Button wide onClick={onBack}>Back</Button></Stack>;
}
/** Everyone this person could choose (knownAccounts), once they're known. */
export function useAccounts(): Known[] | undefined {
  const { spaces, ready } = useSpaces(), known = useRoute('people.list', {}, { fresh: 60e3 }), { zone, today } = useNow();
  return ready && (!known.waiting || known.data) ? knownAccounts(spaces, known.data?.people ?? [], me.value?.account ?? '', zone, today) : undefined;
}
/** Which of two people of one name someone who's trusted is. Nothing when there's only one. */
export function useWhich(): (w: Pick<Way, 'account'>) => string { const all = useAccounts(); return (w) => { const p = w.account && all?.find((x) => x.id === w.account); return p && p.alike ? `${p.detail}. ` : ''; }; }
/** Chooses someone who can let them back in, by reading two words to each other. What they're locked in with is checked to be that person's
 *  first: by Chat, when it's known them all along, and otherwise by the two of them. (When someone else has the same name, always by the two of them.) */
export function ChooseTrusted({ not = [], onDone, onBack }: { /** who's been chosen already */ not?: string[]; onDone: (name: string) => void; onBack: () => void }) {
  const all = useAccounts()?.filter((p) => !not.includes(p.id)), [who, set] = useState(''), [check, compare] = useState<{ name: string; box: string; kem?: string; words: string } | null>(null), [differ, differs] = useState(false), doing = useDoing(), one = all?.find((p) => p.id === who), name = one?.name;
  const chosen = () => { void again(); onDone(name ?? check!.name); }, trust = async (theirs: { box: string; kem?: string }) => { if ((await doing.run(async () => (await session()).trust(who, theirs))).ok) chosen(); };
  const choose = async () => { const r = await doing.run(async () => { const s = await session(); await s.openKey(); const k = await s.keyOf(who); if (!k.known || one?.alike) return k; await s.trust(who, k); return null; }); if (r.ok) { if (r.got) { differs(false); compare(r.got); } else chosen(); } };
  if (check) { const first = check.name.split(' ')[0]!; return <Stack><Text tone="mut">{`Make sure it’s ${first} you’re choosing. Call or see ${first}, and ask them to open Settings, then Ways back in. Six words are at the end, under “Your key”.`}</Text><Loud label={`${first} should see`}>{check.words}</Loud>
    {differ && <Text live tone="bad">{`Then don’t choose ${first} yet. Ask them to look again in a minute. If the words still differ, tell whoever runs InFlite.`}</Text>}<Trouble of={doing.error} />
    <Button kind="go" wide disabled={!!doing.busy} onClick={() => { void trust(check); }}>{doing.busy ? 'Choosing' : 'They’re the same'}</Button><Button wide disabled={!!doing.busy} onClick={() => differs(true)}>They’re different</Button><Button wide disabled={!!doing.busy} onClick={() => compare(null)}>Back</Button></Stack>; }
  return <Stack><Text tone="mut">If you’re locked out, they can let you back in after you’ve read them two words. Choose someone you’d trust with your account: if they wanted to, they could get into it. You’d be told, and if you’ve been using InFlite you’d have a day to stop it. They’re told you chose them.</Text>
    {all === undefined ? <Waiting lines={2} label="Finding people you know" /> : !all.length ? <Text>There’s no one to choose yet. Once you share a space with someone, you can choose them in Settings.</Text> : <><Label>Who do you trust?</Label><Rows>{all.map((p) => <Person key={p.id} id={p.id} name={p.name} src={faceOf(p.id)} detail={p.detail} on={p.id === who} onOpen={() => set(p.id)} end={p.id === who ? 'Chosen' : undefined} />)}</Rows></>}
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
