// The first time in Mail: choosing an address at InFlite's own domain, or connecting a mailbox they have. An address can't be
// changed once it's theirs, so whether it's free is said as it's typed, and it's asked again before it's taken.
import type { ComponentChildren } from 'preact'; import { useRef, useState } from 'preact/hooks';
import { AddressField, Button, Empty, Hidden, Line, NamingPage, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { claimable, claimed } from '../../parts/mail.ts';
import { useSettled } from '../../parts/pick.tsx';
import { NeedsConnection } from '../../parts/state.tsx';

export function Choose({ domain, titled, children, onDone }: { domain: string; /** it's all there is on the page */ titled?: boolean; children?: ComponentChildren; onDone?: () => void }) {
  const [typed, setTyped] = useState(''), [wrong, setWrong] = useState(''), [sure, setSure] = useState(''), net = online.value, name = claimed(typed), amiss = claimable(typed), settled = useSettled(name, 400), whole = `${name}@${domain}`;
  // (asked about once they've stopped typing: how many can be asked about is counted)
  const ideas = useRoute('mail.name', net ? { query: {} } : null, { keep: false, fresh: 600e3 }).data?.ideas ?? [], asked = useRoute('mail.name', net && settled && !claimable(settled) ? { query: { name: settled } } : null, { keep: false, fresh: 60e3 });
  const known = name && settled === name && !amiss ? asked.data : undefined, no = known?.free === false ? known.why ?? '' : '', couldnt = name && settled === name && !amiss && !known && !asked.waiting && asked.error && asked.error.code !== 'offline' ? asked.error.message : '', free = known?.free === true;
  const next = () => { const bad = !name ? 'Type the name you’d like.' : amiss || no; if (bad) return setWrong(bad); setSure(name); };
  const foot = useRef<HTMLButtonElement>(null), ready = !!name && !amiss && !no, others = ideas.filter((x) => x !== name), hint = !net ? 'Whether one’s free can only be seen with a connection.' : couldnt || (free ? 'It’s free' : name && amiss ? amiss : name ? 'Seeing whether it’s free' : 'Yours for good, so choose one you’ll keep');
  return <NamingPage foot={<><Button kind={ready ? 'go' : undefined} wide disabled={!net} onClick={next} inputRef={foot}>Continue</Button>{children}</>}>{titled && <Text size={4} strong as="h2">Choose your address</Text>}
    <AddressField label="Your address" after={`@${domain}`} value={typed} good={free} onInput={(v) => { setTyped(v); setWrong(''); }} error={wrong || no} hint={hint} maxLength={64} onEnter={() => { if (net) next(); }} />
    <Hidden live>{free ? `${whole} is free.` : ''}</Hidden>
    {!free && others.length > 0 && <Line gap={2}>{others.map((x) => <Button key={x} label={`Use ${x}`} onClick={() => { setTyped(x); setWrong(''); foot.current?.focus(); }}>{x}</Button>)}</Line>}<NeedsConnection>Choosing an address needs a connection.</NeedsConnection>
    {sure && <Sure name={sure} domain={domain} onClose={() => setSure('')} onWrong={(w) => { setSure(''); setWrong(w); }} onDone={onDone} />}</NamingPage>;
}
/** Asked once more before it's theirs for good. `onWrong`: it can't be had after all, and why. */
export function Sure({ name, domain, onClose, onWrong, onDone }: { name: string; domain: string; onClose: () => void; onWrong: (why: string) => void; onDone?: () => void }) {
  const doing = useDoing(), net = online.value, take = async () => { const r = await doing.run(async () => { try { return await call('mail.claim', { body: { name } }); } catch (e) { const f = e as { field?: string; message: string }; if (f.field !== 'name') throw e; onWrong(f.message); void refresh((n) => n === 'mail.name'); return null; } }); if (!r.ok || !r.got) return; const { address } = r.got; onClose(); await refresh((_, s) => s === 'mail'); say(`${address} is yours`); onDone?.(); };
  return <Sheet of="mail" title={`${name}@${domain}`} onClose={onClose}><Text>It’s yours for good and can’t be changed.</Text><NeedsConnection /><Trouble of={doing.error} /><Stack gap={1}><Button kind="go" wide disabled={!!doing.busy || !net} onClick={() => { void take(); }}>{doing.busy ? 'Taking it' : 'Yes, it’s mine'}</Button><Button kind="plain" wide onClick={onClose}>Choose another</Button></Stack></Sheet>;
}
/** Mail for someone with no address yet: only this, until they've one or a mailbox. */
export const First = ({ domain }: { domain: string }) => <Choose domain={domain} titled><Button kind="plain" wide href="/settings/connections">Use a mailbox you already have</Button></Choose>;
/** Nobody's mail comes here until a mailbox is connected. `wait`: why an address can't be chosen yet. */
export const NoMailbox = ({ wait }: { wait?: string | null }) => <Empty title="No mailbox yet" action={<Button kind="go" href="/settings/connections">Connect a mailbox</Button>}>{wait ?? 'Connect one you have already, and you can read and answer it here.'}</Empty>;
