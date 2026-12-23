// Everyone, once: what's been said lately, whether in Chat or by mail, then what's shared with you, birthdays, and everyone
// you know. Chats are opened on this device and mail is read by InFlite, and a line always says which it is.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Empty, Field, Label, Menu, Person, RoundButton, Rows, Stack, Text, Thing, Title, Waiting } from '@inflite/ui';
import { live, pictureOf, rows, searchChats, standing } from '../chat.ts';
import { useRoute } from '../data.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { Me } from '../parts/me.tsx';
import { AddSheet } from '../parts/add.tsx';
import { ChatsAway, NewChat, NewGroup, Requests } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { isOpen } from '../parts/item.tsx';
import { useNow } from '../parts/now.ts';
import { useSettled } from '../parts/pick.tsx';
import { Failed, MissingSources, More, NoMatch, Older } from '../parts/state.tsx';
import { birthdays, chatHref, conversations, proved, waitingSaid, type Conversation, type Listed, type SearchHit } from '../parts/talk.ts';
import { useWhose, type Whose } from '../parts/whose.ts';
import { ago } from '../parts/words.ts';
import { go, useBeside, type ScreenProps } from '../router.ts';

const FEW = 20;
export default function People({ pane }: ScreenProps) {
  const clock = useNow(), mails = useMayMail(), known = useRoute('people.list', {}), mail = useRoute('mail.list', mails ? { query: { limit: 50 } } : null), whose = useWhose(), { emails } = whose, everyone = known.data?.people ?? [];
  const [adding, add] = useState<'' | 'chat' | 'group' | 'person'>(''), [q, find] = useState<string | null>(null), [most, show] = useState(FEW), [all, showAll] = useState(FEW);
  const talks = useMemo(() => conversations(rows.value ?? [], mail.data?.threads ?? [], everyone, emails, clock), [rows.value, mail.data, known.data, emails, clock.now, clock.zone]);
  const face = facesOf(everyone, whose), near = birthdays(everyone), shared = known.data?.shared ?? [], opening = !talks.length && (standing.value === 'opening' || mail.waiting), asking = standing.value === 'ready' || standing.value === 'offline';
  // (what was said last is shown beside it, still marked as new until it's opened; or someone, when nobody's written)
  const newest = talks.toSorted((a, b) => b.at - a.at)[0], someone = shared[0] ? hrefOf(shared[0]) : everyone[0] ? `/people/${encodeURIComponent(everyone[0].id)}` : null;
  useBeside(newest ? newest.href : opening || known.waiting ? undefined : someone, (was) => talks.some((t) => t.href === was), mail.stale || standing.value === 'opening');
  const title = !pane && <Title title="People" detail={waitingSaid(talks) || undefined} sections={[{ label: 'Bin', glyph: 'bin', href: '/bin?kind=person', aside: true }]} end={<><RoundButton glyph={q === null ? 'search' : 'close'} kind="plain" label={q === null ? 'Find someone or something said' : 'Stop looking'} expanded={q !== null} onClick={() => find(q === null ? '' : null)} />
    <Menu label="Start something" glyph="plus" items={[...(standing.value === 'none' ? [] : [{ label: 'A chat', glyph: 'chat' as const, onPick: () => add('chat') }, { label: 'A group', glyph: 'people' as const, onPick: () => add('group') }]), ...(!mails ? [] : [{ label: 'A mail', glyph: 'mail' as const, href: '/mail/new' }]), { label: 'Someone new', glyph: 'plus', onPick: () => add('person') }]} /><Me /></>} />;
  return <Stack>{title}{q !== null ? <Find q={q} onInput={find} mails={mails} talks={talks} whose={whose} face={face} /> : <>
    <ChatsAway />{mails && mail.error && !mail.data && mail.error.code !== 'offline' && <Failed error={mail.error} what="Your mail" onRetry={() => { void mail.refresh(); }} />}{mail.data && <Older of={mail} />}<MissingSources all={mail.data?.missing} />{asking && <Requests />}
    {opening ? <Waiting lines={4} label="Opening your messages" /> : talks.length > 0 ? <Stack gap={3}><Rows>{talks.slice(0, most).map((t) => <Talk key={t.key} of={t} face={face(t)} />)}</Rows>{talks.length > most && <More next="more" onMore={() => show(most + 40)} />}</Stack>
      : known.data && everyone.length > 0 && <Text tone="mut" size={2}>Nobody’s written lately. {mails ? 'Chats and mail' : 'Chats'} will be here, newest first.</Text>}
    {shared.length > 0 && <div><Label>Shared with you</Label><Rows>{shared.slice(0, 8).map((x) => x.type === 'person' ? <Person key={x.id} id={x.id} name={x.title || 'Untitled'} src={faceOf(everyone.find((p) => p.id === x.id)?.account)} group={x.kind === 'business'} detail={x.detail} end={x.end} href={hrefOf(x)} on={isOpen(hrefOf(x))} /> : <Thing key={x.id} glyph={glyphOf(x)} title={x.title || 'Untitled'} detail={x.detail} end={x.end} href={hrefOf(x)} on={isOpen(hrefOf(x))} sealed={x.sealed} />)}</Rows></div>}
    {near.length > 0 && <div><Label>Birthdays soon</Label><Rows>{near.map((p) => <One key={p.id} of={p} />)}</Rows></div>}
    {known.data ? everyone.length > 0 ? <div><Label>Everyone</Label><Stack gap={3}><Rows>{everyone.slice(0, all).map((p) => <One key={p.id} of={p} />)}</Rows>{everyone.length > all && <More next="more" onMore={() => showAll(all + 100)} />}</Stack></div>
      : !talks.length && !opening && <Empty title="Nobody’s here yet" action={<Button kind="go" onClick={() => add('person')}>Add someone</Button>}>Add the people you see, call and write to. Their birthdays, plans and messages come together on their own page.</Empty>
      : known.error ? <Failed error={known.error} what="The people you know" onRetry={() => { void known.refresh(); }} /> : <Waiting lines={3} label="Opening the people you know" />}</>}
    {adding === 'chat' && <NewChat onClose={() => add('')} />}{adding === 'group' && <NewGroup onClose={() => add('')} />}{adding === 'person' && <AddSheet kind="person" onClose={() => add('')} onDone={(id) => go(`/people/${encodeURIComponent(id)}`)} />}</Stack>;
}
const One = ({ of: p }: { of: Listed }) => { const href = `/people/${encodeURIComponent(p.id)}`; return <Person id={p.id} name={p.name} src={faceOf(p.account)} group={p.kind === 'business'} detail={p.detail} href={href} on={isOpen(href)} />; };
/** Whose photo goes by a line, by whoever it's with. (The one from the older Chat is only for someone with none here, and neither is by a letter that isn't proved.) */
const facesOf = (all: Listed[], whose: Whose) => { const by = new Map(all.map((p) => [p.id, p.account])); return (t: Conversation | undefined) => !t || (t.letter && !proved(t.letter)) ? undefined : (t.group ? undefined : t.letter ? whose.face(t.letter) : faceOf(by.get(t.key))) ?? pictureOf(t.avatar); };
/** A line says how it came: a time for a chat, "Mail" for mail. Unread takes the time's place, never the word's. */
const Talk = ({ of: t, face }: { of: Conversation; face?: string }) => <Person id={t.key} name={t.name} group={t.group} src={face} detail={t.detail} end={t.via === 'mail' || !t.unread ? t.end : undefined} unread={t.unread} href={t.href} on={isOpen(t.href)} />;

