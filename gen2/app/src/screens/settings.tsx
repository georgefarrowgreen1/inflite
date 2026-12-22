// Settings: a list, and beside it whichever part is open. Each part is in ./settings/. Connections and what can get in are
// screens of their own, so that a link or a notification can open them.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Avatar, Button, Detail, Glyph, Label, Row, Rows, Sheet, Stack, Text, Title, Waiting, type GlyphName } from '@inflite/ui';
import { me, useRoute } from '../data.ts';
import { at, useBeside, useTitle, type ScreenProps } from '../router.ts';
import { isOpen } from '../parts/item.tsx';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { connected, lostBy } from '../parts/getting-in.ts';
import { inApp, usePhone } from '../parts/in-app.ts';
import { Gone } from '../parts/state.tsx';
import { count } from '../parts/words.ts';
import { Changes, Delete, Export, Shortcuts } from './settings/data.tsx';
import { NewKey } from './settings/new-key.tsx';
import { Recovery } from './settings/recovery.tsx';
import { Rules } from './settings/rules.tsx';
import { Invitations, OneSpace, Spaces } from './settings/spaces.tsx';
import { Tools } from './settings/tools.tsx';
import { Look, Notifications, You } from './settings/you.tsx';

export type Section = ComponentType<{ query: Record<string, string> }>;
const Iphone: Section = () => { const phone = usePhone(); return phone ? <phone.ThisIphone /> : <Waiting label="Asking the app" />; };
const SECTIONS: Record<string, { title: string; of: Section; lead?: string }> = {
  you: { title: 'You', of: You }, look: { title: 'Look', of: Look }, notifications: { title: 'Notifications', of: Notifications }, rules: { title: 'Rules', of: Rules, lead: 'A rule never works over the top of you: it says what it did and why, and you can undo it.' },
  spaces: { title: 'Spaces', of: Spaces, lead: 'Anything you put in a space is shared with everyone in it. Everything else is only yours.' }, invitations: { title: 'Invitations', of: Invitations, lead: 'InFlite is joined by invitation. Each one’s a link that works once.' },
  recovery: { title: 'Ways back in', of: Recovery, lead: 'If you lose this device, any of these brings back everything, including old messages. Have at least two. InFlite can’t open your account for you.' },
  key: { title: 'A new account key', of: NewKey, lead: 'Your account key opens your sealed notes and your messages, and only your devices have it. If someone else may have it too, put a new one in its place.' },
  changes: { title: 'Changes', of: Changes, lead: 'Whoever or whatever made a change, it’s here with the reason, and you can put it back.' }, tools: { title: 'Tools', of: Tools, lead: 'For assistants, and for scripts and tools of your own.' }, export: { title: 'Take a copy', of: Export, lead: 'One file with everything InFlite holds about you: your account, your days, notes, people, mail, connections and every change. It’s JSON, which other tools can read.' },
  delete: { title: 'Delete your account', of: Delete, lead: 'This deletes your account and everything in it, at once and for good. Nobody can bring it back.' }, shortcuts: { title: 'Keyboard', of: Shortcuts, lead: 'Everything in InFlite can be done from a keyboard.' },
  iphone: { title: 'This iPhone', of: Iphone, lead: 'What the app adds on this iPhone. Everything else is the same wherever you sign in.' },
};
export default function Settings({ params, query, pane }: ScreenProps) { return pane ? <Part name={params.section ?? ''} query={query} /> : <List />; }
function Part({ name, query }: { name: string; query: Record<string, string> }) {
  const s = Object.hasOwn(SECTIONS, name) && (name !== 'iphone' || inApp()) ? SECTIONS[name] : undefined; useTitle(s?.title ?? 'Settings'); if (!s) return <Gone what="That setting" href="/settings" back="Go to Settings" />;
  if (name === 'spaces' && query.space) return <OneSpace key={query.space} id={query.space} />; const Of = s.of; return <Detail title={s.title} lead={s.lead}><Of key={name} query={query} /></Detail>;
}

