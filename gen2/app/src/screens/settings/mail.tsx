// Settings, Mail: what each thing is set to, on one page, and what opens from it: who can use it, and what they've decided about the
// people who write to them. Their addresses are in mail-addresses.tsx.
import { useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Address, Banner, Button, Facts, Label, Line, Setting, SettingPage, Person as PersonRow, Row, Rows, PenSign, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { crossingShort } from '../../parts/crossing.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { plain } from '../../parts/mail.ts';
import { NoMail, useMailAccess } from '../../parts/may-mail.tsx';
import { useNow } from '../../parts/now.ts';
import { decide, type Decision } from '../../parts/post.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { Typed } from '../../parts/typed.tsx';
import { count } from '../../parts/words.ts';
import { signatureOf } from '../../parts/writing.ts';
import { Choose, First, NoMailbox } from '../mail/choose.tsx';
import { SenderSheet, decidedNow } from '../mail/sender.tsx';
import type { Section, Told } from '../settings.tsx';
import { AddressSheet, again, firstLine, mainFirst, stateSaid, type All } from './mail-addresses.tsx';

type Person = AnswerOf<'mail.known'>['people'][number];

export const Mail: Section | null = ({ query }) => {
  const { may, of } = useMailAccess(), owner = me.value?.role === 'owner', route = useRoute('mail.addresses', may ? {} : null, { fresh: 5000 }); if (!may) return may === false ? <NoMail /> : <Ready of={of} what="Mail" lines={6}>{() => null}</Ready>;
  return <SettingPage><Ready of={route} what="Your mail settings" lines={6}>{(all) => all.addresses.length || all.home ? <Has all={all} /> : all.choose ? <First domain={all.domain} /> : <NoMailbox wait={all.wait} />}</Ready><More all={route.data} />{owner && query.person && <WhoCan person={query.person} />}</SettingPage>;
};
/** For its row in Settings: "maya@inflite.ai and 2 more". */
export function useMail(on: boolean): Told {
  const data = useRoute('mail.addresses', on ? {} : null, { fresh: 60e3 }).data, all = data?.addresses; if (!on) return null; if (!all) return undefined; const [first] = mainFirst(all); return first ? `${plain(first.address)}${all.length > 1 ? ` and ${all.length - 1} more` : ''}` : data.choose ? 'Choose your address' : 'Connect a mailbox';
}

/** The address most of it is about, and the way to the rest. */
function Has({ all }: { all: All }) {
  const [open, setOpen] = useState<string | null>(null), a = open ? all.addresses.find((x) => x.address === open) : undefined, [first, ...rest] = mainFirst(all.addresses), out = rest.filter((x) => x.state === 'signed-out').length;
  return <><NeedsConnection>Changing these needs a connection.</NeedsConnection>
    <Rows>{first && <Setting big title={plain(first.address)} detail={[plain(first.name), rest.length ? 'your main address' : '', stateSaid(first, all)].filter(Boolean).join(', ').replace(/^[a-z]/, (x) => x.toUpperCase()) || undefined} onOpen={() => setOpen(first.address)} />}
      {rest.length > 0 ? <Setting title="Other addresses" value={out ? `${out} signed out` : rest.length} bad={!!out} href="/settings/mail/addresses" /> : all.home && <Setting title={first ? 'Add another address' : 'Add an address'} href="/settings/mail/addresses" />}</Rows>
    {all.choose && <div><Label>{`An address at ${all.domain}`}</Label><Choose domain={all.domain} /></div>}
    {a && <AddressSheet key={a.address} of={a} all={all} onClose={() => setOpen(null)} />}</>;
}
/** Everything else, each saying what it's set to. */
function More({ all }: { all?: All }) {
  const who = me.value, owner = who?.role === 'owner', [signing, sign] = useState(false), known = useRoute('mail.known', { query: { decided: '1' } }, { fresh: 5000 }).data?.people, people = useRoute('mail.people', owner ? {} : null, { fresh: 5000 }).data?.people, others = people?.filter((p) => p.role !== 'owner' && p.mail).length;
  const moves = useRoute('moves.list', owner ? {} : null, { fresh: 5000 }).data?.moves, move = moves?.find((m) => m.id === 'mail'), crossing = useRoute('mail.crossing', move ? {} : null, { fresh: 5000 }).data, { now, zone } = useNow();
  return <><Rows>{!!all?.addresses.length && <Setting title="Signature" value={firstLine(all.signature) || 'None'} onOpen={() => sign(true)} />}<Setting title="Notifications" value={who?.off.includes('mail') ? 'Off' : 'On'} href="/settings/notifications" /><Setting title="Senders you’ve sorted" value={known && (decidedOf(known).length || 'None')} href="/settings/mail/senders" /></Rows>
    <Rows><Setting title="What InFlite takes from mail" href="/settings/rules" />{move && <Setting title="From the older InFlite" detail={crossing && crossingShort(crossing, move, zone, now)} href="/settings/moved" />}{owner && <Setting title="Who can use Mail" value={others === undefined ? undefined : others ? `You and ${count(others, 'other')}` : 'Only you'} href="/settings/mail/who" />}</Rows>
    {signing && all && <Signature all={all} onClose={() => sign(false)} />}</>;
}
export function Signature({ all, onClose }: { all: All; onClose: () => void }) {
  const [typed, setTyped] = useState<string | null>(null), signature = signatureOf(undefined, typed ?? all.signature);
  return <Sheet of="mail" title="Signature" onClose={onClose}><NeedsConnection>Changing it needs a connection.</NeedsConnection><Typed what="Your signature" label="Under what you write, from every address" rows={4} maxLength={5000} had={all.signature} save={(v) => call('mail.settings', { body: { signature: v } }).then(again)} onType={setTyped} />{signature && <PenSign>{signature}</PenSign>}</Sheet>;
}

/* ---- who can use Mail: the owner's ---- */
type Given = AnswerOf<'mail.people'>['people'][number];
export const boxesSaid = (n: number) => n ? `${count(n, 'mailbox', 'mailboxes')} connected` : '', chosenSaid = (p: Given, wait: string | null) => p.address ?? (wait ? 'Can’t choose an address yet' : 'Hasn’t chosen yet');
/** The same in a line, for someone's own page. */
export const mailSaid = (p: Given, wait: string | null) => p.mail ? `On. ${chosenSaid(p, wait)}` : p.address ? `Off. Had ${p.address}` : 'Off';
const BACK = { href: '/settings/mail', label: 'Mail' };
export const Who: Section | null = () => <SettingPage back={BACK}><Text tone="mut">You always can. Anyone else can once you turn it on for them. You see who has it and the address they chose, never their mail.</Text><WhoCan /></SettingPage>;
/** `person`: only whose is open, from an address (/settings/mail?person=…), as a notification and someone's own page have it. */
function WhoCan({ person }: { person?: string }) {
  const route = useRoute('mail.people', {}, { fresh: 5000 }), [open, setOpen] = useState<string | null>(null), id = open ?? person, close = () => { setOpen(null); if (person) go('/settings/mail', { replace: true }); };
  return <Ready of={route} what="Who can use Mail" lines={3}>{({ people, domain, wait }) => { const of = id ? people.find((p) => p.account === id) : undefined, others = people.filter((p) => p.role !== 'owner'); return <Stack gap={3}>{id && !of && <Banner action={<Button onClick={close}>OK</Button>}>They aren’t in this InFlite any more.</Banner>}{wait && !person && <Text size={2}>{wait}</Text>}
      {person ? null : others.length ? <Rows>{others.map((p) => <PersonRow key={p.account} id={p.account} name={p.name} detail={p.mail ? [chosenSaid(p, wait), boxesSaid(p.boxes)].filter(Boolean).join(', ') : p.role === 'guest' ? 'A guest, so no Mail' : p.address ? `Had ${p.address}` : undefined} end={p.mail ? 'On' : 'Off'} onOpen={() => setOpen(p.account)} />)}</Rows> : <Text tone="mut">Nobody else is here yet.</Text>}
      {of && <OneCan key={of.account} of={of} domain={domain} wait={wait} onClose={close} />}</Stack>; }}</Ready>;
}
/** One person, with what turning it on or off would do said before it's done. */
export function OneCan({ of: p, domain, wait, onClose }: { of: Given; domain: string; wait: string | null; onClose: () => void }) {
  const doing = useDoing(), guest = p.role === 'guest', stuck = p.role === 'owner' || guest && !p.mail;
  const set = async (mail: boolean) => { if (!(await doing.run(() => confirmThen(() => call('mail.give', { params: { id: p.account }, body: { mail } })))).ok) return; say(`Mail is ${mail ? 'on' : 'off'} for ${p.name}`); onClose(); void refresh((n) => n === 'mail.people'); };
  return <Sheet of="mail" title={`Mail for ${p.name}`} onClose={onClose} footer={stuck ? undefined : <><Button onClick={onClose}>{p.mail ? 'Leave it on' : 'Not now'}</Button><Button kind={p.mail ? 'bad' : 'go'} disabled={!!doing.busy || !online.value} onClick={() => { void set(!p.mail); }}>{doing.busy ? p.mail ? 'Turning it off' : 'Turning it on' : p.mail ? 'Turn it off' : 'Turn it on'}</Button></>}>
    {(p.mail || p.address) && <Facts items={[['Mail', p.mail ? 'On' : 'Off'], ['Address', p.address ? <Address>{p.address}</Address> : chosenSaid(p, wait)], ...(p.boxes ? [['Their own', boxesSaid(p.boxes)] as [string, string]] : [])]} />}
    {p.role === 'owner' ? <Text>Mail is always on for you.</Text> : guest && !p.mail ? <Text>A guest can’t have Mail. It’s for members.</Text> : p.mail ? <Stack gap={2}><Text strong>If you turn it off</Text>
      {p.address && <Text>{`New mail to ${p.address} is refused, as if there were no such address, and whoever sent it is told.`}</Text>}<Text>Anything they’ve written that’s waiting to go doesn’t go, and they’re told.</Text>{p.boxes > 0 && <Text>{p.boxes === 1 ? 'InFlite stops looking at the mailbox they connected.' : 'InFlite stops looking at the mailboxes they connected.'}</Text>}
      <Text>{`Mail goes from their InFlite, but nothing in it is deleted. Turn it on again and it all comes back as it was${p.address ? ', with the same address' : ''}.`}</Text></Stack>
      : <Stack gap={2}><Text>{p.address ? `It all comes back as it was, with ${p.address}. Mail sent there while it was off was refused, so it won’t be here.` : wait ? 'They can connect mailboxes of their own now, and choose an address when that’s possible. They’re told.' : `They choose their own address at ${domain}, and can connect mailboxes of their own. They’re told.`}</Text>{!p.address && <Text tone="mut">An address can’t be changed once it’s chosen, and nobody else can ever have it.</Text>}</Stack>}
    <NeedsConnection>Changing this needs a connection.</NeedsConnection><Trouble of={doing.error} /></Sheet>;
}

/* ---- who writes to them ---- */
export const FEW = 20, decidedSaid = (d: Omit<Decision, 'address'>) => d.unwanted ? 'Sent to Spam' : [d.sort && `In ${d.sort === 'people' ? 'People' : 'Updates'}`, d.pictures && (d.sort ? 'pictures shown' : 'Pictures shown')].filter(Boolean).join(', ');
export const decidedOf = (people: Person[]) => people.map((p) => ({ p, now: decidedNow(p, p.address) })).filter(({ now }) => decidedSaid(now));
export const Senders: Section | null = () => {
  const { may } = useMailAccess(), route = useRoute('mail.known', may ? { query: { decided: '1' } } : null, { fresh: 5000 }), [open, setOpen] = useState<Person | null>(null), [every, setEvery] = useState(false); if (may === false) return <NoMail />;
  return <SettingPage back={BACK}><Ready of={route} what="What you’ve decided" lines={2}>{({ people }) => { const all = decidedOf(people); return !all.length ? <Text tone="mut">Nobody yet. Press a sender’s name on any message.</Text> : <Stack gap={2}><Rows>{(every ? all : all.slice(0, FEW)).map(({ p, now }) => { const name = plain(p.name) || plain(p.address); return <Row key={p.address} wrap title={name} detail={<>{decidedSaid(now)}{name !== plain(p.address) && <><br /><Address>{plain(p.address)}</Address></>}</>} onOpen={() => setOpen(p)} end={now.unwanted ? <Button label={`Let their mail in: ${name}`} onClick={() => decide({ address: p.address, unwanted: false }, `Mail from ${name} is let in again`)}>Let their mail in</Button> : undefined} />; })}</Rows>
    {!every && all.length > FEW && <Line><Button kind="plain" onClick={() => setEvery(true)}>{`Show all ${all.length}`}</Button></Line>}</Stack>; }}</Ready>{open && <SenderSheet address={open.address} name={open.name} onClose={() => setOpen(null)} />}</SettingPage>;
};
