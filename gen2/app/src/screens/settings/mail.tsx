// Settings, Mail: their addresses and how each is treated, what goes under what they write, and what they've decided about
// the people who write to them. What's typed is kept as it's typed, and a choice as it's made.
import { useState } from 'preact/hooks';
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { Address, Banner, Button, Choice, Facts, Field, Glyph, Label, Line, Person as PersonRow, Row, Rows, Sheet, Signed, Stack, Switch, Text, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { crossingShort } from '../../parts/crossing.ts';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { plain } from '../../parts/mail.ts';
import { NoMail, useMailAccess } from '../../parts/may-mail.tsx';
import { useNow } from '../../parts/now.ts';
import { decide, type Decision } from '../../parts/post.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { Typed } from '../../parts/typed.tsx';
import { cap, count } from '../../parts/words.ts';
import { homeName, homeWrong, signatureOf } from '../../parts/writing.ts';
import { Choose, First, NoMailbox } from '../mail/choose.tsx';
import { SenderSheet, decidedNow } from '../mail/sender.tsx';
import type { Section, Told } from '../settings.tsx';

type All = AnswerOf<'mail.addresses'>; type Mine = All['addresses'][number]; type Person = AnswerOf<'mail.known'>['people'][number];
const mainFirst = (all: Mine[]) => [...all].sort((a, b) => Number(b.main) - Number(a.main)), again = () => refresh((_, s) => s === 'mail'), siteOf = (address: string) => address.split('@').at(-1)!;
/** Kept by the first InFlite until their mail has moved: it's one of theirs, but not at any domain Mail here looks after. */
const elsewhere = (a: Mine, all: All) => a.kind === 'inflite' && !a.home && siteOf(a.address) !== all.domain;
const SERVICES: Record<string, string> = { 'gmail.com': 'Gmail', 'googlemail.com': 'Gmail', 'icloud.com': 'iCloud', 'me.com': 'iCloud', 'mac.com': 'iCloud', 'outlook.com': 'Outlook', 'hotmail.com': 'Outlook', 'live.com': 'Outlook' }, serviceOf = (address: string) => SERVICES[siteOf(address).toLowerCase()] ?? plain(siteOf(address));

export const Mail: Section | null = ({ query }) => {
  const { may, of } = useMailAccess(), owner = me.value?.role === 'owner', route = useRoute('mail.addresses', may ? {} : null, { fresh: 5000 }); if (!may) return may === false ? <NoMail /> : <Ready of={of} what="Mail" lines={6}>{() => null}</Ready>;
  return <Stack gap={5}><Ready of={route} what="Your mail settings" lines={6}>{(all) => all.addresses.length || all.home ? <Has all={all} /> : <Stack>{all.choose ? <First domain={all.domain} /> : <NoMailbox wait={all.wait} />}<Decided /><More /></Stack>}</Ready>{owner && <WhoCan person={query.person} />}</Stack>;
};
/** For its row in Settings: "maya@inflite.ai and 2 more". */
export function useMail(on: boolean): Told {
  const data = useRoute('mail.addresses', on ? {} : null, { fresh: 60e3 }).data, all = data?.addresses; if (!on) return null; if (!all) return undefined; const [first] = mainFirst(all); return first ? `${plain(first.address)}${all.length > 1 ? ` and ${all.length - 1} more` : ''}` : data.choose ? 'Choose your address' : 'Connect a mailbox';
}

function Has({ all }: { all: All }) {
  const [open, setOpen] = useState<string | null>(null), a = open ? all.addresses.find((x) => x.address === open) : undefined, home = all.home, others = useLatest((v: 'keep' | 'away') => call('mail.settings', { body: { others: v } }).then(again)), [typed, setTyped] = useState<string | null>(null), signature = signatureOf(undefined, typed ?? all.signature);
  return <Stack gap={5}><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    <div><Label>Your addresses</Label>{!all.addresses.length && <Text tone="mut">None yet. Add one below, or connect a mailbox in Connections.</Text>}<Rows>{mainFirst(all.addresses).map((x) => <Row key={x.address} wrap lead={<Glyph name="mail" />} title={<Address>{plain(x.address)}</Address>} detail={(plain(x.name) ? String : cap)([plain(x.name), x.main && all.addresses.length > 1 && 'Main', x.state === 'signed-out' && 'signed out', elsewhere(x, all) && 'kept in the older InFlite'].filter(Boolean).join(', ')) || undefined} onOpen={() => setOpen(x.address)} />)}</Rows></div>
    {all.choose && <div><Label>{`An address at ${all.domain}`}</Label><Choose domain={all.domain} /></div>}
    {home && <Another domain={home.domain} had={all.addresses.map((x) => x.address)} />}
    {home && <Stack gap={2}><Label>{`Mail to any other name at ${home.domain}`}</Label><Choice label={`Mail to any other name at ${home.domain}`} value={others.shown ?? home.others} options={[{ value: 'keep', label: 'Keep it' }, { value: 'away', label: 'Turn it away' }]} onChange={others.put} /><Text size={2} tone="mut">Turned-away mail goes back to its sender.</Text><Trouble of={others.error} /></Stack>}
    <Stack gap={2}><Label>Signature</Label><Typed what="Your signature" label="Under what you write, from every address" rows={4} maxLength={5000} had={all.signature} save={(v) => call('mail.settings', { body: { signature: v } }).then(again)} onType={setTyped} />{signature && <Signed>{signature}</Signed>}</Stack>
    <Decided /><More />
    {a && <AddressSheet key={a.address} of={a} all={all} onClose={() => setOpen(null)} />}</Stack>;
}
/** Another name at a domain that's all theirs. */
function Another({ domain, had }: { domain: string; had: string[] }) {
  const [name, setName] = useState(''), [wrong, setWrong] = useState(''), doing = useDoing(), error = wrong || doing.error?.message, as = homeName(name, domain);
  const add = async () => { const bad = homeWrong(as, domain, had); setWrong(bad); if (bad) return; const r = await doing.run(() => call('mail.address.make', { body: { name: as } })); if (!r.ok) return; setName(''); say(`${r.got.address} is yours`); void again(); };
  return <Stack gap={2}><Label>{`Another address at ${domain}`}</Label><Field label="New address" value={name} onInput={(v) => { setName(v); setWrong(''); doing.clear(); }} error={error} hint={as && !error ? `It’ll be ${as}@${domain}` : `What goes before @${domain}`} autoComplete="off" maxLength={320} onEnter={() => { void add(); }} /><Line><Button disabled={!!doing.busy || !online.value} onClick={() => { void add(); }}>{doing.busy ? 'Adding' : 'Add'}</Button></Line></Stack>;
}

/* ---- one address ---- */
function AddressSheet({ of: a, all, onClose }: { of: Mine; all: All; onClose: () => void }) {
  const set = (body: Omit<BodyOf<'mail.address.set'>, 'address'>) => call('mail.address.set', { body: { address: a.address, ...body } }).then(again), sort = useLatest((v: 'any' | 'people' | 'updates') => set({ sort: v === 'any' ? null : v })), notify = useLatest((v: Mine['notify']) => set({ notify: v })), mirror = useLatest((v: boolean) => set({ mirror: v })), doing = useDoing(), [leaving, setLeaving] = useState(false), name = plain(a.address), service = serviceOf(a.address), away = elsewhere(a, all);
  const first = async () => { if ((await doing.run(() => set({ main: true }))).ok) say(`${name} is your main address`); }, remove = async () => { if ((await doing.run(() => call('mail.address.remove', { body: { address: a.address } }))).ok) { say(`${name} is removed`); onClose(); void again(); } };
  // (the older one says which of its own comes first, so only it can change that)
  const firstRow = !a.main && !(away && all.addresses.some((x) => x.main && elsewhere(x, all))) && <Row wrap lead={<Glyph name="check" />} title="Make this my main address" detail="What you write goes from it unless you choose another." onOpen={() => { void first(); }} />;
  if (leaving) return <Sheet title={`Remove ${name}?`} onClose={() => setLeaving(false)} footer={<><Button onClick={() => setLeaving(false)}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void remove(); }}>{doing.busy ? 'Removing' : 'Remove it'}</Button></>}>
    <Text>{`${a.count ? `${a.count === 1 ? 'The message' : `The ${count(a.count, 'message')}`} that came to it ${a.count === 1 ? 'stays' : 'stay'} here. ` : ''}What’s sent to it from now on is ${all.home?.others === 'away' ? 'turned away' : 'kept'}, like mail to any other name at ${all.home?.domain ?? siteOf(a.address)}.`}</Text><NeedsConnection /><Trouble of={doing.error} /></Sheet>;
  return <Sheet title={name} onClose={onClose}><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    {away ? <><Text>The older InFlite still looks after this one, with its name and signature. You can change them here once your mail has moved.</Text>{firstRow && <Rows>{firstRow}</Rows>}</> : <>
      {a.state === 'signed-out' && <Banner tone="bad" action={<Button href="/settings/connections">Sign in</Button>}>{`${service} needs you to sign in again. Until then nothing new comes from it, and nothing can be sent.`}</Banner>}
      <Typed what={`The name for ${name}`} label="Name people see" had={a.name} maxLength={200} autoComplete="off" save={(v) => set({ name: v })} />
      <Typed what={`The signature for ${name}`} label="Signature" hint="Used instead of the one for every address." rows={4} had={a.signature} maxLength={5000} save={(v) => set({ signature: v })} />
      <Stack gap={2}><Label>Mail here goes to</Label><Choice label="Mail here goes to" value={sort.shown ?? a.sort ?? 'any'} options={[{ value: 'any', label: 'As it comes' }, { value: 'people', label: 'People' }, { value: 'updates', label: 'Updates' }]} onChange={sort.put} /><Trouble of={sort.error} /></Stack>
      <Stack gap={2}><Label>Tell me about</Label><Choice label="Tell me about" value={notify.shown ?? a.notify} options={[{ value: 'people', label: 'People' }, { value: 'all', label: 'Everything' }, { value: 'none', label: 'Nothing' }]} onChange={notify.put} /><Trouble of={notify.error} /></Stack>
      {a.kind === 'connected' && (a.mirror === 'cannot' ? <Text size={2} tone="mut">{`${service} can’t be kept in step: what you read and archive here stays as it was there.`}</Text> : <Stack gap={2}><Rows><Row wrap title={`Keep ${service} in step`} detail="What you read and archive here is read and archived there, and the other way round. Later, Spam and the Bin stay in InFlite." end={<Switch label={`Keep ${service} in step`} on={mirror.shown ?? a.mirror === 'on'} onChange={mirror.put} />} /></Rows><Trouble of={mirror.error} /></Stack>)}
      <Rows>{firstRow}{a.kind === 'connected' && <Row wrap lead={<Glyph name="link" />} title="Connections" detail="To stop InFlite reading this mailbox" href="/settings/connections" />}{a.home && !a.main && <Row wrap lead={<Glyph name="bin" />} title="Remove" detail="Its mail stays here" onOpen={() => { doing.clear(); setLeaving(true); }} />}</Rows>
      {a.home && a.main && all.addresses.length > 1 && <Text size={2} tone="mut">To remove it, choose another main address first.</Text>}</>}
    <Trouble of={doing.error} /></Sheet>;
}