const LOOKS = { auto: 'Follows your device', light: 'Light', dark: 'Dark' };
function List() {
  useBeside('/settings/you'); const who = me.value, here = at.value.path.split('?')[0]!, guest = who?.role === 'guest', live = useRoute('connections.list', who && !guest ? {} : null, { fresh: 60e3 }).data?.connections, [leaving, leave] = useState<number | null>(null), doing = useDoing(); if (!who) return null;
  const out = (anyway = false) => void doing.run(async () => { const left = await (await import('../session.ts')).signOut(anyway); if (left) leave(left); }), hurt = live?.filter((c) => c.state === 'signed-out' || c.state === 'failing') ?? [], on = live?.filter(connected) ?? [], ways = [who.has.recovery && 'a recovery key', who.has.trusted > 0 && `${count(who.has.trusted, 'person', 'people')} you trust`].filter(Boolean);
  return <><Title title="Settings" /><Stack gap={2}>
    <Rows><Row lead={<Avatar id={who.account} name={who.name} hue="navy" />} title={who.name} detail={[who.email, who.home?.label].filter(Boolean).join(', ') || 'Your name, home and time zone'} href="/settings/you" on={isOpen('/settings/you')} /></Rows>
    {inApp() && <Rows><To here={here} to="iphone" glyph="gear" title="This iPhone" detail={guest ? 'Notifications' : 'Widgets, sharing, notifications and Health'} /></Rows>}
    <div><Label>Your day</Label><Rows><To here={here} to="look" glyph="sun" title="Look" detail={LOOKS[who.theme]} /><To here={here} to="notifications" glyph="bell" title="Notifications" detail={who.morning ? `Morning summary at ${who.morning}` : 'No morning summary'} /><To here={here} to="rules" glyph="repeat" title="Rules" detail="What InFlite may do by itself" /><To here={here} to="changes" glyph="undo" title="Changes" detail="What’s changed, and undoing it" /></Rows></div>
    <div><Label>With others</Label><Rows><To here={here} to="spaces" glyph="people" title="Spaces" detail="What you share, and with whom" />{!guest && <To here={here} to="invitations" glyph="plus" title="Invitations" detail="Ask someone to join" />}</Rows></div>
    <div><Label>From elsewhere</Label><Rows>{!guest && <To here={here} to="connections" glyph="link" title="Connections" detail={hurt.length ? `${hurt[0]!.name} needs you` : on.length ? on.map((c) => c.name).join(', ') : 'Calendars, mail, rides and health'} />}<To here={here} to="tools" glyph="gear" title="Tools" detail={guest ? 'Assistants' : 'Assistants, tokens and webhooks'} /></Rows></div>
    <div><Label>Getting in</Label><Rows><To here={here} to="access" glyph="key" title="What can get in" detail="Devices, apps and keys" /><To here={here} to="recovery" glyph="lock" title="Ways back in" detail={ways.length ? `You have ${ways.join(' and ')}` : 'None yet, if you lose this device'} /></Rows></div>
    <div><Label>More</Label><Rows><To here={here} to="export" glyph="file" title="Take a copy" /><To here={here} to="shortcuts" glyph="list" title="Keyboard" /><Row lead={<Glyph name="bird" />} title="About InFlite" href="/about" /><To here={here} to="delete" glyph="bin" title="Delete your account" /></Rows></div>
    <Button wide disabled={!!doing.busy} onClick={() => out()}>{doing.busy ? 'Signing out' : 'Sign out'}</Button><Trouble of={doing.error} /></Stack>
    {leaving !== null && <Sheet title="Some changes haven’t been sent" onClose={() => leave(null)} footer={<><Button onClick={() => leave(null)}>Stay signed in</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => out(true)}>Sign out anyway</Button></>}><Text>{lostBy(leaving)}</Text></Sheet>}</>;
}
const To = ({ here, to, title, detail, glyph }: { here: string; to: string; title: string; detail?: string; glyph: GlyphName }) => <Row wrap lead={<Glyph name={glyph} />} title={title} detail={detail} href={`/settings/${to}`} on={here === `/settings/${to}` || here.startsWith(`/settings/${to}/`)} />;
