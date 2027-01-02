// Everyone, once: what's been said lately, whether in Chat or by mail, then what's shared with you, birthdays, and everyone
// you know. Chats are opened on this device and mail is read by InFlite, and a line always says which it is.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Empty, Field, Hidden, Label, Line, Menu, Person, RoundButton, Rows, Stack, Text, Thing, Title, Waiting } from '@inflite/ui';
import { ChatLine, Matched } from '@inflite/ui/more/people.tsx';
import { live, pictureOf, requests, rows, searchChats, standing } from '../chat.ts';
import { home } from '../chat/home.ts';
import { load, me, useRoute } from '../data.ts';
import { lettersLeft } from '../parts/letters-left.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { Me } from '../parts/me.tsx';
import { AddSheet } from '../parts/add.tsx';
import { ChatMenu, useBlocked } from '../parts/chats-here.tsx';
import { ChatsAway, NewChat, NewGroup, Requests } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { isOpen } from '../parts/item.tsx';
import { useNow } from '../parts/now.ts';
import { OnItsWay } from '../parts/on-its-way.tsx';
import { useSettled } from '../parts/pick.tsx';
import { Failed, MissingSources, More, NoMatch, Older } from '../parts/state.tsx';
import { birthdays, chatHref, chatsNamed, conversations, inBits, isNew, letterSaid, lookingBackSaid, proved, waitingSaid, wholeLine, type Conversation, type Listed, type SearchHit } from '../parts/talk.ts';
import { useWhose, type Whose } from '../parts/whose.ts';
import { ago, count } from '../parts/words.ts';
import { go, useBeside, type ScreenProps } from '../router.ts';

