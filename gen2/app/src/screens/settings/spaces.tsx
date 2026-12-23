// Spaces: what's shared, with whom, and who runs it. And asking someone to join.
import { useState } from 'preact/hooks';
import { Button, Choice, Detail, Empty, Field, Line, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, me, online, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { until } from '../../parts/getting-in.ts';
import { Invite } from '../../parts/invite.tsx';
import { Members, ROLE } from '../../parts/members.tsx';
import { useNow } from '../../parts/now.ts';
import { whoIsIn } from '../../parts/rights.ts';
import { Gone, NeedsConnection, Ready } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';

type Query = { query: Record<string, string> };
const again = () => refresh((_, s) => s === 'core');

export function Spaces() {
  const all = useRoute('spaces.list', {}), guest = me.value?.role === 'guest', [making, make] = useState(false);
  return <Ready of={all} what="Your spaces">{({ spaces }) => {
    const shared = spaces.filter((s) => s.kind !== 'private');
    return <Stack>{shared.length ? <Rows>{shared.map((s) => <Row key={s.id} title={s.name} detail={whoIsIn(s, me.value!.account)} href={`/settings/spaces?space=${s.id}`} end={ROLE[s.role]} />)}</Rows> : <Empty title="You don’t share anything yet">{guest ? 'When someone adds you to a space, it shows here.' : 'Make a space for your household, or for a group like a club or a trip.'}</Empty>}
      <NeedsConnection>Changing a space needs a connection.</NeedsConnection>{!guest && <Button kind={shared.length ? undefined : 'go'} wide disabled={!online.value} onClick={() => make(true)}>Make a space</Button>}{making && <Make onClose={() => make(false)} />}</Stack>;
  }}</Ready>;
}
/** One of them, under its own name. */
export function OneSpace({ id }: { id: string }) {
  const all = useRoute('spaces.list', {}); return <Ready of={all} what="That space">{({ spaces }) => { const s = spaces.find((x) => x.id === id && x.kind !== 'private'); return s ? <Detail title={s.name} lead={whoIsIn(s, me.value!.account)}><Line gap={2}><Button href="/settings/spaces" glyph="back">All spaces</Button><Button href={`/space/${s.id}`}>{`Open ${s.name}`}</Button></Line><Members key={s.id} of={s} all={spaces} onLeft={() => go('/settings/spaces', { replace: true })} /></Detail> : <Gone what="That space" href="/settings/spaces" back="See your spaces" />; }}</Ready>;
}
function Make({ onClose }: { onClose: () => void }) {
  const [name, set] = useState(''), [kind, choose] = useState<'household' | 'group'>('household'), doing = useDoing();
  const make = async () => { if (!name.trim()) return; const r = await doing.run(() => call('spaces.make', { body: { name: name.trim(), kind } })); if (!r.ok) return; void again(); onClose(); say(`${name.trim()} is made. Now ask someone in.`); go(`/settings/spaces?space=${r.got.space.id}`); };
  return <Sheet title="Make a space" onClose={onClose} footer={<Button kind="go" disabled={!name.trim() || !!doing.busy} onClick={() => { void make(); }}>Make it</Button>}><Field label="What’s it called?" value={name} onInput={set} maxLength={80} autoFocus placeholder={kind === 'household' ? 'Home' : 'Ride club'} onEnter={() => { void make(); }} />
    <Choice label="What kind of space it is" value={kind} onChange={choose} options={[{ value: 'household', label: 'Household' }, { value: 'group', label: 'Group' }]} /><Text size={2} tone="mut">{kind === 'household' ? 'For the people you live with: meals, bins, bills and trips.' : 'For a club, a team, a class or a trip.'}</Text><Trouble of={doing.error} /></Sheet>;
}
/* ---- invitations ---- */
const STATE = { open: 'Waiting', used: 'Joined', expired: 'Ran out' };
export function Invitations({ query }: Query) {
  const guest = me.value?.role === 'guest', all = useRoute('invite.list', guest ? null : {}), { now, zone } = useNow(), [asking, ask] = useState(!!query.space && !guest), [back, take] = useState<{ id: string; name?: string } | null>(null), doing = useDoing(), { spaces } = useSpaces();
  if (guest) return <Empty title="Guests can’t invite people">Ask whoever invited you to ask someone else in.</Empty>;
  const cancel = async (id: string, name: string) => { if ((await doing.run(() => call('invite.cancel', { params: { id } }))).ok) { take(null); await refresh((n) => n === 'invite.list'); say(`${name} is taken back`); } };
  const shut = () => { ask(false); if (query.space) go('/settings/invitations', { replace: true }); };
  return <Stack><Button kind="go" wide onClick={() => ask(true)}>Invite someone</Button>
    <Ready of={all} what="Your invitations" empty={(d) => !d.invites.length} none={<Text tone="mut" size={2}>The ones you send show here until they’re used.</Text>}>{({ invites }) => <Rows>{invites.map((i) => { const name = i.name ?? 'An invitation'; return <Row key={i.id} title={name} detail={`${i.role === 'guest' ? 'Guest. ' : ''}${i.state === 'open' ? until(i.expires, now, zone) : STATE[i.state]}`} end={i.state === 'open' ? <Button disabled={!!doing.busy} label={`Take back: ${name}`} onClick={() => { doing.clear(); take({ id: i.id, name: i.name ?? undefined }); }}>Take back</Button> : undefined} />; })}</Rows>}</Ready>
    {back && <Sheet title="Take the invitation back?" onClose={() => take(null)} footer={<><Button onClick={() => take(null)}>Leave it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void cancel(back.id, `The invitation${back.name ? ` for ${back.name}` : ''}`); }}>{doing.busy ? 'Taking it back' : 'Take it back'}</Button></>}><Text>{`The link stops working at once, and can’t be used again. You can send ${back.name ?? 'them'} another.`}</Text><Trouble of={doing.error} /><NeedsConnection /></Sheet>}
    {asking && <Invite space={query.space} spaces={spaces} onClose={shut} />}</Stack>;
}
