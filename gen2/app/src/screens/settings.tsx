// Settings: a list, and beside it whichever part is open. Each part is in ./settings/. Connections and what can get in are
// screens of their own, so that a link or a notification can open them.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Avatar, Button, Detail, Glyph, Label, Row, Rows, Sheet, Stack, Text, Title, Waiting, useNarrow, type GlyphName } from '@inflite/ui';
import { load, me, useRoute, type Me } from '../data.ts';
import { at, useBeside, useTitle, type ScreenProps } from '../router.ts';
import { isOpen } from '../parts/item.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { faceOf, faceless } from '../parts/faces.ts';
import { connected, hurtSaid, linksOf, lostBy, lostTitle } from '../parts/getting-in.ts';
import type { Lost } from '../parts/half.ts';
import { inApp, usePhone } from '../parts/in-app.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { MovedLine } from '../parts/moved-on.tsx';
import Report from '../parts/report.tsx';
import { Setup } from '../parts/setup.tsx';
import { Gone } from '../parts/state.tsx';
import { UNWRITTEN, useUnwritten } from '../parts/unwritten.ts';
import { useNotifying } from '../parts/you.tsx';
import { Everyone } from './settings/assistants.tsx';
import { Assistants } from './settings/assistants-mine.tsx';
import { Bring } from './settings/bring.tsx';
import { Chats, useChats } from './settings/chats.tsx';
import { Changes, Delete, Export, Shortcuts, deleting } from './settings/data.tsx';
import { First } from './settings/first.tsx';
import { Mail, Senders, Who, useMail } from './settings/mail.tsx';
import { Addresses } from './settings/mail-addresses.tsx';
import { Moved, useMoved } from './settings/moved.tsx';
import { Fitness, useFitness } from './settings/fitness.tsx';
import { NewKey } from './settings/new-key.tsx';
import { People, usePeople } from './settings/people.tsx';
import { Recovery } from './settings/recovery.tsx';
import { groupsOf } from './settings/rows.ts';
import { Rules } from './settings/rules.tsx';
import { Running, useRunning } from './settings/running.tsx';
import { Invitations, OneSpace, Spaces } from './settings/spaces.tsx';
import { Storage, useStorage } from './settings/storage.tsx';
import { Tools } from './settings/tools.tsx';
import { Look, Notifications, You } from './settings/you.tsx';