const FEW = 20;
export default function People({ pane, query }: ScreenProps) {
  const clock = useNow(), mails = useMayMail(), known = useRoute('people.list', {}), mail = useRoute('mail.list', mails ? { query: { limit: 50 } } : null), whose = useWhose(), { emails } = whose, everyone = known.data?.people ?? [], here = home.value === 'here', blocked = useBlocked();
  const [adding, add] = useState<'' | 'chat' | 'group' | 'person'>(''), [q, find] = useState<string | null>(null), [most, show] = useState(FEW), [all, showAll] = useState(FEW), [doing, does] = useState<string | null>(null);
  // (`?find`: from the iPhone app's own page for this, which is what's gone back to)
  useEffect(() => { if (query.find !== undefined) find(query.find); }, [query.find]);
  const talks = useMemo(() => conversations(rows.value ?? [], mail.data?.threads ?? [], everyone, emails, clock, blocked), [rows.value, mail.data, known.data, emails, clock.now, clock.zone, blocked]), menu = talks.find((t) => t.chat && t.key === doing);
  const face = facesOf(everyone, whose), near = birthdays(everyone), shared = known.data?.shared ?? [], opening = !talks.length && (standing.value === 'opening' || mail.waiting), asking = standing.value === 'ready' || standing.value === 'offline' || here && live.value;
  // (what was said last is shown beside it, still marked as new until it's opened; or someone, when nobody's written)
  const newest = talks.filter((t) => !t.blocked).toSorted((a, b) => b.at - a.at)[0], someone = shared[0] ? hrefOf(shared[0]) : everyone[0] ? `/people/${encodeURIComponent(everyone[0].id)}` : null;
  useBeside(newest ? newest.href : opening || known.waiting ? undefined : someone, (was) => talks.some((t) => t.href === was), mail.stale || standing.value === 'opening');
  const title = !pane && <Title title="People" detail={waitingSaid(talks, lettersLeft(mail.data, clock.now)) || undefined} sections={[{ label: 'Bin', glyph: 'bin', href: '/bin?kind=person', aside: true }]} end={<><RoundButton glyph={q === null ? 'search' : 'close'} kind="plain" label={q === null ? 'Find someone or something said' : 'Stop looking'} expanded={q !== null} onClick={() => { find(q === null ? '' : null); if (q !== null && query.find !== undefined) go('/people', { replace: true }); }} />
    <Menu label="Start something" glyph="plus" items={[...(standing.value === 'none' ? [] : [{ label: 'A chat', glyph: 'chat' as const, onPick: () => add('chat') }, { label: 'A group', glyph: 'people' as const, onPick: () => add('group') }]), ...(!mails ? [] : [{ label: 'A mail', glyph: 'mail' as const, href: '/mail/new' }]), { label: 'Someone new', glyph: 'plus', onPick: () => add('person') }]} /><Me /></>} />;
  return <Stack>{title}{q !== null ? <Find q={q} onInput={find} mails={mails} talks={talks} everyone={everyone} whose={whose} face={face} /> : <>
    <ChatsAway />{mails && mail.error && !mail.data && mail.error.code !== 'offline' && <Failed error={mail.error} what="Your mail" part="mail" onRetry={() => { void mail.refresh(); }} />}{mail.data && <Older of={mail} part="mail" />}<MissingSources all={mail.data?.missing} />{asking && <Requests />}
    {opening ? <Waiting lines={4} label="Opening your messages" /> : talks.length > 0 ? <Stack gap={3}><Rows>{talks.slice(0, most).map((t) => <Talk key={t.key} of={t} face={face(t)} here={here} onMore={does} />)}</Rows>{talks.length > most && <More next="more" onMore={() => show(most + 40)} />}</Stack>
      : known.data && everyone.length > 0 && <Text tone="mut" size={2}>Nobody’s written lately. {mails ? 'Chats and mail' : 'Chats'} will be here, newest first.</Text>}
    {shared.length > 0 && <div><Label>Shared with you</Label><Rows>{shared.slice(0, 8).map((x) => x.type === 'person' ? <Person key={x.id} id={x.id} name={x.title || 'Untitled'} src={faceOf(everyone.find((p) => p.id === x.id)?.account)} group={x.kind === 'business'} detail={x.detail} end={x.end} href={hrefOf(x)} on={isOpen(hrefOf(x))} /> : <Thing key={x.id} glyph={glyphOf(x)} title={x.title || 'Untitled'} detail={x.detail} end={x.end} href={hrefOf(x)} on={isOpen(hrefOf(x))} sealed={x.sealed} />)}</Rows></div>}
    {near.length > 0 && <div><Label>Birthdays soon</Label><Rows>{near.map((p) => <One key={p.id} of={p} />)}</Rows></div>}
    {known.data ? everyone.length > 0 ? <div><Label>Everyone</Label><Stack gap={3}><Rows>{everyone.slice(0, all).map((p) => <One key={p.id} of={p} />)}</Rows>{everyone.length > all && <More next="more" onMore={() => showAll(all + 100)} />}</Stack></div>
      : !talks.length && !opening && <OnItsWay of="diary" name="the people you know" part="gen1-people"><Empty title="Nobody’s here yet" action={here ? <Line gap={2}><Button kind={isOpen('/people/ask') || requests.value.some((r) => r.dir === 'in') ? undefined : 'go'} onClick={() => add('chat')}>Start a chat</Button><Button onClick={() => add('person')}>Add someone</Button></Line> : <Button kind="go" onClick={() => add('person')}>Add someone</Button>}>{here && 'Send a friend a link, and you can chat as soon as they open it. '}Add the people you see, call and write to. Their birthdays, plans and messages come together on their own page.</Empty></OnItsWay>
      : known.error ? <Failed error={known.error} what="The people you know" onRetry={() => { void known.refresh(); }} /> : <Waiting lines={3} label="Opening the people you know" />}</>}
    {adding === 'chat' && <NewChat onClose={() => add('')} onGroup={() => add('group')} />}{menu && <ChatMenu key={menu.key} of={menu} onClose={() => does(null)} />}{adding === 'group' && <NewGroup onClose={() => add('')} />}{adding === 'person' && <AddSheet kind="person" onClose={() => add('')} onDone={(id) => go(`/people/${encodeURIComponent(id)}`)} />}</Stack>;
}
const One = ({ of: p }: { of: Listed }) => { const href = `/people/${encodeURIComponent(p.id)}`; return <Person id={p.id} name={p.name} src={faceOf(p.account)} group={p.kind === 'business'} detail={p.detail} href={href} on={isOpen(href)} />; };
/** Whose photo goes by a line, by whoever it's with. (The one from the older Chat is only for someone with none here, and neither is by a letter that isn't proved.) */
export const facesOf = (all: Listed[], whose: Whose) => { const by = new Map(all.map((p) => [p.id, p.account])); return (t: Conversation | undefined) => !t || (t.letter && !proved(t.letter)) ? undefined : (t.group ? undefined : t.letter ? whose.face(t.letter) : faceOf(by.get(t.key))) ?? pictureOf(t.avatar); };
/** A line says how it came: a time for a chat, "Mail" for mail. Unread takes the time's place, never the word's. */
const Talk = ({ of: t, face, here, onMore }: { of: Conversation; face?: string; here?: boolean; onMore?: (key: string) => void }) => {
  const chat = t.via === 'chat' ? t.chat : undefined; if (!here) return <Person id={t.key} name={t.name} group={t.group} src={face} detail={t.detail} end={t.via === 'mail' || !t.unread ? t.end : undefined} unread={t.unread} href={t.href} on={isOpen(t.href)} />;
  return <ChatLine id={t.key} name={t.name} group={t.group} src={face} label={wholeLine(t)} said={t.detail} end={t.end} dateTime={t.via === 'chat' && t.at ? new Date(t.at).toISOString() : undefined} unread={t.unread || (isNew(t) ? 'marked' : undefined)} pinned={t.pinned} quiet={!!t.chat?.quiet || !!t.chat?.only} draft={t.draft} live={!!chat?.typing?.length && !t.blocked} href={t.href} on={isOpen(t.href)} onMore={t.chat && onMore ? () => onMore(t.key) : undefined} />;
};