/* ---- who can use Mail: the owner's ---- */
type Given = AnswerOf<'mail.people'>['people'][number];
const boxesSaid = (n: number) => n ? `${count(n, 'mailbox', 'mailboxes')} connected` : '', chosenSaid = (p: Given, wait: string | null) => p.address ?? (wait ? 'Can’t choose an address yet' : 'Hasn’t chosen yet');
/** The same in a line, for someone's own page. */
export const mailSaid = (p: Given, wait: string | null) => p.mail ? `On. ${chosenSaid(p, wait)}` : p.address ? `Off. Had ${p.address}` : 'Off';
/** `person`: whose is open, from an address (/settings/mail?person=…), as a notification and someone's own page have it. */
function WhoCan({ person }: { person?: string }) {
  const route = useRoute('mail.people', {}, { fresh: 5000 }), [open, setOpen] = useState<string | null>(null), id = open ?? person, close = () => { setOpen(null); if (person) go('/settings/mail', { replace: true }); };
  return <div><Label>Who can use Mail</Label><Stack gap={3}><Text tone="mut">You always can. Anyone else can once you turn it on for them. You see who has it and the address they chose, never their mail.</Text>
    <Ready of={route} what="Who can use Mail" lines={3}>{({ people, domain, wait }) => { const of = id ? people.find((p) => p.account === id) : undefined, others = people.filter((p) => p.role !== 'owner'); return <Stack gap={3}>{id && !of && <Banner action={<Button onClick={close}>OK</Button>}>They aren’t in this InFlite any more.</Banner>}{wait && <Text size={2}>{wait}</Text>}
      {others.length ? <Rows>{others.map((p) => <PersonRow key={p.account} id={p.account} name={p.name} detail={p.mail ? [chosenSaid(p, wait), boxesSaid(p.boxes)].filter(Boolean).join(', ') : p.role === 'guest' ? 'A guest, so no Mail' : p.address ? `Had ${p.address}` : undefined} end={p.mail ? 'On' : 'Off'} onOpen={() => setOpen(p.account)} />)}</Rows> : <Text tone="mut">Nobody else is here yet.</Text>}
      {of && <OneCan key={of.account} of={of} domain={domain} wait={wait} onClose={close} />}</Stack>; }}</Ready></Stack></div>;
}
/** One person, with what turning it on or off would do said before it's done. */
function OneCan({ of: p, domain, wait, onClose }: { of: Given; domain: string; wait: string | null; onClose: () => void }) {
  const doing = useDoing(), guest = p.role === 'guest', stuck = p.role === 'owner' || guest && !p.mail;
  const set = async (mail: boolean) => { if (!(await doing.run(() => confirmThen(() => call('mail.give', { params: { id: p.account }, body: { mail } })))).ok) return; say(`Mail is ${mail ? 'on' : 'off'} for ${p.name}`); onClose(); void refresh((n) => n === 'mail.people'); };
  return <Sheet title={`Mail for ${p.name}`} onClose={onClose} footer={stuck ? undefined : <><Button onClick={onClose}>{p.mail ? 'Leave it on' : 'Not now'}</Button><Button kind={p.mail ? 'bad' : 'go'} disabled={!!doing.busy || !online.value} onClick={() => { void set(!p.mail); }}>{doing.busy ? p.mail ? 'Turning it off' : 'Turning it on' : p.mail ? 'Turn it off' : 'Turn it on'}</Button></>}>
    {(p.mail || p.address) && <Facts items={[['Mail', p.mail ? 'On' : 'Off'], ['Address', p.address ? <Address>{p.address}</Address> : chosenSaid(p, wait)], ...(p.boxes ? [['Their own', boxesSaid(p.boxes)] as [string, string]] : [])]} />}
    {p.role === 'owner' ? <Text>Mail is always on for you.</Text> : guest && !p.mail ? <Text>A guest can’t have Mail. It’s for members.</Text> : p.mail ? <Stack gap={2}><Text strong>If you turn it off</Text>
      {p.address && <Text>{`New mail to ${p.address} is refused, as if there were no such address, and whoever sent it is told.`}</Text>}<Text>Anything they’ve written that’s waiting to go doesn’t go, and they’re told.</Text>{p.boxes > 0 && <Text>{p.boxes === 1 ? 'InFlite stops looking at the mailbox they connected.' : 'InFlite stops looking at the mailboxes they connected.'}</Text>}
      <Text>{`Mail goes from their InFlite, but nothing in it is deleted. Turn it on again and it all comes back as it was${p.address ? ', with the same address' : ''}.`}</Text></Stack>
      : <Stack gap={2}><Text>{p.address ? `It all comes back as it was, with ${p.address}. Mail sent there while it was off was refused, so it won’t be here.` : wait ? 'They can connect mailboxes of their own now, and choose an address when that’s possible. They’re told.' : `They choose their own address at ${domain}, and can connect mailboxes of their own. They’re told.`}</Text>{!p.address && <Text tone="mut">An address can’t be changed once it’s chosen, and nobody else can ever have it.</Text>}</Stack>}
    <NeedsConnection>Changing this needs a connection.</NeedsConnection><Trouble of={doing.error} /></Sheet>;
}

