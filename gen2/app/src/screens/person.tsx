// One person, whole: how to reach them, what you've said to each other, what you're doing together and what you share. Their
// record may come from several address books; it's put together as it's read, and joining two can be undone.
import { useState } from 'preact/hooks';
import { Avatar, Button, Card, Detail, Facts, Field, Label, Line, Person as PersonRow, Row, Rows, Sheet, Source, Text, Thing, say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { friends, live, pictureOf, requests, rows, standing } from '../chat.ts';
import { home } from '../chat/home.ts';
import { call, did, failed, items, me, online, refresh, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { Block, theirs, unblock, useBlocked } from '../parts/chats-here.tsx';
import { askThem } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { ItemRow, isOpen } from '../parts/item.tsx';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import Report from '../parts/report.tsx';
import { Gone, Ready } from '../parts/state.tsx';
import { LOOKS, aboutNow, chatHref, dialled, isWith, joinable, lineSaid, type MailRow } from '../parts/talk.ts';
import { useSpaces, useWhyNot } from '../parts/where.tsx';
import { Because, History } from '../parts/why.tsx';
import { useMayMail } from '../parts/may-mail.tsx';
import { ago, birthdayName, count, dayName, listOf } from '../parts/words.ts';
import { go, type ScreenProps } from '../router.ts';

type Them = Extract<Item, { type: 'person' }>;
export default function Person({ params }: ScreenProps) {
  const of = useRoute('people.get', { params: { id: params.id! } }), { data } = of; if (of.error?.code === 'not_found' && !data) return <Gone what="This person" href="/people" back="Go to People" why="They may have been removed, or they aren’t shared with you any more." />;
  return <Ready of={of} what="Their page" lines={5}>{(d) => d.person.type !== 'person' ? <Gone what="This person" href="/people" back="Go to People" why="They may have been removed, or they aren’t shared with you any more." /> : <Whole them={d.person} plans={d.plans} shared={d.shared} before={d.activity} birthday={d.birthday} elsewhere={d.elsewhere} like={d.like} gen1={d.gen1} />}</Ready>;
}
type Got = { them: Them; plans: Parameters<typeof ItemRow>[0]['of'][]; shared: Parameters<typeof ItemRow>[0]['of'][]; before: Parameters<typeof ItemRow>[0]['of'][]; birthday: { date: string; turns?: number } | null; elsewhere?: { space: string; emails: string[]; phones: string[]; address?: string }[]; like?: { id: string; name: string; goesBy: string; shares: string[] }; gen1?: string };
function Whole({ them, plans, shared, before, birthday, elsewhere = [], like, gen1 }: Got) {
  const clock = useNow(), d = them.data, name = them.title || 'Someone', first = d.kind === 'business' ? name : name.split(' ')[0]!, own = me.value, mayMail = useMayMail(), fixed = useWhyNot(them), { spaces, nameOf } = useSpaces(), history = useRoute('journal.list', them.source === 'gen1-chat' || them.id === d.account ? null : { query: { item: them.id, limit: 20 } });
  const [sheet, set] = useState<'' | 'edit' | 'save' | 'join' | 'remove' | 'block' | 'report'>(''), here = home.value === 'here', of = { account: d.account, gen1 }, friend = friends.value.find((f) => isWith(f, of)), row = rows.value?.find((r) => r.kind === 'friend' && isWith(r, of)), blocks = useBlocked(), /* (or who they were, while they're only in the older InFlite) */ inChat = friend?.account ?? d.account ?? row?.people?.[0]?.account, blocked = !!inChat && blocks.has(inChat), { data: keys } = useRoute('keys.of', !here && d.account && !friend && live.value ? { params: { account: d.account }, query: { chat: 'yes' } } : null, { fresh: 60e3 }), asked = requests.value.find((r) => r.dir === 'out' && (here ? isWith(r, of) : r.handle === keys?.chat)), wants = here && requests.value.some((r) => r.dir === 'in' && isWith(r, of));
  const mails = [useMail(!mayMail ? undefined : d.emails[0]), useMail(!mayMail ? undefined : d.emails[1]), useMail(!mayMail ? undefined : d.emails[2])].flatMap((m) => m ?? []).filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i).sort((a, b) => a.at < b.at ? 1 : -1), both = d.account ? spaces.filter((s) => s.kind !== 'private' && s.members.some((m) => m.account === d.account)) : [];
  const made = them.id === d.account || them.source === 'gen1-chat', rides = before.filter((x) => x.type === 'activity'), rest = before.filter((x) => x.type !== 'activity'), canChat = !!friend && live.value && !blocked, canAsk = !friend && !blocked && live.value && (here ? !!d.account && d.account !== own?.account : !!keys?.chat), known = !!d.account && d.account !== own?.account && (both.length > 0 || !!friend), ways = canChat || canAsk || blocked || (mayMail && !!d.emails[0]) || !!d.phones[0], lead = birthday && dayName(birthday.date, clock.today).match(/^(Today|Tomorrow)$/)?.[0];
  const again = () => refresh((n) => n.startsWith('people.')), [joining, wait] = useState(false), [busy, setBusy] = useState(false), can = online.value && !busy, does = async (f: () => Promise<unknown>) => { if (busy) return; setBusy(true); try { await f(); } catch (e) { say(failed(e).message); } setBusy(false); }, same = async () => { wait(true); try { await joinThem(them, like!, again); } catch (e) { say(failed(e).message); } wait(false); }, title = <Line gap={3}><Avatar size="large" id={them.id} name={name} src={faceOf(d.account) ?? pictureOf(friend?.avatar)} group={d.kind === 'business'} /><span>{name}</span></Line>;
  const facts: [string, string][] = [...(birthday || d.birthday ? [['Birthday', `${d.birthday ? birthdayName(d.birthday) : ''}${birthday?.turns ? `, turning ${birthday.turns}` : ''}`] as [string, string]] : []), ...(friend?.place ? [['Where they are', friend.place] as [string, string]] : []), ...(friend && (friend.handle || friend.verified || !blocked) ? [['In Chat', [friend.handle && `@${friend.handle}`, friend.verified && 'checked'].filter(Boolean).join(', ') || 'You can chat'] as [string, string]] : []), ...(both.length ? [['On InFlite', `${both[0]!.members.find((m) => m.account === d.account)!.name}, in ${listOf(both.map((s) => s.name))}`] as [string, string]] : []), ...(d.notes ? [['Your notes', d.notes] as [string, string]] : [])];
  return <Detail title={title} lead={lead ? `Birthday ${lead.toLowerCase()}` : blocked ? 'You’ve blocked them' : friend ? aboutNow(friend, clock) || undefined : d.kind === 'business' ? 'Business' : undefined}
    main={ways && <>{canChat && <Button kind="go" glyph="chat" href={chatHref(friend.id)}>Chat</Button>}{canAsk && (asked ? <><Text size={2} tone="mut" as="span">Asked to chat. They haven’t answered yet.</Text>{here && <Button disabled={!can} onClick={() => { void does(async () => { await (await theirs()).unask(asked.id); say('Taken back'); }); }}>Take it back</Button>}</> : <Button glyph="chat" kind={wants ? 'go' : undefined} disabled={here && !can} onClick={() => { void does(() => askThem(d.account!, first)); }}>{wants ? `Chat with ${first}` : 'Ask to chat'}</Button>)}{blocked && <Button disabled={!can} onClick={() => { void does(() => unblock(inChat!, name)); }}>Unblock</Button>}
      {mayMail && d.emails[0] && <Button glyph="mail" href={`/mail/new?to=${encodeURIComponent(d.emails[0])}`}>Mail</Button>}{d.phones[0] && <Button href={`tel:${dialled(d.phones[0])}`} label={`Call ${name}`}>Call</Button>}</>}
    more={[made ? { label: 'Keep their details', glyph: 'edit', onPick: () => set('save') } : { label: 'Change their details', glyph: 'edit', onPick: () => fixed ? say(fixed) : set('edit') }, { label: 'They’re also someone else here', glyph: 'link', onPick: () => set('join') }, ...(here && inChat && inChat !== own?.account && !blocked ? [{ label: 'Block them', glyph: LOOKS.block, onPick: () => online.value ? set('block') : say('Blocking someone needs a connection.') }] : []), ...(known ? [{ label: 'Report this person', glyph: LOOKS.report, onPick: () => set('report') }] : []), ...(made ? [] : [{ label: 'Remove them', glyph: 'bin' as const, onPick: () => fixed ? say(fixed) : set('remove') }])]}>
    <Because item={them} onUndone={again} />
    {like && <Card title="Is this the same person?" actions={<Button disabled={joining} onClick={() => { void same(); }}>They’re the same person</Button>}><Text size={2}>{`${made ? `You already have a ${like.name} in your people.` : `Someone who goes by ${like.goesBy} is in ${listOf(like.shares.map(nameOf))} with you.`} Anyone can choose the name they go by, so say so only if you know it’s them. If not, leave this.`}</Text></Card>}
    {(row && (friend || here) || mails.length > 0) && <div><Label>What you’ve said</Label><Rows>{row && (friend || here) && <Thing title="Chat" glyph="chat" detail={lineSaid(row, blocked)} end={row.at ? ago(row.at, clock.now, clock.zone) : <Source sealed>Sealed</Source>} unread={row.unread} href={chatHref(row.id)} on={isOpen(chatHref(row.id))} />}
      {mails.slice(0, 5).map((t) => <Thing key={t.id} title={t.subject || 'No subject'} glyph="mail" detail={t.preview} end={ago(t.at, clock.now, clock.zone)} unread={t.unread ? 1 : undefined} href={`/people/mail/${encodeURIComponent(t.id)}`} />)}</Rows></div>}
    {plans.length > 0 && <div><Label>{`Coming up with ${first}`}</Label><Rows>{plans.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {rides.length > 0 && <div><Label>Rides together</Label><Rows>{rides.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {(both.length > 0 || shared.length > 0) && <div><Label>{`Shared with ${first}`}</Label><Rows>{both.map((s) => <PersonRow key={s.id} id={s.id} group name={s.name} detail={`${s.kind === 'household' ? 'Household' : 'Group'}, ${count(s.members.length, 'person', 'people')}`} href={`/space/${s.id}`} />)}{shared.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {(d.phones.length > 0 || d.emails.length > 0 || d.address || elsewhere.length > 0) && <div><Label>How to reach them</Label><Rows>{d.phones.map((p) => <Row key={p} title={p} end="Call" href={`tel:${dialled(p)}`} />)}{d.emails.map((e) => <Row key={e} wrap title={e} end={mayMail ? 'Mail' : undefined} href={!mayMail ? `mailto:${e}` : `/mail/new?to=${encodeURIComponent(e)}`} />)}{d.address && <Row wrap title={d.address} end="Address" />}{elsewhere.flatMap((o) => [...o.phones, ...o.emails, ...(o.address ? [o.address] : [])].map((x) => <Row key={`${o.space} ${x}`} wrap title={x} detail={`Written in ${nameOf(o.space)}, not by you`} />))}</Rows></div>}
    {facts.length > 0 && <Facts items={facts} />}
    {rest.length > 0 && <div><Label>Before now</Label><Rows>{rest.map((x) => <ItemRow key={x.id} of={x} />)}</Rows></div>}
    {!canChat && !row && !mails.length && !plans.length && !shared.length && !both.length && !d.emails.length && !d.phones.length && <Text tone="mut">{`There’s only ${first}’s name here so far. Add a number, an address or a birthday, and what you do together will gather on this page.`}</Text>}
    {(gen1 || here && friend) && !live.value && standing.value !== 'opening' && <Text size={2} tone="mut">{`Your chat with ${first} can’t be opened just now. People says why.`}</Text>}
    {history.data && <History entries={history.data.entries} onUndone={again} />}
    {sheet === 'edit' && <AddSheet item={them} onClose={() => set('')} onDone={again} />}{sheet === 'save' && <AddSheet kind="person" over={{ title: name }} onClose={() => set('')} onDone={again} />}{sheet === 'join' && <Join them={them} onClose={() => set('')} onDone={again} />}
    {sheet === 'block' && <Block account={inChat!} name={name} onClose={() => set('')} />}
    {sheet === 'report' && <Report of={{ kind: 'person', account: d.account!, name }} onClose={() => set('')} />}
    {sheet === 'remove' && <Sheet title={`Remove ${name}?`} onClose={() => set('')} footer={<><Button onClick={() => set('')}>Keep them</Button><Button kind="bad" onClick={() => { try { const c = items.remove(them.id); set(''); go('/people', { replace: true }); did(removedSaid(name), c); } catch (e) { set(''); say(failed(e).message); } }}>Remove</Button></>}><Text>{`Their details go in the Bin for 30 days. ${gen1 ? 'Your chat stays, and so do plans they’re in.' : 'Plans they’re in stay.'}`}</Text></Sheet>}</Detail>;
}
function useMail(address: string | undefined): MailRow[] | undefined { return useRoute('mail.list', address ? { query: { person: address, limit: 5 } } : null, { fresh: 30e3 }).data?.threads; }

async function joinThem(them: Them, one: { id: string; name: string }, done: () => void) {
  const { item, journal } = await call('people.join', { params: { id: them.id }, body: { with: one.id } }); if (item.id !== them.id) go(`/people/${encodeURIComponent(item.id)}`, { replace: true });
  done(); say(`${them.title === one.name ? `${them.title} is` : `${listOf([them.title, one.name])} are`} one person now`, () => { void putBack(journal).then(done); });
}
/** Two records of one person, made one. */
function Join({ them, onClose, onDone }: { them: Them; onClose: () => void; onDone: () => void }) {
  const [q, set] = useState(''), [one, pick] = useState<{ id: string; name: string; account?: string } | null>(null), [error, no] = useState(''), [busy, wait] = useState(false), { data } = useRoute('people.list', {}, { fresh: 60e3 }), all = joinable(data?.people ?? [], them.id, them.title, them.data.kind, q).slice(0, 8);
  const join = async () => { wait(true); no(''); try { await joinThem(them, one!, onDone); onClose(); } catch (e) { no(failed(e).message); wait(false); } };
  return <Sheet title={`Who else is ${them.title}?`} onClose={onClose} footer={<Button kind="go" disabled={!one || busy} onClick={() => { void join(); }}>{one ? `They’re the same person` : 'Choose who'}</Button>}><Text>If they’re here twice, choose the other one. Both records are kept, and you can undo it.</Text>
    {one ? <Rows><PersonRow id={one.id} name={one.name} src={faceOf(one.account)} end={<Button onClick={() => pick(null)}>Someone else</Button>} /></Rows> : <><Field label="Find them" type="search" value={q} onInput={set} />{all.length > 0 ? <Rows>{all.map((p) => <PersonRow key={p.id} id={p.id} name={p.name} src={faceOf(p.account)} detail={p.detail} group={p.kind === 'business'} onOpen={() => pick(p)} />)}</Rows> : data && <Text tone="mut" size={2}>{q ? 'Nobody here is called that.' : 'There’s nobody else to choose.'}</Text>}</>}{error && <Text tone="bad" live>{error}</Text>}</Sheet>;
}
