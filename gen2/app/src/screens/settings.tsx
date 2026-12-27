// Settings: a list, and beside it whichever part is open. Each part is in ./settings/. Connections and what can get in are
// screens of their own, so that a link or a notification can open them.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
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
import { count } from '../parts/words.ts';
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
  iphone: { title: 'This iPhone', of: Iphone, only: () => inApp(), lead: 'What the app adds on this iPhone. Everything else is the same wherever you sign in.' },
};
export default function Settings({ params, query, pane }: ScreenProps) { return pane ? <Part name={params.section ?? ''} query={query} /> : <List />; }
function Part({ name, query }: { name: string; query: Record<string, string> }) {
  const who = me.value, found = Object.hasOwn(SECTIONS, name) ? SECTIONS[name] : undefined, s = found && (!found.only || who && found.only(who)) ? found : undefined; useTitle(s?.own ? null : s?.of ? s.title : 'Settings'); if (!s?.of) return <Gone what="That setting" href="/settings" back="Go to Settings" why="They’re all in the list." />;
  if (name === 'spaces' && query.space) return <OneSpace key={query.space} id={query.space} />; const Of = s.of; return s.own ? <Of key={name} query={query} /> : <Detail title={s.title} lead={s.lead}><Of key={name} query={query} /></Detail>;
}