/* ---- who writes to them ---- */
const FEW = 6, decidedSaid = (d: Omit<Decision, 'address'>) => d.unwanted ? 'Sent to Spam' : [d.sort && `In ${d.sort === 'people' ? 'People' : 'Updates'}`, d.pictures && (d.sort ? 'pictures shown' : 'Pictures shown')].filter(Boolean).join(', ');
function Decided() {
  const route = useRoute('mail.known', { query: { decided: '1' } }, { fresh: 5000 }), [open, setOpen] = useState<Person | null>(null), [every, setEvery] = useState(false);
  return <div><Label>People you’ve decided about</Label><Ready of={route} what="What you’ve decided" lines={2}>{({ people }) => { const all = people.map((p) => ({ p, now: decidedNow(p, p.address) })).filter(({ now }) => decidedSaid(now)); return !all.length ? <Text tone="mut">Nobody yet. Press a sender’s name on any message.</Text> : <Stack gap={2}><Rows>{(every ? all : all.slice(0, FEW)).map(({ p, now }) => { const name = plain(p.name) || plain(p.address); return <Row key={p.address} wrap title={name} detail={<>{decidedSaid(now)}{name !== plain(p.address) && <><br /><Address>{plain(p.address)}</Address></>}</>} onOpen={() => setOpen(p)} end={now.unwanted ? <Button label={`Let their mail in: ${name}`} onClick={() => decide({ address: p.address, unwanted: false }, `Mail from ${name} is let in again`)}>Let their mail in</Button> : undefined} />; })}</Rows>
    {!every && all.length > FEW && <Line><Button kind="plain" onClick={() => setEvery(true)}>{`Show all ${all.length}`}</Button></Line>}</Stack>; }}</Ready>{open && <SenderSheet address={open.address} name={open.name} onClose={() => setOpen(null)} />}</div>;
}

/* ---- and elsewhere ---- */
function More() {
  const who = me.value, owner = who?.role === 'owner', moves = useRoute('moves.list', owner ? {} : null, { fresh: 5000 }).data?.moves, move = moves?.find((m) => m.id === 'mail'), crossing = useRoute('mail.crossing', move ? {} : null, { fresh: 5000 }).data, { now, zone } = useNow();
  return <div><Label>More</Label><Rows><Row wrap lead={<Glyph name="bell" />} title="Notifications" detail={who?.off.includes('mail') ? 'Mail is off' : 'Quiet hours, and what you’re told about'} href="/settings/notifications" /><Row wrap lead={<Glyph name="repeat" />} title="What InFlite takes from mail" detail="Bookings, parcels and bills, in Rules" href="/settings/rules" />
    {move && <Row wrap lead={<Glyph name="archive" />} title="From the older InFlite" detail={crossing && crossingShort(crossing, move, zone, now)} href="/settings/moved" />}</Rows></div>;
}
