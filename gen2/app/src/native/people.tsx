// People, for the app to draw. It asks for what the web's own page does (../screens/people.tsx) and does the same things with it.
import { useMemo, useState } from 'preact/hooks';
import { Sheet, say as pass } from '@inflite/ui';
import { again, answer, caughtUp, friends, live, pictureOf, requests, rows, standing } from '../chat.ts';
import { home } from '../chat/home.ts';
import { me, online, useRoute } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import { firstOf, theirs, useBlocked } from '../parts/chats-here.tsx';
import { ChatsAway, NewChat, NewGroup, type AwayNow } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { lettersLeft } from '../parts/letters-left.ts';
import { useMailAccess } from '../parts/mail-access.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNow } from '../parts/now.ts';
import { birthdays, chatHref, conversations, isWith, standingSaid } from '../parts/talk.ts';
import { useWhose } from '../parts/whose.ts';
import { go } from '../router.ts';
import { facesOf } from '../screens/people.tsx';
import { missing, older } from './bits.ts';
import { asksMore, deep14, glassy, useScene, whole } from './here.ts';
import { sure } from './keep.ts';
import { opensLocks } from './lock-acts.ts';
import { shutAreas } from './locks.ts';
import type { Does, Maker } from './made.ts';
import { PeopleFind } from './people-find.tsx';
import { closest, keptPeople, peoplePaper } from './people-paper.ts';
import { picOf, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

/** `MANY`: of everyone, for an app with a way straight to a letter: there'd be no Z to go to if the list stopped at M. */
const FEW = 20, MANY = 500;
/** (looking for somebody is a page of its own in an app with the rebuilt pages, at the address it's always had. To one from before, it's the web's, read) */
const People: Maker = (p) => deep14() && me.value && p.query.find !== undefined ? <PeopleFind {...p} /> : <Everyone {...p} />;
const Everyone: Maker = ({ at, query, say }) => {
  const clock = useNow(), mails = useMayMail(), hasMail = useMailAccess().may === true, shut = shutAreas().filter((a) => a === 'chats' || a === 'mail' && hasMail), known = useRoute('people.list', {}), mail = useRoute('mail.list', mails ? { query: { limit: 50 } } : null), whose = useWhose(), { emails } = whose, everyone = known.data?.people ?? [], here = home.value === 'here', blocked = useBlocked(), shell = useShellSaid(at), [most, show] = useState(FEW), glass = glassy(), [all, showAll] = useState(glass ? MANY : FEW), deep = deep14(), [away, tell] = useState<AwayNow | null>(null);
  const talks = useMemo(() => conversations(rows.value ?? [], mail.data?.threads ?? [], everyone, emails, clock, blocked), [rows.value, mail.data, known.data, emails, clock.now, clock.zone, blocked]), face = facesOf(everyone, whose), scene = useScene('shore');
  const opening = !talks.length && (standing.value === 'opening' || mail.waiting) || !known.data && !known.error, asking = standing.value === 'ready' || standing.value === 'offline' || here && live.value, stands = standingSaid(standing.value, online.value, here && live.value);
  // (nobody and nothing yet is what the web's page says best: how to begin, or what's still on its way from the older InFlite)
  const none = !deep && asksMore(query, ['find']) || !me.value || !opening && !shut.length && !talks.length && !everyone.length && !known.data?.shared?.length;
  const err = known.error && !known.data ? known.error : null, noMail = mails && mail.error && !mail.data && mail.error.code !== 'offline' ? mail.error : null;
  // (only while chats are being heard live: what was last known of somebody isn't where they are now)
  const about = online.value && live.value ? new Set(everyone.flatMap((p) => friends.value.some((f) => f.online && isWith(f, p)) ? [p.id] : [])) : undefined;
  const does: Does = {
    ...opensLocks,
    'talks:more': () => show(most + 40), 'all:more': () => showAll(all + 100), 'people:again': () => known.refresh(), 'mail:again': () => mail.refresh(), 'chats:again': () => tried(again), ...(!deep ? { 'chats:open': () => sheet((shut) => <Sheet title="Your chats" onClose={shut}><ChatsAway whole /></Sheet>) } : away?.act ? { 'chats:open': () => away.act!.does() } : {}),
    chat: () => sheet((shut) => <NewChat onClose={shut} onGroup={() => sheet((x) => <NewGroup onClose={x} />)} />), group: () => sheet((shut) => <NewGroup onClose={shut} />), person: () => sheet((shut) => <AddSheet kind="person" onClose={shut} onDone={(id) => go(`/people/${encodeURIComponent(id)}`)} />),
  };
  if (here) for (const { chat } of talks) if (chat) {
    // (as far as what's last in it, so that something said this moment is still new)
    does[`read:${chat.id}`] = () => tried(async () => { const c = await theirs(); return chat.unread ? c.read(chat.id, chat.at) : c.setChat(chat.id, { again: false }); });
    does[`unread:${chat.id}`] = () => tried(async () => (await theirs()).setChat(chat.id, { again: true })); for (const w of ['pin', 'unpin'] as const) does[`${w}:${chat.id}`] = () => tried(async () => (await theirs()).setChat(chat.id, { pinned: w === 'pin' }));
  }
  if (asking) for (const r of requests.value) {
    const name = r.name || r.handle || 'Someone', first = firstOf(name), said = (yes: boolean) => async () => {
      if (here) { const x = await tried(async () => (await theirs()).answer(r.id, yes)); if (!x.ok) return; if (!yes) pass(`${first} won’t be told you said no`); else if (typeof x.got === 'string') go(chatHref(x.got)); return; }
      if ((await tried(async () => { await answer(r.id, yes); await caughtUp(); })).ok) pass(yes ? `You and ${name} can chat now` : `${name} won’t be told you said no`);
    };
    does[`yes:${r.id}`] = said(true); does[`no:${r.id}`] = said(false); does[`unask:${r.id}`] = async () => { if ((await tried(async () => (await theirs()).unask(r.id))).ok) pass('Taken back'); };
  }
  const paper = none ? null : opening ? undefined : peoplePaper({
    at, talks, most, all, shut, letters: lettersLeft(mail.data, clock.now) ?? talks.filter((x) => x.letter?.unread).length, everyone: known.data?.people, shared: known.data?.shared ?? [], near: birthdays(everyone), here, mails, chats: standing.value !== 'none', requests: asking ? requests.value : [], away: !online.value, standing: stands && (online.value || standing.value !== 'offline') ? stands : null,
    notes: [...shell, ...older(noMail ? { error: { ...noMail, message: `Your mail couldn’t be opened. ${noMail.message}` }, at: 0 } : mail.data ? mail : { error: null, at: 0 }, online.value, clock, 'mail:again'), ...missing(mail.data?.missing), ...older(known.data ? known : { error: null, at: 0 }, online.value, clock, 'people:again')],
    ...(err ? { lost: { title: err.code === 'offline' && !online.value ? 'You’re offline' : 'The people you know couldn’t be opened', text: err.code === 'offline' && !online.value ? 'The people you know hasn’t been opened on this device before. Connect once and it’ll be here after that.' : err.message } } : {}),
    ...(deep ? { opens: { off: !away?.act || !!away.act.off } } : {}), glassy: glass, whole: whole(), clock, there: (t) => !t.group && !!about?.has(t.key), face: (t) => picOf(face(t)), photo: (account) => picOf(faceOf(account)), asker: (r) => picOf(pictureOf(r.avatar)),
  });
  // (never with somebody who's just gone on it still)
  const kept = paper && glass && whole() && everyone.length && sure(known) ? keptPeople({ at, everyone, all, mails, chats: standing.value !== 'none', near: closest(talks, everyone, clock.now), photo: (account) => picOf(faceOf(account)) }) : undefined;
  usePaper(say, paper && scene ? { ...paper, scene } : paper, does, kept);
  return deep ? <ChatsAway tell={tell} /> : null;
};
export default People;
