// Settings, Mail, Addresses: every one of theirs, how each is treated, and another. What's typed is kept as it's typed, and a
// choice as it's made, in a sheet over the list they came from.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { Away, Banner, BeforeAt, Button, Hidden, OneOf, Setting, SettingPage, Row, Rows, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { plain } from '../../parts/mail.ts';
import { NoMail, useMailAccess } from '../../parts/may-mail.tsx';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { Typed } from '../../parts/typed.tsx';
import { count } from '../../parts/words.ts';
import { homeName, homeWrong } from '../../parts/writing.ts';
import type { Section } from '../settings.tsx';

export type All = AnswerOf<'mail.addresses'>; type Mine = All['addresses'][number];
export const mainFirst = (all: Mine[]) => [...all].sort((a, b) => Number(b.main) - Number(a.main)), again = () => refresh((_, s) => s === 'mail'), siteOf = (address: string) => address.split('@').at(-1)!, firstLine = (s: string) => plain(s.trim().split(/\r?\n/)[0]!);
/** Kept by the first InFlite until their mail has moved: it's one of theirs, but not at any domain Mail here looks after. */
export const elsewhere = (a: Mine, all: All) => a.kind === 'inflite' && !a.home && siteOf(a.address) !== all.domain;
/** What's out of the ordinary about one, if anything is. */
export const stateSaid = (a: Mine, all: All) => a.state === 'signed-out' ? 'signed out' : elsewhere(a, all) ? 'kept in the older InFlite' : '';
const SERVICES: Record<string, string> = { 'gmail.com': 'Gmail', 'googlemail.com': 'Gmail', 'icloud.com': 'iCloud', 'me.com': 'iCloud', 'mac.com': 'iCloud', 'outlook.com': 'Outlook', 'hotmail.com': 'Outlook', 'live.com': 'Outlook' }, serviceOf = (address: string) => SERVICES[siteOf(address).toLowerCase()] ?? plain(siteOf(address));

export const Addresses: Section | null = () => {
  const { may, of } = useMailAccess(), route = useRoute('mail.addresses', may ? {} : null, { fresh: 5000 }); if (!may) return may === false ? <NoMail /> : <Ready of={of} what="Mail" lines={6}>{() => null}</Ready>;
  return <Ready of={route} what="Your addresses" lines={6}>{(all) => <List all={all} />}</Ready>;
};
function List({ all }: { all: All }) {
  const [open, setOpen] = useState<string | null>(null), [adding, add] = useState(false), a = open ? all.addresses.find((x) => x.address === open) : undefined, home = all.home, others = useLatest((v: 'keep' | 'away') => call('mail.settings', { body: { others: v } }).then(again)), kept = (others.shown ?? home?.others) === 'keep', said = `Keep mail to other names`;
  return <SettingPage back={{ href: '/settings/mail', label: 'Mail' }} foot={home && <Button kind="sun" wide glyph="plus" onClick={() => add(true)}>Add an address</Button>}><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    {all.addresses.length ? <Rows>{mainFirst(all.addresses).map((x) => { const state = stateSaid(x, all), address = plain(x.address), site = siteOf(address), near = site === (home?.domain ?? all.domain);
      // (what they're all at isn't said over and over to the eye. It is to whoever hears it)
      return <Setting key={x.address} title={near ? <>{address.slice(0, -site.length - 1)}<Hidden>@{site}</Hidden></> : address} mark={x.main && all.addresses.length > 1 ? 'Main' : undefined} value={x.state === 'signed-out' ? 'Signed out' : state ? 'In the older InFlite' : plain(x.name)} bad={x.state === 'signed-out'} onOpen={() => setOpen(x.address)} />; })}</Rows> : <Text tone="mut">None yet. Add one, or connect a mailbox in Connections.</Text>}
    {home && <Stack gap={2}><Rows><Row wrap title={said} detail={kept ? undefined : 'It goes back to its sender.'} end={<Switch label={`${said} at ${home.domain}`} on={kept} onChange={(v) => others.put(v ? 'keep' : 'away')} />} /></Rows><Trouble of={others.error} /></Stack>}
    {adding && home && <Another domain={home.domain} had={all.addresses.map((x) => x.address)} onClose={() => add(false)} />}{a && <AddressSheet key={a.address} of={a} all={all} onClose={() => setOpen(null)} />}</SettingPage>;
}
/** Another name at a domain that's all theirs. */
export function Another({ domain, had, onClose }: { domain: string; had: string[]; onClose: () => void }) {
  const [name, setName] = useState(''), [wrong, setWrong] = useState(''), doing = useDoing(), box = useRef<HTMLDivElement>(null), as = homeName(name, domain); useEffect(() => { box.current?.querySelector('input')?.focus(); }, []);
  const add = async () => { const bad = homeWrong(as, domain, had); setWrong(bad); if (bad) return; const r = await doing.run(() => call('mail.address.make', { body: { name: as } })); if (!r.ok) return; onClose(); say(`${r.got.address} is yours`); void again(); };
  return <Sheet of="mail" title="Add an address" onClose={onClose}><NeedsConnection>Adding one needs a connection.</NeedsConnection><div ref={box}><BeforeAt label="Choose a name" domain={domain} value={name} onInput={(v) => { setName(v.endsWith(`@${domain}`) ? homeName(v, domain) : v); setWrong(''); doing.clear(); }} onEnter={() => { void add(); }} error={wrong || doing.error?.message} hint="Mail to it will come straight here." /></div>
    <Button kind="sun" wide disabled={!!doing.busy || !online.value} onClick={() => { void add(); }}>{doing.busy ? 'Adding' : as && !homeWrong(as, domain, []) ? `Add ${as}@${domain}` : 'Add'}</Button></Sheet>;
}

