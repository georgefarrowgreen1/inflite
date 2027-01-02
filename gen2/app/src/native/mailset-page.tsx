// Mail's settings, for the app to draw. An address, a signature, a sender, and turning Mail on for somebody, are the web's own sheets (../screens/settings/mail.tsx, mail-addresses.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from '@inflite/ui';
import { call, me, online, useRoute } from '../data.ts';
import { crossingShort } from '../parts/crossing.ts';
import { useLatest } from '../parts/doing.tsx';
import { plain } from '../parts/mail.ts';
import { useMailAccess } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { decide } from '../parts/post.ts';
import { go } from '../router.ts';
import { Choose } from '../screens/mail/choose.tsx';
import { SenderSheet } from '../screens/mail/sender.tsx';
import { AddressSheet, Another, again, firstLine, mainFirst, stateSaid } from '../screens/settings/mail-addresses.tsx';
import { FEW, OneCan, Signature, boxesSaid, chosenSaid, decidedOf, decidedSaid } from '../screens/settings/mail.tsx';
import { older } from './bits.ts';
import { addressesPaper, mailSetPaper, noMailPaper, sendersPaper, whoPaper } from './mailset-paper.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { FIRST, notGuest, runsIt, settledAs, useOver, coming } from './settled.tsx';
import { MORE } from './settled-bits.ts';
import { sheet, usePaper } from './wires.tsx';

const UP = { href: '/settings/mail', label: 'Mail' }, every5 = { fresh: 5000 };
/** One address as it is now: what's chosen in the sheet shows in it. */
function Address({ address, shut }: { address: string; shut: () => void }) { const all = useRoute('mail.addresses', {}, every5).data, a = all?.addresses.find((x) => x.address === address); return a && all ? <AddressSheet of={a} all={all} onClose={shut} /> : null; }
const openAddress = (address: string) => () => sheet((shut) => <Address address={address} shut={shut} />);
function Person({ account, shut }: { account: string; shut: () => void }) { const d = useRoute('mail.people', {}, every5).data, p = d?.people.find((x) => x.account === account); return p && d ? <OneCan of={p} domain={d.domain} wait={d.wait} onClose={shut} /> : null; }