const LOOKS = { auto: 'Follows your device', light: 'Light', dark: 'Dark' };
function List() {
  // (with more room Settings is in the list of places, and so is the way out of it)
  useBeside('/settings/you'); const narrow = useNarrow(), who = me.value, here = at.value.path.split('?')[0]!, guest = who?.role === 'guest', mails = useMayMail(), live = linksOf(useRoute('connections.list', who && !guest ? {} : null, { fresh: 60e3 }).data?.connections ?? [], who?.has.older), [leaving, leave] = useState<Lost | null>(null), [reporting, report] = useState(false), doing = useDoing(), moved = useMoved(!!who), mail = useMail(mails), room = useStorage(!!who), running = useRunning(who?.role === 'owner'), people = usePeople(who?.role === 'owner'), chats = useChats(!!who), fitness = useFitness(!!who && !guest), { state } = useNotifying(), unwritten = useUnwritten(); if (!who) return null;
  const out = (anyway = false) => void doing.run(async () => { const left = await (await load(() => import('../session.ts'))).leave(anyway); if (left) leave(left); }), hurt = hurtSaid(live), on = live.filter(connected), ways = [who.has.recovery && 'a recovery key', who.has.trusted > 0 && `${count(who.has.trusted, 'person', 'people')} you trust`].filter(Boolean);
  return <><Title title="Settings" back={narrow ? { label: 'Back to Today', href: '/' } : undefined} /><Stack gap={2}><MovedLine /><Setup on="settings" />
    <Rows><Row lead={<Avatar id={who.account} name={who.name} src={faceOf(who.account)} hue="navy" />} title={who.name} detail={faceless(who.account) ? 'Add a photo' : [who.email, who.home?.label].filter(Boolean).join(', ') || 'Your name, home and time zone'} href="/settings/you" on={isOpen('/settings/you')} /></Rows>
    {inApp() && <Rows><To here={here} to="iphone" glyph="gear" title="This iPhone" detail={guest ? 'Notifications' : 'Widgets, sharing, notifications and Health'} /></Rows>}
    <div><Label>Your day</Label><Rows><To here={here} to="look" glyph="sun" title="Look" detail={LOOKS[who.theme]} /><To here={here} to="notifications" glyph="bell" title="Notifications" detail={[state && (state === 'on' ? 'On, on this device' : state === 'lost' ? 'Stopped on this device' : 'Off on this device'), who.morning && `Morning summary at ${who.morning}`].filter(Boolean).join('. ') || undefined} /><To here={here} to="rules" glyph="repeat" title="Rules" detail="What InFlite may do by itself" /><To here={here} to="changes" glyph="undo" title="Changes" detail="What’s changed, and undoing it" /></Rows></div>
    <div><Label>With others</Label><Rows>{chats !== null && <To here={here} to="chats" glyph="chat" title="Chats" detail={chats} />}<To here={here} to="spaces" glyph="people" title="Spaces" detail="What you share, and with whom" />{!guest && <To here={here} to="invitations" glyph="plus" title="Invitations" detail="Ask someone to join" />}</Rows></div>
    <div><Label>From elsewhere</Label><Rows>{moved !== null && <To here={here} to="moved" glyph="archive" title="From the older InFlite" detail={moved} />}{mail !== null && <To here={here} to="mail" glyph="mail" title="Mail" detail={mail} />}{!guest && <To here={here} to="connections" glyph="link" title="Connections" detail={hurt ? hurt : on.length ? on.map((c) => c.name).join(', ') : mails ? 'Calendars, mail, rides and health' : 'Calendars, rides and health'} />}<To here={here} to="assistants" glyph="chat" title="Assistants" detail="Use InFlite from Claude, ChatGPT and others" /><To here={here} to="likes" glyph="clock" title="How I like things" detail="What InFlite and your assistants go by" />{!guest && <To here={here} to="jobs" glyph="repeat" title="Jobs" detail="What assistants do while you’re away" />}{!guest && <To here={here} to="tools" glyph="gear" title="Tools" detail="Tokens and webhooks" />}</Rows></div>
    <div><Label>Getting in</Label><Rows><To here={here} to="access" glyph="key" title="What can get in" detail="Assistants, devices and keys" /><To here={here} to="recovery" glyph="lock" title="Ways back in" detail={unwritten ? UNWRITTEN : ways.length ? `You have ${ways.join(' and ')}` : 'None yet, if you lose this device'} /></Rows></div>
    <div><Label>More</Label><Rows>{fitness !== null && <To here={here} to="fitness" glyph="fitness" title="Fitness" detail={fitness} />}{people !== null && <To here={here} to="people" glyph="people" title="People" detail={people} />}{running !== null && <To here={here} to="running" glyph="status" title="How InFlite is running" detail={running} />}<Row wrap lead={<Glyph name="bin" />} title="Bin" detail="What you’ve removed, for 30 days" href="/bin" />{room !== null && <To here={here} to="storage" glyph="folder" title="Storage" detail={room} />}<To here={here} to="export" glyph="file" title="Take a copy" /><To here={here} to="shortcuts" glyph="list" title="Keyboard" />{Report && <Row wrap lead={<Glyph name="alert" />} title="Report a problem" onOpen={() => report(true)} />}<Row lead={<Glyph name="bird" />} title="About InFlite" href="/about" /><To here={here} to="delete" glyph="close" title="Delete your account" detail={deleting.detail} /></Rows></div>
    <Button wide disabled={!!doing.busy} onClick={() => out()}>{doing.busy ? 'Signing out' : 'Sign out'}</Button><Trouble of={doing.error} /></Stack>
    {leaving !== null && <Sheet title={lostTitle(leaving)} onClose={() => leave(null)} footer={<><Button onClick={() => leave(null)}>Stay signed in</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => out(true)}>{doing.busy ? 'Signing out' : 'Sign out anyway'}</Button></>}><Text>{lostBy(leaving)}</Text></Sheet>}{Report && reporting && <Report of={{ kind: 'problem' }} onClose={() => report(false)} />}</>;
}
const To = ({ here, to, title, detail, glyph }: { here: string; to: string; title: string; detail?: string; glyph: GlyphName }) => <Row wrap lead={<Glyph name={glyph} />} title={title} detail={detail} href={`/settings/${to}`} on={here === `/settings/${to}` || here.startsWith(`/settings/${to}/`) || to === 'moved' && here === '/settings/bring'} />;
