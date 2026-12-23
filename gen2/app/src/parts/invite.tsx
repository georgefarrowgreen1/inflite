// Asking someone to join, wherever it's done from: a link that works once, with a space to share, and how it's sent.
import { useState } from 'preact/hooks';
import { Button, Choice, CopyBox, Field, Fold, Label, Person, QrCode, Row, Rows, Select, Sheet, Stack, Switch, Text, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { home } from '../chat/home.ts';
import { call, confirmThen, me, refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { faceOf } from './faces.ts';
import { until } from './getting-in.ts';
import type { Space } from './kinds.ts';
import { useNow } from './now.ts';
import { NeedsConnection } from './state.tsx';

export type May = 'edit' | 'view';
export const MAY: { value: May; label: string }[] = [{ value: 'edit', label: 'Change things' }, { value: 'view', label: 'Only look' }];
const invites = () => refresh((n) => n === 'invite.list');
/** `space` is the one it was asked from. Without it, or with '', they can choose one, or none. `friend`: it's asked from People, so to begin with the two
 *  can chat as soon as they join; that's only offered once chats live here. */
export function Invite({ space: to = '', spaces, friend = false, onClose }: { space?: string; spaces: Space[]; friend?: boolean; onClose: () => void }) {
  const who = me.value!, runs = spaces.filter((s) => s.kind !== 'private' && s.role === 'owner'), [name, set] = useState(''), [email, mail] = useState(''), [role, be] = useState<'member' | 'guest'>('member'), [space, choose] = useState(to), [may, allow] = useState<May>('edit'), [more, open] = useState(false), [made, show] = useState<AnswerOf<'invite.make'> | null>(null);
  const here = home.value === 'here', [chats, chat] = useState(friend), blocks = useRoute('chat.blocks', here && spaces.length > 0 ? {} : null);
  const doing = useDoing(), { now, zone } = useNow(), chosen = runs.find((s) => s.id === space), bad = doing.error, them = name.trim() || 'them';
  // (people in another space of theirs have said yes to that already, so they can be put straight in; anyone else says yes themselves)
  const near = new Map(chosen ? spaces.flatMap((s) => s.members.map((m) => [m.account, m.name] as const)) : []); for (const m of chosen?.members ?? []) near.delete(m.account); near.delete(who.account);
  // (nobody's put in a space with someone they've blocked: InFlite wouldn't have it, so they aren't offered. Until it's known who that is, nobody is)
  for (const b of blocks.data?.blocked ?? []) near.delete(b.account); const settled = !here || !!blocks.data || !!blocks.error;
  const make = async () => { const r = await doing.run(() => confirmThen(() => call('invite.make', { body: { name: name.trim() || undefined, email: email.trim() || undefined, role, space: chosen?.id, spaceRole: may, ...(here && chats ? { friend: true } : {}) } }))); if (r.ok) { show(r.got); void invites(); } };
  const put = async (account: string, n: string) => { if (!(await doing.run(() => call('spaces.member', { params: { id: chosen!.id, account }, body: { role: may } }))).ok) return; onClose(); say(`${n} is in ${chosen!.name} now`); await refresh((_, s) => s === 'core'); };
  const back = async () => { if (!(await doing.run(() => call('invite.cancel', { params: { id: made!.id } }))).ok) return; onClose(); say('The invitation is taken back'); void invites(); };
  const share = () => { void navigator.share({ title: 'Join me on InFlite', url: made!.url }).catch(() => {}); }, shares = 'share' in navigator;
  if (made) return <Sheet title={`Send this to ${them}`} onClose={onClose} footer={<><Button disabled={!!doing.busy} onClick={() => { void back(); }}>Take it back</Button>{shares && <Button onClick={onClose}>Done</Button>}<Button kind="go" glyph={shares ? 'share' : undefined} onClick={shares ? share : onClose}>{shares ? 'Share it' : 'Done'}</Button></>}><Text>{`Send it to ${them} in a message, or let them point their camera at the code. It works once, and it’s only shown now.${here && chats ? ' When they join, you’ll both find the chat in People.' : ''}`}</Text><CopyBox label="Their link" value={made.url} hint={`${until(made.expires, now, zone)}.`} /><QrCode value={made.url} label="Their link, for a camera" /><Text size={2} tone="mut">If you take it back, the link stops working at once, and can’t be used again.</Text><Trouble of={bad} /></Sheet>;
  return <Sheet title={to && chosen ? `Invite someone to ${chosen.name}` : 'Invite someone'} onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Making it' : 'Make a link'}</Button>}>
    {here && <Rows><Row wrap title="Chat with them as soon as they join" detail="They’ll be in your People, and you in theirs." end={<Switch label="Chat with them as soon as they join" on={chats} onChange={chat} />} /></Rows>}
    {!to && runs.length > 0 && <Select label="Share a space with them" value={chosen ? space : ''} onChange={choose} options={[{ value: '', label: 'Not yet' }, ...runs.map((s) => ({ value: s.id, label: s.name }))]} />}
    {chosen && <Stack gap={2}><Text strong>{`In ${chosen.name}, they can`}</Text><Choice label={`What they can do in ${chosen.name}`} value={may} onChange={allow} options={MAY} /></Stack>}
    {settled && near.size > 0 && <div><Label>Already in a space with you</Label><Rows>{[...near].map(([id, n]) => <Person key={id} id={id} name={n} src={faceOf(id)} detail="Add them straight away. They’re told." onOpen={() => { void put(id, n); }} />)}</Rows></div>}
    <Field label="Who’s it for?" value={name} onInput={set} maxLength={80} hint="So that you can tell your invitations apart." onEnter={() => { void make(); }} />
    <Stack gap={2}><Text strong>They join as</Text><Choice label="What they join as" value={role} onChange={be} options={[{ value: 'member', label: 'A member' }, { value: 'guest', label: 'A guest' }]} /><Text size={2} tone="mut">{role === 'member' ? 'A member can connect their own calendars and mail, make spaces and invite others. They only see what you share with them.' : 'A guest sees what’s shared with them. They can’t invite anyone, make spaces or connect anything.'}</Text></Stack>
    <Fold label="Their email address" open={more} onToggle={open}><Field label="Email" type="email" value={email} onInput={mail} autoComplete="off" hint="It’s kept with their account, so that they can use it to get back in. Nothing’s sent to it." error={bad?.field === 'email' ? bad.message : undefined} /></Fold>
    <Trouble of={bad} but={['email']} /><NeedsConnection>Inviting someone needs a connection.</NeedsConnection></Sheet>;
}
