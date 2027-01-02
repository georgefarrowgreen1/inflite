// Who's in a space and what each of them may do: asking someone in, changing their rights, leaving, renaming and closing.
// What only the person who runs it can do is only shown to them.
import { useState } from 'preact/hooks';
import { Button, Choice, Field, Label, Line, Person, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, me, online, refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { faceOf } from './faces.ts';
import { Invite, MAY } from './invite.tsx';
import type { Space } from './kinds.ts';
import { useNames, withName } from './names.ts';
import { NeedsConnection } from './state.tsx';
import { count } from './words.ts';

type Member = Space['members'][number];
export const ROLE: Record<Space['role'], string> = { owner: 'Runs it', edit: 'Can change things', view: 'Can only look' };

/** What's to be done: someone asked in, its name, leaving it, closing it, or what one of them may do. */
export type Opens = 'ask' | 'name' | 'leave' | 'close' | Member;
export function Members({ of: s, all, onLeft }: { of: Space; all: Space[]; onLeft: () => void }) {
  const who = me.value!, runs = s.role === 'owner', guest = who.role === 'guest', [open, set] = useState<'' | Opens>(''), names = useNames(), away = !online.value, people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people ?? [];
  return <div><Label>{count(s.members.length, 'person', 'people')}</Label><Stack>
    <Rows>{s.members.map((m) => { const known = people.find((p) => p.account === m.account), own = m.account === who.account; return <Person key={m.account} you={own} id={known?.id ?? m.account} src={faceOf(m.account)} name={own ? `${m.name} (you)` : names.full(m.account)} detail={ROLE[m.role]} href={own || runs || !known ? undefined : `/people/${known.id}`} onOpen={runs && !own ? () => set(m) : undefined} />; })}</Rows>
    <NeedsConnection>Changing who’s in a space needs a connection.</NeedsConnection>
    <Line>{runs && !guest && <Button disabled={away} onClick={() => set('ask')}>Invite someone</Button>}{s.role !== 'view' && <Button disabled={away} onClick={() => set('name')}>Rename</Button>}<Button disabled={away} onClick={() => set('leave')}>Leave</Button>{runs && <Button kind="bad" disabled={away} onClick={() => set('close')}>Close it</Button>}</Line>
    {open && <MemberSheet of={s} all={all} open={open} onLeft={onLeft} onClose={() => set('')} />}</Stack></div>;
}
/** The sheet for it, over whichever page asked. */
export function MemberSheet({ of: s, all, open, onLeft, onClose }: { of: Space; all: Space[]; open: Opens; onLeft: () => void; onClose: () => void }) {
  return open === 'ask' ? <Invite space={s.id} spaces={all} onClose={onClose} /> : open === 'name' ? <Rename of={s} onClose={onClose} /> : <InSpace of={s} what={open} onClose={onClose} onLeft={onLeft} />;
}
/** What's asked before somebody leaves it, closes it or changes what another may do. The iPhone app's own page opens these as well (../native/spaces-page.tsx). */
export function InSpace({ of: s, what: open, onClose, onLeft }: { of: Space; what: 'leave' | 'close' | Member; onClose: () => void; onLeft: () => void }) {
  const who = me.value!, runs = s.role === 'owner', doing = useDoing(), names = useNames(), shut = onClose;
  const run = async (go: () => Promise<unknown>, said: string, left = false) => { const r = await doing.run(go); if (!r.ok) return; shut(); if (left) onLeft(); say(said); await refresh((_, x) => x === 'core'); };
  if (open === 'leave') return <Sheet of="" title={`Leave ${s.name}?`} onClose={shut} footer={<><Button onClick={shut}>Stay</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { void run(() => call('spaces.leave', { params: { id: s.id, account: who.account } }), `You’ve left ${s.name}`, true); }}>Leave</Button></>}>
      <Text>{s.members.length < 2 ? 'There’s no one else in it, so it closes, and what you put in it comes back to you.' : `You won’t see what’s in it any more. What you added for everyone stays${runs && s.members.filter((m) => m.role === 'owner').length < 2 ? ', and someone else runs it from now on' : ''}.`}</Text><Trouble of={doing.error} /></Sheet>;
  if (open === 'close') return <Sheet of="" title={`Close ${s.name}?`} onClose={shut} footer={<><Button onClick={shut}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { void run(() => confirmThen(() => call('spaces.remove', { params: { id: s.id } })), `${s.name} is closed`, true); }}>Close it</Button></>}><Text>It closes for everyone. Each thing in it goes back to whoever added it, and only they’ll see it. This can’t be undone.</Text><Text tone="mut" size={2}>You’ll be asked for your passkey.</Text><Trouble of={doing.error} /></Sheet>;
  return <Sheet of="" title={names.full(open.account)} onClose={shut} footer={<Button kind="bad" disabled={!!doing.busy} onClick={() => { void run(() => call('spaces.leave', { params: { id: s.id, account: open.account } }), `${withName(names.full(open.account), 'isn’t in')} ${s.name} any more`); }}>{`Take them out of ${s.name}`}</Button>}>
      <Text>{`What ${withName(names.of(open.account), 'can do')} in ${s.name}`}</Text><Choice label={`What ${withName(names.full(open.account), 'can do')}`} value={open.role === 'view' ? 'view' : 'edit'} options={MAY} onChange={(role) => { if (role !== open.role) void run(() => call('spaces.member', { params: { id: s.id, account: open.account }, body: { role } }), `${withName(names.full(open.account), role === 'edit' ? 'can change things' : 'can only look')} now`); }} /><Text size={2} tone="mut">If you take them out, they won’t see what’s in it any more. What they added for everyone stays.</Text><Trouble of={doing.error} /></Sheet>;
}
export function Rename({ of: s, onClose }: { of: Space; onClose: () => void }) {
  const [name, set] = useState(s.name), doing = useDoing(), to = name.trim(), save = async () => { if (!to || to === s.name) return onClose(); if ((await doing.run(() => call('spaces.change', { params: { id: s.id }, body: { version: s.version, name: to } }))).ok) { onClose(); say(`It’s called ${to} now`); } await refresh((_, x) => x === 'core'); };
  return <Sheet of="" title={`Rename ${s.name}`} onClose={onClose} footer={<Button kind="go" disabled={!to || !!doing.busy} onClick={() => { void save(); }}>Save</Button>}><Field label="What’s it called?" value={name} onInput={set} maxLength={80} autoFocus onEnter={() => { void save(); }} hint="Everyone in it sees the new name." /><Trouble of={doing.error} /></Sheet>;
}