function MailPage({ at, say, query }: MakerProps) {
  const { may, of } = useMailAccess(), who = me.value!, owner = who.role === 'owner', route = useRoute('mail.addresses', may ? {} : null, every5), all = route.data, known = useRoute('mail.known', may ? { query: { decided: '1' } } : null, every5).data?.people, people = useRoute('mail.people', owner ? {} : null, every5), move = useRoute('moves.list', owner ? {} : null, every5).data?.moves.find((m) => m.id === 'mail'), crossing = useRoute('mail.crossing', move ? {} : null, every5).data, { now, zone } = useNow(), over = useOver(at), asked = useRef('');
  const [first, ...rest] = all ? mainFirst(all.addresses) : [], person = owner ? query.person : undefined, there = person ? people.data && !!people.data.people.some((p) => p.account === person) : undefined;
  // (a notice, and somebody's own page, lead to this one with who it's about)
  useEffect(() => { if (!person || !there || asked.current === person) return; asked.current = person; sheet((shut) => <Person account={person} shut={() => { shut(); go('/settings/mail', { replace: true }); }} />); }, [person, there]);
  const choose = all?.choose ? () => sheet((shut) => <Sheet of="mail" title="Choose your address" onClose={shut}><Choose domain={all.domain} onDone={shut} /></Sheet>) : undefined, detail = first && ([plain(first.name), rest.length ? 'your main address' : '', stateSaid(first, all!)].filter(Boolean).join(', ').replace(/^[a-z]/, (x) => x.toUpperCase()));
  usePaper(say, may === false ? noMailPaper('Mail') : !may ? of.error && !of.waiting ? lost('Mail', of.error, online.value, { up: { href: '/settings', label: 'Settings' } }) : undefined : coming(route) ? undefined : mailSetPaper({ ...over, notes: [...over.notes, ...(all ? older(route, online.value, { now, zone }) : []), ...(there === false ? [{ id: 'nobody', k: 'note' as const, text: 'They aren’t in this InFlite any more.' }] : [])],
    has: all ? { ...(first ? { main: { address: plain(first.address), detail: detail ?? '' } } : {}), others: rest.length, out: rest.filter((x) => x.state === 'signed-out').length, home: !!all.home, ...(all.choose ? { choose: all.domain } : {}), wait: all.wait, signature: firstLine(all.signature) } : null, ...(!all && route.error && !route.waiting ? { lost: route.error.code === 'offline' ? 'Your addresses show here once there’s a connection.' : `Your addresses couldn’t be read. ${route.error.message}` } : {}),
    notices: !who.off.includes('mail'), ...(known ? { sorted: decidedOf(known).length } : {}), ...(move ? { move: crossing ? { says: crossingShort(crossing, move, zone, now) } : {} } : {}), ...(owner ? { who: people.data ? people.data.people.filter((p) => p.role !== 'owner' && p.mail).length : null } : {}) }),
    { ...FIRST, [AGAIN]: () => { void of.refresh(); void route.refresh(); }, main: () => first && openAddress(first.address)(), signature: () => all && sheet((shut) => <Signature all={all} onClose={shut} />), ...(choose ? { choose } : {}) });
  return null;
}
function AddressesPage({ at, say }: MakerProps) {
  const { may, of } = useMailAccess(), route = useRoute('mail.addresses', may ? {} : null, every5), all = route.data, home = all?.home, others = useLatest((v: 'keep' | 'away') => call('mail.settings', { body: { others: v } }).then(again)), over = useOver(at, others.error), bad = may ? route : of, clock = useNow();
  usePaper(say, may === false ? noMailPaper('Addresses') : !all ? bad.error && !bad.waiting ? lost('Your addresses', bad.error, online.value, { up: UP }) : undefined : addressesPaper({ ...over, notes: [...over.notes, ...older(route, online.value, clock)], all: mainFirst(all.addresses).map((x) => { const state = stateSaid(x, all); return { address: plain(x.address), name: plain(x.name), main: x.main, state: state.replace(/^[a-z]/, (c) => c.toUpperCase()), out: x.state === 'signed-out' }; }), ...(home ? { home: { domain: home.domain, keep: (others.shown ?? home.others) === 'keep' } } : {}) }),
    { ...FIRST, [AGAIN]: () => bad.refresh(), keep: (v) => { if (v) others.put(v === 'on' ? 'keep' : 'away'); }, add: () => home && sheet((shut) => <Another domain={home.domain} had={all.addresses.map((x) => x.address)} onClose={shut} />), ...Object.fromEntries((all?.addresses ?? []).map((x) => [`address:${plain(x.address)}`, openAddress(x.address)])) });
  return null;
}
function SendersPage({ at, say }: MakerProps) {
  const { may, of } = useMailAccess(), route = useRoute('mail.known', may ? { query: { decided: '1' } } : null, every5), [most, all] = useState(FEW), over = useOver(at), bad = may ? route : of, has = route.data && decidedOf(route.data.people), nameOf = (p: { name: string; address: string }) => plain(p.name) || plain(p.address);
  usePaper(say, may === false ? noMailPaper('Senders you’ve sorted') : !has ? bad.error && !bad.waiting ? lost('What you’ve decided', bad.error, online.value, { up: UP }) : undefined : sendersPaper({ ...over, all: has.map(({ p, now }) => ({ address: plain(p.address), name: nameOf(p), says: decidedSaid(now), spam: !!now.unwanted })), most }),
    { ...FIRST, [AGAIN]: () => bad.refresh(), every: () => all((n) => n + MORE), ...Object.fromEntries((has ?? []).flatMap(({ p }) => [[`sender:${plain(p.address)}`, () => sheet((shut) => <SenderSheet address={p.address} name={p.name} onClose={shut} />)], [`in:${plain(p.address)}`, () => decide({ address: p.address, unwanted: false }, `Mail from ${nameOf(p)} is let in again`)]])) });
  return null;
}
function WhoPage({ at, say }: MakerProps) {
  const r = useRoute('mail.people', {}, every5), d = r.data, others = d?.people.filter((p) => p.role !== 'owner') ?? [], over = useOver(at);
  usePaper(say, !d ? r.error && !r.waiting ? lost('Who can use Mail', r.error, online.value, { up: UP }) : undefined : whoPaper({ ...over, wait: d.wait, all: others.map((p) => ({ account: p.account, name: p.name, on: p.mail, says: p.mail ? [chosenSaid(p, d.wait), boxesSaid(p.boxes)].filter(Boolean).join(', ') : p.role === 'guest' ? 'A guest, so no Mail' : p.address ? `Had ${p.address}` : '' })) }),
    { ...FIRST, [AGAIN]: () => r.refresh(), ...Object.fromEntries(others.map((p) => [`who:${p.account}`, () => sheet((shut) => <Person account={p.account} shut={shut} />)])) });
  return null;
}
export const MailSet = settledAs(MailPage, notGuest), Addresses = settledAs(AddressesPage, notGuest), Senders = settledAs(SendersPage, notGuest), Who = settledAs(WhoPage, runsIt);
