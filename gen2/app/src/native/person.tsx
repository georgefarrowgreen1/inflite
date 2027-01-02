// Someone, for the app to draw. It asks for what the web's own page does (../screens/person.tsx) and does the same things with it; and whoever isn't there, or
// can't be read, is that page's to say.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { friends, live, pictureOf, requests, rows, standing } from '../chat.ts';
import { home } from '../chat/home.ts';
import { did, items, me, online, refresh, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { AddSheet } from '../parts/add.tsx';
import { Block, theirs, unblock, useBlocked } from '../parts/chats-here.tsx';
import { askThem } from '../parts/chats.tsx';
import { faceOf } from '../parts/faces.ts';
import { useMayMail } from '../parts/may-mail.tsx';
import { useNames } from '../parts/names.ts';
import { useNow } from '../parts/now.ts';
import { removedSaid } from '../parts/removed.ts';
import Report from '../parts/report.tsx';
import { changedSaid, stillNews } from '../parts/said.ts';
import { aboutNow, chatHref, isWith, lineSaid, type MailRow } from '../parts/talk.ts';
import { useSpaces, useWhyNot } from '../parts/where.tsx';
import { ago, dayName } from '../parts/words.ts';
import { go } from '../router.ts';
import { Join, joinThem } from '../screens/person.tsx';
import { older } from './bits.ts';
import { asksMore, deep14, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { dials, personPaper, type Got } from './person-paper.ts';
import { openOut } from './out.ts';
import { Not, picOf, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

type Them = Extract<Item, { type: 'person' }>;
const Page: Maker = (p) => {
  // (with the rebuilt pages it's drawn whatever's after its address)
  const odd = !deep14() && asksMore(p.query, ['on']), of = useRoute('people.get', p.id && whole() && !odd ? { params: { id: p.id } } : null), d = of.data, clock = useNow();
  return !me.value || !p.id || !whole() || odd || d && d.person?.type !== 'person' || !d && of.error && !of.waiting ? <Not say={p.say} wait={false} />
    : d ? <One key={p.id} {...p} them={d.person as Them} got={d} notes={older(of, online.value, clock, 'person:again')} again={() => of.refresh()} /> : <Not say={p.say} wait />;
};
function One({ at, say, them, got, notes, again }: MakerProps & { them: Them; got: Got; notes: ReturnType<typeof older>; again: () => Promise<void> }) {
  const clock = useNow(), { now, zone } = clock, d = them.data, name = them.title || 'Someone', business = d.kind === 'business', first = business ? name : name.split(' ')[0]!, own = me.value, mails = useMayMail(), fixed = useWhyNot(them), { spaces, nameOf } = useSpaces(), names = useNames(), shell = useShellSaid(at), [busy, set] = useState(false);
  const history = useRoute('journal.list', them.source === 'gen1-chat' || them.id === d.account ? null : { query: { item: them.id, limit: 20 } }), everyone = useRoute('people.list', {}, { fresh: 60e3 }).data?.people;
  const here = home.value === 'here', of = { account: d.account, gen1: got.gen1 }, friend = friends.value.find((f) => isWith(f, of)), row = rows.value?.find((r) => r.kind === 'friend' && isWith(r, of)), blocks = useBlocked(), inChat = friend?.account ?? d.account ?? row?.people?.[0]?.account, blocked = !!inChat && blocks.has(inChat), other = !!d.account && d.account !== own?.account;
  const { data: keys } = useRoute('keys.of', !here && d.account && !friend && live.value ? { params: { account: d.account }, query: { chat: 'yes' } } : null, { fresh: 60e3 }), asked = requests.value.find((r) => r.dir === 'out' && (here ? isWith(r, of) : r.handle === keys?.chat)), wants = here && requests.value.some((r) => r.dir === 'in' && isWith(r, of));
  const letters = [useMail(mails ? d.emails[0] : undefined), useMail(mails ? d.emails[1] : undefined), useMail(mails ? d.emails[2] : undefined)].flatMap((m) => m ?? []).filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i).sort((a, b) => a.at < b.at ? 1 : -1), both = d.account ? spaces.filter((s) => s.kind !== 'private' && s.members.some((m) => m.account === d.account)) : [];
  const canChat = !!friend && live.value && !blocked, canAsk = !friend && !blocked && live.value && (here ? other : !!keys?.chat), made = them.id === d.account || them.source === 'gen1-chat', lead = got.birthday && dayName(got.birthday.date, clock.today).match(/^(Today|Tomorrow)$/)?.[0], because = stillNews(them.because, now) ? them.because : undefined, whose = them.owner && them.owner !== own?.account ? names.of(them.owner) : undefined, whyNot = useWhyNot(because?.by === 'rule' ? { space: them.space } : them), pic = picOf(faceOf(d.account) ?? pictureOf(friend?.avatar));
  const anew = () => { void refresh((n) => n.startsWith('people.')); }, back = async (journal: string) => { if (await putBack(journal)) anew(); }, once = (f: () => Promise<unknown>) => async () => { if (busy) return; set(true); await tried(f); set(false); }, reach = { phones: d.phones, emails: d.emails };
  const does: Does = {
    'person:again': again, ask: once(() => askThem(d.account!, first)), unask: once(async () => { await (await theirs()).unask(asked!.id); pass('Taken back'); }), unblock: once(() => unblock(inChat!, name)),
    plan: () => sheet((shut) => <AddSheet kind="event" over={{ people: [them.id] }} onClose={shut} onDone={anew} />), keep: () => sheet((shut) => <AddSheet kind="person" over={{ title: name }} onClose={shut} onDone={anew} />), edit: () => fixed ? pass(fixed) : sheet((shut) => <AddSheet item={them} onClose={shut} onDone={anew} />),
    join: () => sheet((shut) => <Join them={them} onClose={shut} onDone={anew} />), same: once(() => joinThem(them, got.like!, anew)), block: () => online.value ? sheet((shut) => <Block account={inChat!} name={name} onClose={shut} />) : pass('Blocking someone needs a connection.'), report: () => sheet((shut) => <Report of={{ kind: 'person', account: d.account!, name }} onClose={shut} />),
    remove: () => fixed ? pass(fixed) : tried(() => { const c = items.remove(them.id); go('/people', { replace: true }); did(removedSaid(name), c); }), 'because:undo': () => because?.journal ? back(because.journal) : undefined, ...Object.fromEntries((history.data?.entries ?? []).map((e) => [`undo:${e.id}`, () => back(e.id)])),
    // (as a link that's pressed: the phone opens its own app for it)
    ...Object.fromEntries(Object.entries(dials(reach)).map(([id, to]) => [id, () => { openOut(to); }])),
  };
  usePaper(say, personPaper({
    id: them.id, name, ...(pic ? { pic } : {}), business, clock, lead: lead ? `Birthday ${lead.toLowerCase()}` : blocked ? 'You’ve blocked them' : friend ? aboutNow(friend, clock) || undefined : business ? 'Business' : undefined, ...reach, address: d.address, birthday: d.birthday, turns: got.birthday?.turns, notes: d.notes,
    chat: canChat ? { is: 'open', href: chatHref(friend.id) } : blocked ? { is: 'blocked' } : canAsk ? { is: asked ? 'asked' : wants ? 'answer' : 'ask' } : null, takes: here, away: here && !online.value || busy, mails, ...(row && (friend || here) ? { said: { href: chatHref(row.id), detail: lineSaid(row, blocked), ...(row.at ? { end: ago(row.at, now, zone) } : {}), unread: row.unread } } : {}), letters,
    plans: got.plans, shared: got.shared, before: got.activity, both: both.map((s) => ({ id: s.id, name: s.name, household: s.kind === 'household', people: s.members.length, called: s.members.find((m) => m.account === d.account)!.name })), elsewhere: got.elsewhere.map((o) => ({ name: nameOf(o.space), ways: [...o.phones, ...o.emails, ...(o.address ? [o.address] : [])] })),
    place: friend?.place, ...(friend && (friend.handle || friend.verified || !blocked) ? { inChat: [friend.handle && `@${friend.handle}`, friend.verified && 'checked'].filter(Boolean).join(', ') || 'You can chat' } : {}), ...(got.like ? { like: { name: got.like.name, goesBy: got.like.goesBy, shares: got.like.shares.map(nameOf) } } : {}), made,
    ...(because ? { because: { text: changedSaid(because, zone, now, whose), undo: !!because.undo && !!because.journal && !whyNot } } : {}), history: history.data?.entries ?? [], shut: !!(got.gen1 || here && friend) && !live.value && standing.value !== 'opening', fixed, blocks: here && !!inChat && inChat !== own?.account && !blocked, reports: other && (both.length > 0 || !!friend), gen1: !!got.gen1,
    over: [...shell, ...notes], face: (id) => picOf(faceOf(everyone?.find((p) => p.id === id)?.account)),
  }), does);
  return null;
}
function useMail(address: string | undefined): MailRow[] | undefined { return useRoute('mail.list', address ? { query: { person: address, limit: 5 } } : null, { fresh: 30e3 }).data?.threads; }
export default Page;