/** Looking for someone, or for something that was said. Chats are only looked through here, on this device. */
function Find({ q, onInput, mails, talks, everyone, whose, face }: { everyone: Listed[]; face: ReturnType<typeof facesOf>; q: string; onInput: (q: string) => void; mails: boolean; talks: Conversation[]; whose: Whose }) {
  const s = useSettled(q.trim()), on = s.length > 1, clock = useNow(), people = useRoute('people.list', on ? { query: { q: s } } : null, { keep: false, hold: true }), mail = useRoute('mail.list', on && mails ? { query: { q: s, limit: 10 } } : null, { keep: false, hold: true }), [said, set] = useState<{ q: string; hits: SearchHit[] } | null>(null), here = home.value === 'here', back = useLookingBack(here), word = s.toLowerCase();
  useEffect(() => { if (!on) return set(null); let still = true; void searchChats(s).then((hits) => { if (still) set({ q: s, hits }); }); return () => { still = false; }; }, [s, live.value, back]);
  // (everyone's name is on this device, so those are found with no connection, or while InFlite's looking further; and someone may be in a chat and nowhere else)
  const found = !on ? [] : here && (!people.data || people.stale) ? everyone.filter((p) => p.name.toLowerCase().includes(word)) : people.data?.people ?? [], groups = !on ? [] : here ? chatsNamed(talks, word, found) : talks.filter((t) => t.name.toLowerCase().includes(word) && t.group && t.via === 'chat'), threads = on && mails ? mail.data?.threads ?? [] : [], looking = on && here && live.value && said?.q !== s, busy = on && (people.waiting || mail.waiting || looking), hits = on ? said?.hits ?? [] : [];
  return <><Field label="Find someone, or something they said" hideLabel type="search" value={q} onInput={onInput} placeholder="A name, a number or a few words" />
    {!on ? <Text tone="mut" size={2}>{here ? `Chats are looked through on this device. ${lookingBackSaid(back)}`.trim() : 'Chats are looked through on this device, so only what’s been opened here can be found.'}</Text> : <>
      {(found.length > 0 || groups.length > 0) && <div><Label>People</Label><Rows>{groups.map((t) => <Talk key={t.key} of={t} here={here} face={face(t)} />)}{found.slice(0, 12).map((p) => <One key={p.id} of={p} />)}</Rows></div>}
      {hits.length > 0 && <div><Label>In your chats</Label><Rows>{hits.map((h) => { const t = rows.value?.find((r) => r.id === h.chatId); const line = talks.find((x) => x.chat?.id === h.chatId), name = line?.name ?? t?.name ?? h.title, src = face(line) ?? pictureOf(t?.avatar), when = ago(h.at, clock.now, clock.zone), href = chatHref(h.chatId, t?.kind === 'group', h.msg);
        if (here) return <ChatLine key={h.token} id={line?.key ?? h.chatId} name={name} group={t?.kind === 'group'} src={src} label={[name, h.sub, when].join(', ')} said={<Matched bits={inBits(h.sub, h.marks)} />} end={when} dateTime={new Date(h.at).toISOString()} href={href} on={isOpen(href)} />;
        return <Person key={h.token} id={h.chatId} name={t?.name ?? h.title} group={t?.kind === 'group'} src={face(talks.find((x) => x.via === 'chat' && x.id === h.chatId)) ?? pictureOf(t?.avatar)} detail={h.sub} end={ago(h.at, clock.now, clock.zone)} href={chatHref(h.chatId, t?.kind === 'group')} />; })}</Rows></div>}
      {threads.length > 0 && <div><Label>In your mail</Label><Rows>{threads.map((t) => <Person key={t.id} id={whose.of(t.address)?.id ?? (t.address || t.id)} src={whose.face(t)} group={whose.of(t.address)?.kind === 'business'} name={t.from || t.address} detail={letterSaid(t)} end={ago(t.at, clock.now, clock.zone)} href={`/people/mail/${encodeURIComponent(t.id)}`} />)}</Rows></div>}
      {mails && mail.error && !mail.data && <Text tone="mut" size={2}>{`Your mail couldn’t be looked through. ${mail.error.message}`}</Text>}
      {here && back && <Text tone="mut" size={2}>{lookingBackSaid(back)}</Text>}<Hidden live>{!busy && hits.length ? `${count(hits.length, 'message')} found` : ''}</Hidden>
      {busy && !found.length && !groups.length && !hits.length && !threads.length ? <Waiting lines={2} label="Looking" /> : !found.length && !groups.length && !hits.length && !threads.length && <NoMatch words={s} />}</>}</>;
}
/** How far back older messages have come, while they still are: what's before that can't be found yet. */
export function useLookingBack(on: boolean): string | null {
  const [chat, got] = useState<typeof import('../chat/index.ts') | null>(null); useEffect(() => { if (!on || !live.value) return got(null); let here = true; void load.quietly(() => import('../chat/index.ts')).then((m) => { if (here) got(m); }, () => {}); return () => { here = false; }; }, [on, live.value]);
  return on ? chat?.lookingBack.value ?? null : null;
}