/* ---- one address ---- */
export function AddressSheet({ of: a, all, onClose }: { of: Mine; all: All; onClose: () => void }) {
  const set = (body: Omit<BodyOf<'mail.address.set'>, 'address'>) => call('mail.address.set', { body: { address: a.address, ...body } }).then(again), sort = useLatest((v: 'any' | 'people' | 'updates') => set({ sort: v === 'any' ? null : v })), notify = useLatest((v: Mine['notify']) => set({ notify: v })), mirror = useLatest((v: boolean) => set({ mirror: v })), doing = useDoing(), [on, turn] = useState<'' | 'sign' | 'leave'>(''), name = plain(a.address), service = serviceOf(a.address), away = elsewhere(a, all);
  const first = async () => { if ((await doing.run(() => set({ main: true }))).ok) say(`${name} is your main address`); }, remove = async () => { if ((await doing.run(() => call('mail.address.remove', { body: { address: a.address } }))).ok) { say(`${name} is removed`); onClose(); void again(); } };
  // (the older one says which of its own comes first, so only it can change that)
  const main = !a.main && !(away && all.addresses.some((x) => x.main && elsewhere(x, all))) && <Button wide disabled={!!doing.busy || !online.value} onClick={() => { void first(); }}>Make it my main address</Button>;
  if (on === 'leave') return <Sheet of="mail" title={`Remove ${name}?`} onClose={() => turn('')} footer={<><Button onClick={() => turn('')}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void remove(); }}>{doing.busy ? 'Removing' : 'Remove it'}</Button></>}>
    <Text>{`${a.count ? `${a.count === 1 ? 'The message' : `The ${count(a.count, 'message')}`} that came to it ${a.count === 1 ? 'stays' : 'stay'} here. ` : ''}What’s sent to it from now on is ${all.home?.others === 'away' ? 'turned away' : 'kept'}, like mail to any other name at ${all.home?.domain ?? siteOf(a.address)}.`}</Text><NeedsConnection /><Trouble of={doing.error} /></Sheet>;
  if (on === 'sign') return <Sheet of="mail" title={`Signature for ${name}`} onClose={() => turn('')} footer={<Button onClick={() => turn('')}>Done</Button>}><NeedsConnection>Changing it needs a connection.</NeedsConnection><Typed what={`The signature for ${name}`} label="Signature" hint="Used instead of the one for every address." rows={4} had={a.signature} maxLength={5000} save={(v) => set({ signature: v })} /></Sheet>;
  return <Sheet of="mail" title={name} onClose={onClose}><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    {away ? <><Text>The older InFlite still looks after this one, with its name and signature. You can change them here once your mail has moved.</Text>{main}</> : <>
      {a.state === 'signed-out' && <Banner tone="bad" action={<Button href="/settings/connections">Sign in</Button>}>{`${service} needs you to sign in again. Until then nothing new comes from it, and nothing can be sent.`}</Banner>}
      <Typed what={`The name for ${name}`} label="Name people see" had={a.name} maxLength={200} autoComplete="off" save={(v) => set({ name: v })} />
      <OneOf label="Tell me about" value={notify.shown ?? a.notify} options={[{ value: 'people', label: 'People' }, { value: 'all', label: 'Everything' }, { value: 'none', label: 'Nothing' }]} onChange={notify.put}><Trouble of={notify.error} /></OneOf>
      <OneOf label="Put its mail in" value={sort.shown ?? a.sort ?? 'any'} options={[{ value: 'any', label: 'As it comes' }, { value: 'people', label: 'People' }, { value: 'updates', label: 'Updates' }]} onChange={sort.put}><Trouble of={sort.error} /></OneOf>
      <Rows><Setting title="Signature" value={firstLine(a.signature) || 'Same as the rest'} onOpen={() => turn('sign')} />{a.kind === 'connected' && a.mirror !== 'cannot' && <Row wrap title={`Keep ${service} in step`} detail="What you read and archive here is read and archived there, and the other way round. Later, Spam and the Bin stay in InFlite." end={<Switch label={`Keep ${service} in step`} on={mirror.shown ?? a.mirror === 'on'} onChange={mirror.put} />} />}{a.kind === 'connected' && <Setting title="Connections" detail="To stop InFlite reading this mailbox" href="/settings/connections" />}</Rows><Trouble of={mirror.error} />
      {a.kind === 'connected' && a.mirror === 'cannot' && <Text size={2} tone="mut">{`${service} can’t be kept in step: what you read and archive here stays as it was there.`}</Text>}
      {main}{a.home && !a.main && <Away onClick={() => { doing.clear(); turn('leave'); }}>Remove</Away>}
      {a.home && a.main && all.addresses.length > 1 && <Text size={2} tone="mut">To remove it, choose another main address first.</Text>}</>}
    <Trouble of={doing.error} /></Sheet>;
}