export type Section = ComponentType<{ query: Record<string, string> }>;
/** The line under a part's row, from the part itself. Undefined while it isn't known; null when there's nothing there for them, so no row. */
export type Told = string | undefined | null;
const owner = (who: Me) => who.role === 'owner';
const Iphone: Section = () => { const phone = usePhone(); return phone ? <phone.ThisIphone /> : <Waiting label="Asking the app" />; };
/** Trying Ask out, with the made-up life it's asked about: fetched when it's opened, and only in the app. */
const TryAsk: Section = () => { const [It, set] = useState<ComponentType | null>(null); useEffect(() => { void load(() => import('./settings/try-ask.tsx')).then((m) => set(() => m.default), () => {}); }, []); return It ? <It /> : <Waiting label="Getting Ask ready" />; };
/** (only in the app, and its title is what this iPhone opens things with) */
const Locks: Section = () => { const phone = usePhone(), title = phone?.lockRow()?.title ?? 'Lock with Face ID'; useTitle(title); return <Detail title={title}>{phone ? <phone.LockHere /> : <Waiting label="Asking the app" />}</Detail>; };
/** `of`: null until it's made, when its address says it isn't here. `only`: who it's for. `own`: it says its own title. */
const SECTIONS: Record<string, { title: string; of: Section | null; lead?: string; only?: (who: Me) => boolean; own?: boolean }> = {
  you: { title: 'You', of: You }, look: { title: 'Look', of: Look }, notifications: { title: 'Notifications', of: Notifications }, rules: { title: 'Rules', of: Rules, lead: 'A rule never works over the top of you: it says what it did and why, and you can undo it.' },
  chats: { title: 'Chats', of: Chats }, spaces: { title: 'Spaces', of: Spaces, lead: 'Anything you put in a space is shared with everyone in it. Everything else is only yours.' }, invitations: { title: 'Invitations', of: Invitations, lead: 'InFlite is joined by invitation. Each one’s a link that works once.' },
  moved: { title: 'From the older InFlite', of: Moved, own: true }, bring: { title: 'From the older InFlite', of: Bring, own: true }, storage: { title: 'Storage', of: Storage }, mail: { title: 'Mail', of: Mail, only: (who) => who.role !== 'guest' }, 'mail/addresses': { title: 'Addresses', of: Addresses, only: (who) => who.role !== 'guest' }, 'mail/senders': { title: 'Senders you’ve sorted', of: Senders, only: (who) => who.role !== 'guest' }, 'mail/who': { title: 'Who can use Mail', of: Who, only: owner }, running: { title: 'How InFlite is running', of: Running, only: owner },
  people: { title: 'People', of: People, only: owner, own: true }, 'people/first': { title: 'The older InFlite', of: First, only: owner },
  fitness: { title: 'Fitness', of: Fitness, only: (who) => who.role !== 'guest' },
  recovery: { title: 'Ways back in', of: Recovery, lead: 'If you lose this device, any of these brings back everything, including old messages. Have at least two. InFlite can’t open your account for you.' },
  key: { title: 'A new account key', of: NewKey, lead: 'Your account key opens your sealed notes and your messages, and only your devices have it. If someone else may have it too, put a new one in its place.' },
  changes: { title: 'Changes', of: Changes, lead: 'Whoever or whatever made a change, it’s here with the reason, and you can put it back.' }, assistants: { title: 'Assistants', of: Assistants, lead: 'Use InFlite from the AI you already have' }, 'assistants/everyone': { title: 'Which assistants are allowed', of: Everyone, only: owner, own: true }, tools: { title: 'Tools', of: Tools, lead: 'For scripts and tools of your own.', only: (who) => who.role !== 'guest' }, export: { title: 'Take a copy', of: Export, lead: 'One file with everything InFlite holds about you: your account, your days, notes, people, mail, connections and every change. It’s JSON, which other tools can read.' },
  delete: { title: 'Delete your account', of: Delete, lead: deleting.lead }, shortcuts: { title: 'Keyboard', of: Shortcuts, lead: 'Everything in InFlite can be done from a keyboard.' },
  lock: { title: 'Lock with Face ID', of: Locks, only: () => inApp(), own: true },
  iphone: { title: 'This iPhone', of: Iphone, only: () => inApp(), lead: 'What the app adds on this iPhone. Everything else is the same wherever you sign in.' }, 'iphone/ask': { title: 'Try Ask out', of: TryAsk, only: () => inApp() },
};
export default function Settings({ params, query, pane }: ScreenProps) { return pane ? <Part name={params.section ?? ''} query={query} /> : <List />; }
/** (the iPhone app has a space and a person at paths of their own) */
const ofOne = (name: string) => { const [, list, id] = /^(spaces|people)\/(?!first$)([^/]+)$/.exec(name) ?? []; return list && id ? { name: list, query: { [list === 'spaces' ? 'space' : 'person']: id } } : undefined; };
function Part(of: { name: string; query: Record<string, string> }) {
  const { name, query } = ofOne(of.name) ?? of;
  const who = me.value, found = Object.hasOwn(SECTIONS, name) ? SECTIONS[name] : undefined, s = found && (!found.only || who && found.only(who)) ? found : undefined; useTitle(s?.own ? null : s?.of ? s.title : 'Settings'); if (!s?.of) return <Gone what="That setting" href="/settings" back="Go to Settings" why="They’re all in the list." />;
  if (name === 'spaces' && query.space) return <OneSpace key={query.space} id={query.space} />; const Of = s.of; return s.own ? <Of key={name} query={query} /> : <Detail title={s.title} lead={s.lead}><Of key={name} query={query} /></Detail>;
}

