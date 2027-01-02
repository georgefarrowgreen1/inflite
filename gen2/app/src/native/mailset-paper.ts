// Mail's settings, for the app to draw: what's set, every address, who's been sorted, and who can use it. Their words are the web's own (../screens/settings/mail.tsx, mail-addresses.tsx). Pure.
import { count } from '../parts/words.ts';
import { goes, moreSaid, nothing, quietly, set, settled, stop, turn, type Over, type Page, type Part, type TuneRow } from './settled-bits.ts';

const UP = { href: '/settings/mail', label: 'Mail' }, OFF = 'Changing these needs a connection.', off = (o: Over) => stop(o.off);
export const noMailPaper = (title: string): Page => ({ title, look: 'plain', up: { href: '/settings', label: 'Settings' }, parts: [{ id: 'none', k: 'none', title: 'You don’t have Mail here', text: 'The owner of this InFlite can turn it on for you. If you’ve had Mail here before, everything in it is kept.' }] });

/* ---- what's set ---- */
export interface MailSetIn extends Over { /** null: on its way */ has: { main?: { address: string; detail: string } | undefined; others: number; out: number; /** another can be added */ home: boolean; /** where one can be chosen */ choose?: string | undefined; wait?: string | null | undefined; signature: string } | null; lost?: string | undefined; notices: boolean; sorted?: number | undefined; move?: { says?: string | undefined } | undefined; /** for whoever runs InFlite: how many others have it. null: on its way */ who?: number | null | undefined }
export function mailSetPaper(o: MailSetIn): Page {
  const h = o.has, any = !!h?.main;
  return settled('Mail', o, OFF, [...quietly('lost', o.lost), ...(!h ? [] : !any && !h.home ? h.choose ? nothing('none', 'Choose your address', `It ends @${h.choose}, and it’s yours for good.`, [{ id: 'choose', label: 'Choose one', ...off(o) }, { id: 'box', label: 'Use a mailbox you already have', href: '/settings/connections' }]) : nothing('none', 'No mailbox yet', h.wait ?? 'Connect one you have already, and you can read and answer it here.', [{ id: 'box', label: 'Connect a mailbox', href: '/settings/connections' }])
    : set('yours', [...(h.main ? [goes('main', h.main.address, { detail: h.main.detail, press: 'main' })] : []), ...(h.others ? [goes('others', 'Other addresses', { end: h.out ? `${h.out} signed out` : String(h.others), href: '/settings/mail/addresses' })] : h.home ? [goes('others', any ? 'Add another address' : 'Add an address', { href: '/settings/mail/addresses' })] : []), ...(h.choose ? [goes('choose', `An address at ${h.choose}`, { press: 'choose', off: o.off })] : [])])),
    ...set('set', [...(any ? [goes('signature', 'Signature', { end: h!.signature || 'None', press: 'signature' })] : []), goes('notices', 'Notifications', { end: o.notices ? 'On' : 'Off', href: '/settings/notifications' }), goes('senders', 'Senders you’ve sorted', { ...(o.sorted === undefined ? {} : { end: o.sorted ? String(o.sorted) : 'None' }), href: '/settings/mail/senders' }), goes('takes', 'What InFlite takes from mail', { href: '/settings/rules' })]),
    ...set('more', [...(o.move ? [goes('moved', 'From the older InFlite', { detail: o.move.says, href: '/settings/moved' })] : []), ...(o.who === undefined ? [] : [goes('who', 'Who can use Mail', { ...(o.who === null ? {} : { end: o.who ? `You and ${count(o.who, 'other')}` : 'Only you' }), href: '/settings/mail/who' })])])]);
}

/* ---- every address ---- */
export interface AddressesIn extends Over { all: { address: string; name: string; main: boolean; state: string; out: boolean }[]; /** the domain that's all theirs, and whether mail to any other name there is kept */ home?: { domain: string; keep: boolean } | undefined }
export function addressesPaper(o: AddressesIn): Page {
  return settled('Addresses', o, OFF, [...(o.all.length ? set('all', o.all.map((a) => goes(a.address, a.address, { detail: [a.main && o.all.length > 1 && 'Your main address', a.state || a.name].filter(Boolean).join('. '), ...(a.out ? { end: 'Sign in' } : {}), press: `address:${a.address}` }))) : nothing('none', 'None yet', 'Add one, or connect a mailbox in Connections.')),
    ...(o.home ? [...set('keep', [turn('keep', 'Keep mail to other names', o.home.keep, { detail: o.home.keep ? `Any name at ${o.home.domain}.` : 'It goes back to its sender.', off: o.off })]), { id: 'add', k: 'acts', acts: [{ id: 'add', label: 'Add an address', kind: 'go', ...off(o) }] } satisfies Part] : [])], { up: UP });
}

/* ---- who's been sorted ---- */
export interface SendersIn extends Over { all: { address: string; name: string; says: string; spam: boolean }[]; /** how many are shown */ most: number }
export function sendersPaper(o: SendersIn): Page {
  const seen = o.all.slice(0, o.most);
  return settled('Senders you’ve sorted', o, OFF, o.all.length ? set('all', seen.map((p): TuneRow => ({ ...goes(p.address, p.name, { detail: p.name === p.address ? p.says : `${p.says}. ${p.address}`, press: `sender:${p.address}` }), ...(p.spam ? { act: { id: `in:${p.address}`, label: 'Let their mail in', ...off(o) } } : {}) })), { ...(seen.length < o.all.length ? { ends: [{ id: 'every', label: moreSaid(o.all.length, seen.length, `${o.all.length}`) }] } : {}) }) : nothing('none', 'Nobody yet', 'Press a sender’s name on any message.'), { up: UP });
}

/* ---- who can use it ---- */
export function whoPaper(o: Over & { all: { account: string; name: string; says: string; on: boolean }[]; wait: string | null }): Page {
  return settled('Who can use Mail', o, 'Changing this needs a connection.', [...quietly('wait', o.wait), ...(o.all.length ? set('all', o.all.map((p) => goes(p.account, p.name, { detail: p.says, end: p.on ? 'On' : 'Off', press: `who:${p.account}` }))) : nothing('none', 'Nobody else is here yet', 'Once somebody is, you can turn Mail on for them here.'))], { says: 'You always can. Anyone else can once you turn it on for them. You see who has it and the address they chose, never their mail.', up: UP });
}
