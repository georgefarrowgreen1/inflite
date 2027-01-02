// What whoever runs InFlite has in Settings, for the app to draw. Everything that's done to somebody is asked about by the web's own sheets first, and takes a passkey as it does there (../screens/settings/running.tsx, people.tsx, first.tsx).
import { useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { call, confirmThen, me, online, useRoute } from '../data.ts';
import { useDoing } from '../parts/doing.tsx';
import { faceOf } from '../parts/faces.ts';
import { addressSaid, alikeOf, asleepSaid, behindSaid, broughtSaid, dated, doneOf, inviteSaid, leftOf, needsOf as peopleNeed, onDay, personSaid, whyNotYet, type Letter } from '../parts/looking-after.ts';
import { useNow } from '../parts/now.ts';
import { briefly, checksOf, inTurn, jobsOf, latelyOf, needsOf, partsOf, reportSaid, verdictOf, type Need, type Report } from '../parts/running.ts';
import { whenSaid } from '../parts/said.ts';
import { ago } from '../parts/words.ts';
import { Turn, Whose, useBringing } from '../screens/settings/first.tsx';
import { mailSaid } from '../screens/settings/mail.tsx';
import { Doer, HOME, Helping, Reading as Letter1, again as againPeople, knownOf, lettersAgain, mayDo, whoIs, type Doing } from '../screens/settings/people.tsx';
import { DEALT, Gone, One, Reading, TRYING, each, lostOf, tryAgain, useLook, useReports, type Source } from '../screens/settings/running.tsx';
import { older } from './bits.ts';
import type { MakerProps } from './made.ts';
import { firstPaper, nobodyPaper, onePaper, peoplePaper, runningPaper } from './owner-paper.ts';
import { AGAIN, lost } from './page-bits.ts';
import { UP } from './settled-bits.ts';
import { FIRST, Onward, runsIt, settledAs, useOver } from './settled.tsx';
import { picOf, sheet, usePaper } from './wires.tsx';

const KEEP = { keep: false, fresh: 60e3 }, PEOPLE = { href: HOME, label: 'People' };
/* ---- how it's running ---- */
function Needing({ was, shut }: { was: Need; shut: () => void }) { const look = useLook(true), { zone } = useNow(), n = look.data && needsOf(look.data, { now: look.at, zone }).find((x) => x.key === was.key) || was; return n.older ? <Gone n={n.older} onClose={shut} /> : <One of={n} onClose={shut} />; }
/** What's being written back is kept while the page is open, as there. */
function Answering({ of, from, had, shut }: { of: Report; from: Source; had: Record<string, string>; shut: () => void }) { const [v, set] = useState(had[of.id] ?? ''); return <Reading of={of} from={from} answer={v} onAnswer={(to) => { had[of.id] = to; set(to); }} onClose={shut} />; }
function RunningPage({ at, say }: MakerProps) {
  const look = useLook(true, 60e3), l = look.data, clock = useNow(), from = useReports(true), [showing, show] = useState(false), was = useReports(showing, true), [n, more] = useState(10), [few, less] = useState(true), doing = useDoing(), over = useOver(at, doing.error), written = useRef<Record<string, string>>({}).current, needs = l ? needsOf(l, { now: look.at, zone: clock.zone }) : [];
  const waiting = inTurn(from), done = inTurn(was), row = ({ of: r }: { of: Report }) => ({ id: r.id, title: briefly(r.words), detail: reportSaid(r, clock) }), lostAll = [...lostOf(from), ...(showing ? lostOf(was) : [])];
  usePaper(say, !l ? look.error && !look.waiting ? lost('How InFlite is running', look.error, online.value, { up: UP }) : undefined : runningPaper({ ...over, notes: [...over.notes, ...(look.error?.code !== 'offline' ? older(look, online.value, clock) : [])], verdict: verdictOf(l, needs, look.at, clock), needs, reports: waiting.map(row), waits: from.some((s) => s.read.waiting), done: showing ? done.slice(0, n).map(row) : null, doneMore: done.length > n, lost: lostAll.map((s, i) => ({ id: String(i), text: `${s.name} couldn’t be read${s.all ? ' again, so these may have changed' : ''}. ${s.read.error!.message}` })),
    parts: partsOf(l), jobs: jobsOf(l, clock), checks: checksOf(l, clock), lately: latelyOf(l, clock), few, numbers: l.numbers, busy: doing.busy }), {
    ...FIRST, [AGAIN]: () => look.refresh(), look: () => doing.run(look.refresh, 'look'), all: () => less(false), done: () => show(!showing), 'done:more': () => more(n + 50), ...Object.fromEntries(lostAll.map((s, i) => [`again:${i}`, () => s.read.refresh()])),
    ...Object.fromEntries(needs.flatMap((x) => [[`need:${x.key}`, () => sheet((shut) => <Needing was={x} shut={shut} />)], [`retry:${x.key}`, () => doing.run(() => each(x, tryAgain), x.key).then((r) => { if (r.ok) pass(r.got ? TRYING : DEALT); })]])),
    ...Object.fromEntries([...waiting, ...done].map((r) => [`report:${r.of.id}`, () => sheet((shut) => <Answering of={r.of} from={r.from} had={written} shut={shut} />)])) });
  return null;
}

/* ---- who's in it ---- */
const act = (id: string, what: Doing) => () => sheet((shut) => <Act id={id} what={what} shut={shut} />);
function Act({ id, what, shut }: { id: string; what: Doing; shut: () => void }) {
  // (who it was stays while it's open: a link that's only shown once would go with them otherwise)
  const now = useRoute('people.all', {}, KEEP).data?.people.find((p) => p.account === id), was = useRef(now), p = now ?? was.current; if (now) was.current = now; return !p ? null : what === 'help' ? <Helping of={p} onClose={shut} /> : <Doer of={p} what={what} onClose={shut} />;
}
const oneAt = (account: string) => `${HOME}/${encodeURIComponent(account)}`;
function PeoplePage(p: MakerProps) { return p.query.person ? <Onward say={p.say} to={oneAt(p.query.person)} /> : <AllPeople {...p} />; }
function AllPeople({ at, say }: MakerProps) {
  const r = useRoute('people.all', {}, KEEP), d = r.data, post = useRoute('letter.list', {}, KEEP), clock = useNow(), mine = me.value!.account, doing = useDoing(), over = useOver(at, doing.error), [every, e] = useState(false), [wholePost, w] = useState(false), [whole, x] = useState(false), letters = post.data?.letters ?? [], alike = alikeOf(d?.people ?? []);
  // (opening one is reading it, as it is there)
  const read = (l: Letter) => () => { sheet((shut) => <Letter1 of={l} onClose={shut} />); if (!l.read && online.value) void call('letter.read', { params: { id: l.id } }).then(lettersAgain, () => {}); };
  const back = (id: string) => () => doing.run(async () => { try { await confirmThen(() => call('people.uninvite', { params: { id } })); } finally { await againPeople(); } }, id).then((y) => { if (y.ok) pass('It’s taken back. That link won’t work now'); });
  usePaper(say, !d ? r.error && !r.waiting ? lost('The list of people', r.error, online.value, { up: UP }) : undefined : peoplePaper({ ...over, notes: [...over.notes, ...older(r, online.value, clock)], needs: peopleNeed(d.people, letters, mine, clock), every, people: d.people.map((p) => { const pic = picOf(faceOf(p.account)); return { account: p.account, name: p.name, says: personSaid(p, clock, { mine: p.account === mine, alike: alike.has(p.account) }), href: oneAt(p.account), ...(pic ? { pic } : {}) }; }), invites: d.invites.map((i) => ({ id: i.id, name: i.name ?? 'Someone', says: inviteSaid(i, mine, clock) })),
    letters: letters.map((l) => ({ id: l.id, name: l.name, says: `${ago(l.at, clock.now, clock.zone)}. ${l.words.slice(0, 200)}`, fresh: !l.read })), ...(post.data?.flooded ? { letterNote: `More came ${onDay(post.data.flooded, clock)} than could be kept. One of those may have been real.` } : {}), ...(post.error && post.error.code !== 'offline' && !post.waiting ? { lettersLost: `Messages from the contact page couldn’t be read${post.data ? ' again, so these may have changed' : ''}. ${post.error.message}` } : {}), wholePost, log: d.log.map((g) => ({ say: g.say, when: ago(g.at, clock.now, clock.zone) })), whole, busy: doing.busy, most: 6 }),
    { ...FIRST, [AGAIN]: () => r.refresh(), 'letters:again': () => post.refresh(), every: () => e(true), post: () => w(true), log: () => x(true), ...Object.fromEntries(letters.map((l) => [`letter:${l.id}`, read(l)])), ...Object.fromEntries((d?.invites ?? []).map((i) => [`back:${i.id}`, back(i.id)])) });
  return null;
}
function PersonPage({ at, say, id = '' }: MakerProps) {
  const r = useRoute('people.all', {}, KEEP), d = r.data, clock = useNow(), p = d?.people.find((x) => x.account === id), mine = id === me.value!.account, mail = useRoute('mail.people', p && !mine && p.role !== 'owner' ? {} : null, KEEP), has = mail.data?.people.find((x) => x.account === id), over = useOver(at), says = has ? mailSaid(has, mail.data!.wait) : mail.error && mail.error.code !== 'offline' ? 'Couldn’t be looked at just now' : undefined;
  usePaper(say, !d ? r.error && !r.waiting ? lost('The list of people', r.error, online.value, { up: PEOPLE }) : undefined : !p ? nobodyPaper() : onePaper({ ...over, notes: [...over.notes, ...older(r, online.value, clock)], name: p.name, who: whoIs(p), mine, runs: p.role === 'owner', ...(p.state === 'leaving' && p.leaves ? { leaving: { says: `${mine ? 'Your' : 'Their'} account will be deleted on ${dated(p.leaves, clock)}, with everything in it.`, keep: p.role !== 'owner' } } : {}), known: knownOf(p, mine, clock), may: mayDo(p).map(([what, , title, detail]) => ({ id: what, title, detail })), ...((p.role !== 'guest' || has?.mail) && p.state !== 'leaving' ? { mail: { ...(says ? { says } : {}), href: `/settings/mail?person=${encodeURIComponent(id)}` } } : {}) }),
    { [AGAIN]: () => r.refresh(), ...Object.fromEntries((['help', 'role', 'end', 'remove', 'keep'] as const).map((w) => [`do:${w}`, act(id, w)])) });
  return null;
}

/* ---- the older one ---- */
function FirstPage({ at, say }: MakerProps) {
  const look = useRoute('first.look', {}, { keep: false, fresh: 300e3 }), l = look.data, clock = useNow(), doing = useDoing(), b = useBringing(l), over = useOver(at, doing.error, b.doing.error), left = l && l.join !== 'gone' && l.join !== 'shut' ? leftOf(l) : [], turn = (to: 'shut' | 'on') => () => sheet((shut) => <Turn to={to} onClose={shut} />);
  usePaper(say, !l ? look.error && !look.waiting ? lost('How it stands with the older InFlite', look.error, online.value, { up: PEOPLE }) : undefined : firstPaper({ ...over, looking: !!doing.busy || look.waiting, ...(l.join === 'gone' ? { shut: '' } : l.join === 'shut' ? { shut: l.since ? `InFlite hasn’t used the older one since ${dated(l.since, clock)}.` : 'InFlite doesn’t use the older one any more.' } : {}), says: l.left.length ? 'InFlite still leans on the older one for some things. When this list is empty you can stop using it.' : 'InFlite doesn’t need the older one for anything now.',
    bring: { says: b.says, stuck: b.stuck, busy: !!b.doing.busy, ...(b.so ? { going: { label: 'Bringing them', ...(l.waiting.found ? { part: Math.min(1, b.so.n / l.waiting.found) } : {}), said: `${b.so.n ? `${b.so.n} so far. ` : ''}${b.so.waiting ? 'It’s done a few at a time, so it’s waiting a moment before the next. Keep this open.' : 'Keep this open until it’s done.'}` } } : {}), ...(b.did !== null ? { did: broughtSaid(b.did) } : {}) },
    left: left.map((x) => ({ key: x.key, title: x.title, detail: [x.detail, x.how].filter(Boolean).join('. ') || undefined, whose: !!x.who?.length, ...(x.key === 'ways' ? { href: HOME } : {}) })), leans: !!l.left.length, quiet: [...(left.some((x) => x.who === null) ? ['Whose they are couldn’t be looked up just now. Look again in a minute.'] : []), ...(l.asleep ? [asleepSaid(l.asleep)] : []), ...(l.behind?.length ? [behindSaid(l.behind)] : []), `Looked ${whenSaid(new Date(look.at).toISOString(), clock.zone, clock.now)}.`], done: doneOf(l), address: addressSaid(l), not: whyNotYet(l, clock) }),
    { ...FIRST, [AGAIN]: () => look.refresh(), look: () => doing.run(look.refresh, 'look'), bring: () => b.bring(), shut: turn('shut'), on: turn('on'), ...Object.fromEntries(left.filter((x) => x.who?.length).map((x) => [`left:${x.key}`, () => sheet((shut) => <Whose of={x} shutYet={l?.moves === false} onClose={shut} />)])) });
  return null;
}
export const Running = settledAs(RunningPage, runsIt), People = settledAs(PeoplePage, runsIt), Person = settledAs(PersonPage, runsIt), Older = settledAs(FirstPage, runsIt);