/** The list itself, as it is for whoever's here. (The iPhone app's own page asks for it too: ../native/settings.tsx) */
export function useGroups() {
  const who = me.value, guest = who?.role === 'guest', mails = useMayMail(), live = linksOf(useRoute('connections.list', who && !guest ? {} : null, { fresh: 60e3 }).data?.connections ?? [], who?.has.older), moved = useMoved(!!who), mail = useMail(mails), storage = useStorage(!!who), running = useRunning(who?.role === 'owner'), people = usePeople(who?.role === 'owner'), chats = useChats(!!who), fitness = useFitness(!!who && !guest), { state } = useNotifying(), unwritten = useUnwritten(), phone = usePhone(); if (!who) return null;
  return { first: faceless(who.account) ? 'Add a photo' : [who.email, who.home?.label].filter(Boolean).join(', ') || 'Your name, home and time zone', phone: guest ? 'Notifications' : 'Widgets, sharing, notifications and Health',
    groups: groupsOf({ lock: phone?.lockRow() ?? null, theme: who.theme, morning: who.morning, notifying: state, guest, mails: !!mails, chats, moved, mail, fitness, people, running, storage, on: live.filter(connected).map((c) => c.name), hurt: hurtSaid(live), unwritten: unwritten ? UNWRITTEN : null, recovery: !!who.has.recovery, trusted: who.has.trusted, deleting: deleting.detail }) };
}
function List() {
  // (with more room Settings is in the list of places, and so is the way out of it)
  useBeside('/settings/you'); const narrow = useNarrow(), who = me.value, here = at.value.path.split('?')[0]!, all = useGroups(), [leaving, leave] = useState<Lost | null>(null), [reporting, report] = useState(false), doing = useDoing(); if (!who || !all) return null;
  const out = (anyway = false) => void doing.run(async () => { const left = await (await load(() => import('../session.ts'))).leave(anyway); if (left) leave(left); });
  return <><Title title="Settings" back={narrow ? { label: 'Back to Today', href: '/' } : undefined} /><Stack gap={2}><MovedLine /><Setup on="settings" />
    <Rows><Row lead={<Avatar id={who.account} name={who.name} src={faceOf(who.account)} hue="navy" />} title={who.name} detail={all.first} href="/settings/you" on={isOpen('/settings/you')} /></Rows>
    {inApp() && <Rows><To here={here} to="iphone" glyph="gear" title="This iPhone" detail={all.phone} /></Rows>}
    {all.groups.map((g) => <div key={g.label}><Label>{g.label}</Label><Rows>{g.rows.filter((r) => r.id !== 'report' || Report).map((r) => r.href?.startsWith('/settings/') ? <To key={r.id} here={here} to={r.id} glyph={r.glyph} title={r.title} detail={r.detail} /> : <Row key={r.id} wrap lead={<Glyph name={r.glyph} />} title={r.title} detail={r.detail} href={r.href} onOpen={r.href ? undefined : () => report(true)} />)}</Rows></div>)}
    <Button wide disabled={!!doing.busy} onClick={() => out()}>{doing.busy ? 'Signing out' : 'Sign out'}</Button><Trouble of={doing.error} /></Stack>
    {leaving !== null && <Sheet title={lostTitle(leaving)} onClose={() => leave(null)} footer={<><Button onClick={() => leave(null)}>Stay signed in</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => out(true)}>{doing.busy ? 'Signing out' : 'Sign out anyway'}</Button></>}><Text>{lostBy(leaving)}</Text></Sheet>}{Report && reporting && <Report of={{ kind: 'problem' }} onClose={() => report(false)} />}</>;
}
const To = ({ here, to, title, detail, glyph }: { here: string; to: string; title: string; detail?: string; glyph: GlyphName }) => <Row wrap lead={<Glyph name={glyph} />} title={title} detail={detail} href={`/settings/${to}`} on={here === `/settings/${to}` || here.startsWith(`/settings/${to}/`) || to === 'moved' && here === '/settings/bring'} />;
