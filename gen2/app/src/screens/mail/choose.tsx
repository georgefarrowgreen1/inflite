// The first time in Mail: choosing an address at InFlite's own domain, or connecting a mailbox they have. An address can't be
// changed once it's theirs, so whether it's free is said as it's typed, and it's asked again before it's taken.
import { useState } from 'preact/hooks';
import { Address, Button, Empty, Hidden, Line, AddressField, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { claimable, claimed } from '../../parts/mail.ts';
import { useSettled } from '../../parts/pick.tsx';
import { NeedsConnection } from '../../parts/state.tsx';

export function Choose({ domain, onDone }: { domain: string; onDone?: () => void }) {
  const [typed, setTyped] = useState(''), [wrong, setWrong] = useState(''), [sure, setSure] = useState(''), doing = useDoing(), net = online.value, name = claimed(typed), amiss = claimable(typed), settled = useSettled(name, 400), whole = `${name}@${domain}`;
  // (asked about once they've stopped typing: how many can be asked about is counted)
  const ideas = useRoute('mail.name', net ? { query: {} } : null, { keep: false, fresh: 600e3 }).data?.ideas ?? [], asked = useRoute('mail.name', net && settled && !claimable(settled) ? { query: { name: settled } } : null, { keep: false, fresh: 60e3 });
  const known = name && settled === name && !amiss ? asked.data : undefined, no = known?.free === false ? known.why ?? '' : '', couldnt = name && settled === name && !amiss && !known && !asked.waiting && asked.error && asked.error.code !== 'offline' ? asked.error.message : '', free = known?.free === true;
  const next = () => { if (doing.busy) return; const bad = !name ? 'Type the name you’d like.' : amiss || no; if (bad) return setWrong(bad); doing.clear(); setSure(name); };
  const take = async () => { const r = await doing.run(async () => { try { return await call('mail.claim', { body: { name: sure } }); } catch (e) { const f = e as { field?: string; message: string }; if (f.field !== 'name') throw e; setSure(''); setWrong(f.message); void refresh((n) => n === 'mail.name'); return null; } }); if (!r.ok || !r.got) return; const { address } = r.got; setSure(''); await refresh((_, s) => s === 'mail'); say(`${address} is yours`); onDone?.(); };
  return <Stack gap={3}><Text tone="mut">Mail to it comes here, and nobody else can read it. It can’t be changed once it’s yours, so choose one you’ll keep.</Text>
    <AddressField label="Your address" after={`@${domain}`} value={typed} onInput={(v) => { setTyped(v); setWrong(''); }} error={wrong || no} hint={!net ? 'Whether one’s free can only be seen with a connection.' : couldnt || (free ? `${whole} is free.` : name && amiss ? amiss : name ? 'Seeing whether it’s free.' : 'Letters, numbers, dots and dashes.')} maxLength={64} onEnter={() => { if (net) next(); }} />
    <Hidden live>{free ? `${whole} is free.` : ''}</Hidden>
    {ideas.length > 0 && <Stack gap={2}><Text size={2} tone="mut">{ideas.length === 1 ? 'This one’s free' : 'These are free'}</Text><Line gap={2}>{ideas.map((x) => <Button key={x} label={`Use ${x}`} onClick={() => { setTyped(x); setWrong(''); }}>{x}</Button>)}</Line></Stack>}
    <Button kind="go" wide disabled={!net || !!doing.busy} onClick={next}>Choose this address</Button><NeedsConnection>Choosing an address needs a connection.</NeedsConnection>
    {sure && <Sheet title="Is this the one?" onClose={() => setSure('')} footer={<><Button onClick={() => setSure('')}>Choose another</Button><Button kind="go" disabled={!!doing.busy || !net} onClick={() => { void take(); }}>{doing.busy ? 'Taking it' : 'Yes, it’s mine'}</Button></>}>
      <Text size={5} strong><Address>{`${sure}@${domain}`}</Address></Text><Text>It’s your address for good. You can’t change it afterwards, and nobody else can ever have it.</Text><NeedsConnection /><Trouble of={doing.error} /></Sheet>}</Stack>;
}
/** Mail for someone with no address yet: only this, until they've one or a mailbox. */
export const First = ({ domain }: { domain: string }) => <Stack gap={5}><Stack gap={3}><Text size={5} strong as="h2">Choose your address</Text><Choose domain={domain} /></Stack>
  <Stack gap={3}><Text size={4} strong as="h2">Or use one you have</Text><Text tone="mut">Connect a mailbox from somewhere else, and read and answer it here. You can still choose an address afterwards, in Settings, under Mail.</Text><Button href="/settings/connections" wide>Connect a mailbox</Button></Stack></Stack>;
/** Nobody's mail comes here until a mailbox is connected. `wait`: why an address can't be chosen yet. */
export const NoMailbox = ({ wait }: { wait?: string | null }) => <Empty title="No mailbox yet" action={<Button kind="go" href="/settings/connections">Connect a mailbox</Button>}>{wait ?? 'Connect one you have already, and you can read and answer it here.'}</Empty>;