/** Looking for someone, or for something that was said. Chats are only looked through here, on this device. */
function Find({ q, onInput, mails, talks, whose, face }: { face: ReturnType<typeof facesOf>; q: string; onInput: (q: string) => void; mails: boolean; talks: Conversation[]; whose: Whose }) {
  const s = useSettled(q.trim()), on = s.length > 1, clock = useNow(), people = useRoute('people.list', on ? { query: { q: s } } : null, { keep: false, hold: true }), mail = useRoute('mail.list', on && mails ? { query: { q: s, limit: 10 } } : null, { keep: false, hold: true }), [said, set] = useState<SearchHit[]>([]);
  useEffect(() => { if (!on) return set([]); let here = true; void searchChats(s).then((x) => { if (here) set(x); }); return () => { here = false; }; }, [s, live.value]);
  const found = on ? people.data?.people ?? [] : [], groups = on ? talks.filter((t) => t.group && t.via === 'chat' && t.name.toLowerCase().includes(s.toLowerCase())) : [], threads = on && mails ? mail.data?.threads ?? [] : [], busy = on && (people.waiting || mail.waiting), hits = on ? said : [];
  return <><Field label="Find someone, or something they said" hideLabel type="search" value={q} onInput={onInput} placeholder="A name, a number or a few words" />
    {!on ? <Text tone="mut" size={2}>Chats are looked through on this device, so only what’s been opened here can be found.</Text> : <>
      {(found.length > 0 || groups.length > 0) && <div><Label>People</Label><Rows>{groups.map((t) => <Talk key={t.key} of={t} face={face(t)} />)}{found.slice(0, 12).map((p) => <One key={p.id} of={p} />)}</Rows></div>}
      {hits.length > 0 && <div><Label>In your chats</Label><Rows>{hits.map((h) => { const t = rows.value?.find((r) => r.id === h.chatId); return <Person key={h.token} id={h.chatId} name={t?.name ?? h.title} group={t?.kind === 'group'} src={face(talks.find((x) => x.via === 'chat' && x.id === h.chatId)) ?? pictureOf(t?.avatar)} detail={h.sub} end={ago(h.at, clock.now, clock.zone)} href={chatHref(h.chatId, t?.kind === 'group')} />; })}</Rows></div>}
      {threads.length > 0 && <div><Label>In your mail</Label><Rows>{threads.map((t) => <Person key={t.id} id={whose.of(t.address)?.id ?? (t.address || t.id)} src={whose.face(t)} group={whose.of(t.address)?.kind === 'business'} name={t.from || t.address} detail={t.subject || t.preview} end={ago(t.at, clock.now, clock.zone)} href={`/people/mail/${encodeURIComponent(t.id)}`} />)}</Rows></div>}
      {mails && mail.error && !mail.data && <Text tone="mut" size={2}>{`Your mail couldn’t be looked through. ${mail.error.message}`}</Text>}
      {busy && !found.length && !hits.length && !threads.length ? <Waiting lines={2} label="Looking" /> : !found.length && !groups.length && !hits.length && !threads.length && <NoMatch words={s} />}</>}</>;
}
